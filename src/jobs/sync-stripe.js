import { env } from "../config/env.js";
import Stripe from "stripe";
import pool from "../config/db.js";
import { mapStripeStatusToCanonical } from "../utils.js";

const stripe = new Stripe(env.STRIPE_SECRET_KEY);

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
    if (startingAfter) params.starting_after = startingAfter;

    const response = await stripe.paymentIntents.list(params);
    allTransactions.push(...response.data);
    hasMore = response.has_more;

    if (hasMore && response.data.length > 0) {
      startingAfter = response.data[response.data.length - 1].id;
    }
  }

  return allTransactions;
}

/**
 * Syncs Stripe payment intents to the local transactions table.
 * Uses a Postgres advisory lock to prevent concurrent runs.
 *
 * @param {{ startDate?: Date, endDate?: Date }} options
 * @returns {{ synced: number, skipped?: boolean }}
 */
export async function syncStripeTransactions({ startDate, endDate } = {}) {
  const end = endDate ?? new Date();
  const start = startDate ?? new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

  const client = await pool.connect();
  try {
    // Prevent concurrent sync runs with a Postgres advisory lock
    const { rows } = await client.query(
      "SELECT pg_try_advisory_lock(42) AS acquired",
    );
    if (!rows[0].acquired) {
      console.log("⚠️  Sync already in progress, skipping.");
      return { synced: 0, skipped: true };
    }

    console.log(
      `🔄 Starting Stripe sync: ${start.toISOString()} → ${end.toISOString()}`,
    );

    const transactions = await fetchAllPaymentIntents(start, end);

    if (!transactions.length) {
      console.log("✓ No transactions found in range");
      return { synced: 0 };
    }

    console.log(`✓ Fetched ${transactions.length} transactions from Stripe`);

    let synced = 0;
    for (const txn of transactions) {
      const canonical = mapStripeStatusToCanonical(txn.status);
      console.log(
        `  ${txn.id}: ${txn.status} → ${canonical} (${txn.currency.toUpperCase()} ${txn.amount / 100})`,
      );

      await client.query(
        `INSERT INTO transactions (
           source_system, source_transaction_id, amount_cents, currency,
           source_status, canonical_status, occurred_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (source_system, source_transaction_id)
         DO UPDATE SET
           source_status    = EXCLUDED.source_status,
           canonical_status = EXCLUDED.canonical_status,
           updated_at       = now()`,
        [
          "stripe",
          txn.id,
          txn.amount,
          txn.currency,
          txn.status,
          canonical,
          new Date(txn.created * 1000).toISOString(),
        ],
      );
      synced++;
    }

    console.log(`✓ Successfully synced ${synced} transactions`);
    return { synced };
  } finally {
    // Always release the advisory lock before returning the connection
    await client.query("SELECT pg_advisory_unlock(42)");
    client.release();
  }
}

// Run immediately if called directly (e.g. `node src/jobs/sync-stripe.js`)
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
}
