import { env } from "../../env.js";
import Stripe from "stripe";
import pg from "pg";
import { mapStripeStatusToCanonical } from "../../utils.js";

const stripe = new Stripe(env.STRIPE_SECRET_KEY);
const { Pool } = pg;

// Fetch all payment intents with pagination
async function fetchAllPaymentIntents(startDate, endDate) {
  let allTransactions = [];
  let hasMore = true;
  let startingAfter = null;

  while (hasMore) {
    const params = {
      limit: 100,
      created: {
        gte: Math.floor(startDate.getTime() / 1000),
        lte: Math.floor(endDate.getTime() / 1000),
      },
    };

    if (startingAfter) {
      params.starting_after = startingAfter;
    }

    const response = await stripe.paymentIntents.list(params);
    allTransactions.push(...response.data);
    hasMore = response.has_more;

    if (hasMore && response.data.length > 0) {
      startingAfter = response.data[response.data.length - 1].id;
    }
  }

  return allTransactions;
}

export async function syncStripeTransactions() {
  console.log("🔄 Starting Stripe sync job...");

  const pool = new Pool({ connectionString: env.DATABASE_URL });

  try {
    // Default: last 7 days
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);

    console.log(
      `Fetching transactions from ${startDate.toISOString()} to ${endDate.toISOString()}`
    );

    const allTransactions = await fetchAllPaymentIntents(startDate, endDate);

    if (!allTransactions || allTransactions.length === 0) {
      console.log("✓ No new transactions to sync");
      await pool.end();
      return { synced: 0 };
    }

    console.log(`✓ Fetched ${allTransactions.length} transactions from Stripe`);

    // Transform and upsert
    const transformedTransactions = allTransactions.map((txn) => ({
      source_system: "stripe",
      source_transaction_id: txn.id,
      amount_cents: txn.amount,
      currency: txn.currency,
      source_status: txn.status,
      canonical_status: mapStripeStatusToCanonical(txn.status),
      occurred_at: new Date(txn.created * 1000).toISOString(),
    }));

    // Batch upsert
    for (const txn of transformedTransactions) {
      await pool.query(
        `
        INSERT INTO transactions (
          source_system,
          source_transaction_id,
          amount_cents,
          currency,
          source_status,
          canonical_status,
          occurred_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (source_system, source_transaction_id)
        DO UPDATE SET
          source_status = EXCLUDED.source_status,
          canonical_status = EXCLUDED.canonical_status,
          updated_at = now()
      `,
        [
          txn.source_system,
          txn.source_transaction_id,
          txn.amount_cents,
          txn.currency,
          txn.source_status,
          txn.canonical_status,
          txn.occurred_at,
        ]
      );
    }

    console.log(
      `✓ Successfully synced ${transformedTransactions.length} transactions`
    );

    await pool.end();
    return { synced: transformedTransactions.length };
  } catch (error) {
    console.error("❌ Stripe sync failed:", error.message);
    await pool.end();
    throw error;
  }
}

// Run immediately if called directly
if (import.meta.url === `file://${process.argv[1]}`) {
  syncStripeTransactions()
    .then((result) => {
      console.log("✅ Sync complete:", result);
      process.exit(0);
    })
    .catch((error) => {
      console.error("💥 Sync failed:", error);
      process.exit(1);
    });
}
