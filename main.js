import { syncStripeTransactions } from "./src/jobs/sync-stripe.js";

const args = process.argv.slice(2);
let startDate, endDate;

if (args.length >= 1) startDate = new Date(args[0]);
if (args.length >= 2) endDate = new Date(args[1]);

if ((startDate && isNaN(startDate)) || (endDate && isNaN(endDate))) {
  console.error("Usage: node main.js [YYYY-MM-DD [YYYY-MM-DD]]");
  process.exit(1);
}

console.log("=== RevCal Transaction Sync Started ===");

try {
  const result = await syncStripeTransactions({ startDate, endDate });
  if (result.skipped) {
    console.log("⚠️  Skipped: another sync is already in progress");
  } else {
    console.log(`✓ Synced ${result.synced} transactions`);
  }
  console.log("=== Sync Complete ===");
} catch (error) {
  console.error("❌ Sync failed:", error.message);
  process.exit(1);
}