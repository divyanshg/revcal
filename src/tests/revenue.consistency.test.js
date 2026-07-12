import { describe, it, expect, beforeAll } from "vitest";
import pg from "pg";
import { env } from "../../env.js";

const { Pool } = pg;
const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

// Test API base URL (adjust if your server runs elsewhere)
const API_BASE = process.env.TEST_API_BASE || "http://localhost:3000";

describe("Revenue Consistency Test", () => {
  const TEST_FROM = "2026-01-01";
  const TEST_TO = "2026-01-31";

  beforeAll(async () => {
    // Ensure we have test data
    await pool.query(`
      INSERT INTO transactions (
        source_system,
        source_transaction_id,
        amount_cents,
        currency,
        source_status,
        canonical_status,
        occurred_at
      ) VALUES
        ('stripe', 'test_txn_1', 10000, 'usd', 'succeeded', 'collected', '2026-01-15 10:00:00'),
        ('stripe', 'test_txn_2', 25000, 'usd', 'succeeded', 'collected', '2026-01-15 14:00:00'),
        ('stripe', 'test_txn_3', 50000, 'usd', 'succeeded', 'collected', '2026-01-20 09:00:00'),
        ('stripe', 'test_txn_4', 15000, 'usd', 'failed', 'uncollected', '2026-01-22 11:00:00'),
        ('stripe', 'test_txn_5', 30000, 'usd', 'succeeded', 'collected', '2026-01-25 16:00:00')
      ON CONFLICT (source_system, source_transaction_id) DO NOTHING
    `);
  });

  it("summary total_cents should equal sum of breakdown total_cents", async () => {
    // Fetch summary
    const summaryResponse = await fetch(
      `${API_BASE}/revenue/summary?from=${TEST_FROM}&to=${TEST_TO}`
    );
    const summaryData = await summaryResponse.json();

    // Fetch breakdown
    const breakdownResponse = await fetch(
      `${API_BASE}/revenue/breakdown?from=${TEST_FROM}&to=${TEST_TO}`
    );
    const breakdownData = await breakdownResponse.json();

    // Calculate sum from breakdown
    const breakdownSum = breakdownData.breakdown.reduce(
      (sum, day) =>
        sum + day.total_cents,
      0
    );

    // Assert consistency
    console.log("\n=== Revenue Consistency Check ===");
    console.log(`Summary total_cents:  ${summaryData.total_cents}`);
    console.log(`Breakdown sum:        ${breakdownSum}`);
    console.log(
      `Breakdown details:    ${JSON.stringify(breakdownData.breakdown, null, 2)}`
    );

    if (summaryData.total_cents !== breakdownSum) {
      throw new Error(
        `CONSISTENCY FAILURE!\n` +
          `Summary reports:  ${summaryData.total_cents} cents\n` +
          `Breakdown sums to: ${breakdownSum} cents\n` +
          `Difference: ${Math.abs(summaryData.total_cents - breakdownSum)} cents`
      );
    }

    expect(summaryData.total_cents).toBe(breakdownSum);
  });
});
