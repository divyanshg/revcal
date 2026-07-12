import { env } from "./env.js";
import Stripe from "stripe";
import { mapStripeStatusToCanonical } from "./utils.js";
import supabase from "./db.js";

const stripe = new Stripe(env.STRIPE_SECRET_KEY);

// Fetch all payment intents with pagination
async function fetchAllPaymentIntents(startDate, endDate) {
  let allTransactions = [];
  let hasMore = true;
  let startingAfter = null;

  while (hasMore) {
    const params = {
      limit: 100, // Max per request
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

    console.log(
      `  Fetched ${response.data.length} transactions, total so far: ${allTransactions.length}`,
    );
  }

  return allTransactions;
}

// Main sync function
async function main() {
  try {
    console.log("=== RevCal Transaction Sync Started ===");

    // Parse command-line arguments or use defaults
    const args = process.argv.slice(2);
    let startDate, endDate;

    if (args.length === 2) {
      startDate = new Date(args[0]);
      endDate = new Date(args[1]);
      console.log(`Using provided date range`);
    } else {
      // Default: last 30 days
      endDate = new Date();
      startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      console.log(`Using default 30-day range`);
    }

    console.log(
      `Date range: ${startDate.toISOString()} to ${endDate.toISOString()}\n`,
    );

    // Fetch all transactions with pagination
    console.log("Fetching transactions from Stripe...");
    const allTransactions = await fetchAllPaymentIntents(startDate, endDate);

    if (!allTransactions || allTransactions.length === 0) {
      console.log("⚠️  No transactions found in date range");
      return;
    }

    console.log(`✓ Fetched ${allTransactions.length} total payment intents\n`);

    // Transform to match database schema
    console.log("Transforming transactions...");
    const transformedTransactions = allTransactions.map((txn) => {
      const canonical = mapStripeStatusToCanonical(txn.status);
      console.log(
        `  ${txn.id}: ${txn.status} → ${canonical} (${txn.currency.toUpperCase()} ${txn.amount / 100})`,
      );

      return {
        source_system: "stripe",
        source_transaction_id: txn.id,
        amount_cents: txn.amount,
        currency: txn.currency,
        source_status: txn.status,
        canonical_status: canonical,
        occurred_at: new Date(txn.created * 1000).toISOString(),
      };
    });

    console.log(
      `✓ Transformed ${transformedTransactions.length} transactions\n`,
    );

    // Upsert to database
    console.log("Upserting to database...");
    const { data, error } = await supabase
      .from("transactions")
      .upsert(transformedTransactions, {
        onConflict: "source_system,source_transaction_id",
      });

    if (error) {
      throw new Error(`Supabase error: ${error.message}`);
    }

    console.log(
      `✓ Successfully upserted ${transformedTransactions.length} transactions to database`,
    );
    console.log("\n=== Sync Complete ===");
  } catch (error) {
    console.error("\n❌ Error occurred:");

    if (error.type === "StripeAPIError") {
      console.error(`  Stripe API Error: ${error.message}`);
      console.error(`  Code: ${error.code}`);
    } else if (error.code) {
      console.error(`  Database Error: ${error.code} - ${error.message}`);
    } else {
      console.error(`  ${error.message}`);
    }

    console.error("\n=== Sync Failed ===");
    process.exit(1);
  }
}

main();