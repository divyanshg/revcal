import { describe, it, expect, beforeAll, afterAll } from "vitest";
import pg from "pg";
import { env } from "../config/env.js";
import { getRevenueSummary, getRevenueBreakdown } from "../queries/revenue.js";

const { Pool } = pg;
const pool = new Pool({ connectionString: env.DATABASE_URL });

describe("Revenue Consistency", () => {
  const TEST_FROM = "2026-01-01";
  const TEST_TO = "2026-01-31";

  beforeAll(async () => {
    await pool.query(`
      INSERT INTO transactions (
        source_system, source_transaction_id, amount_cents, currency,
        source_status, canonical_status, occurred_at
      ) VALUES
        ('stripe', 'test_txn_1', 10000, 'usd', 'succeeded', 'collected',   '2026-01-15 10:00:00'),
        ('stripe', 'test_txn_2', 25000, 'usd', 'succeeded', 'collected',   '2026-01-15 14:00:00'),
        ('stripe', 'test_txn_3', 50000, 'usd', 'succeeded', 'collected',   '2026-01-20 09:00:00'),
        ('stripe', 'test_txn_4', 15000, 'usd', 'failed',    'uncollected', '2026-01-22 11:00:00'),
        ('stripe', 'test_txn_5', 30000, 'usd', 'succeeded', 'collected',   '2026-01-25 16:00:00')
      ON CONFLICT (source_system, source_transaction_id) DO NOTHING
    `);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("summary total_cents equals sum of breakdown total_cents", async () => {
    const summary = await getRevenueSummary(TEST_FROM, TEST_TO);
    const breakdown = await getRevenueBreakdown(TEST_FROM, TEST_TO);

    const breakdownSum = breakdown.breakdown.reduce(
      (sum, day) => sum + day.total_cents,
      0,
    );

    console.log("\n=== Revenue Consistency Check ===");
    console.log(`Summary total_cents:  ${summary.total_cents}`);
    console.log(`Breakdown sum:        ${breakdownSum}`);

    if (summary.total_cents !== breakdownSum) {
      throw new Error(
        `CONSISTENCY FAILURE!\n` +
          `Summary reports:   ${summary.total_cents} cents\n` +
          `Breakdown sums to: ${breakdownSum} cents\n` +
          `Difference: ${Math.abs(summary.total_cents - breakdownSum)} cents`,
      );
    }

    expect(summary.total_cents).toBe(breakdownSum);
  });

  it("breakdown includes every day in range, including zero-revenue days", async () => {
    const breakdown = await getRevenueBreakdown(TEST_FROM, TEST_TO);
    // Jan 1–31 = 31 days
    expect(breakdown.breakdown).toHaveLength(31);
  });

  it("uncollected transactions do not appear in revenue totals", async () => {
    const summary = await getRevenueSummary(TEST_FROM, TEST_TO);
    // Collected: 10000 + 25000 + 50000 + 30000 = 115000
    // test_txn_4 (uncollected, 15000) must be excluded
    expect(summary.total_cents).toBe(115000);
  });

  it("summary and breakdown both include currency in response", async () => {
    const summary = await getRevenueSummary(TEST_FROM, TEST_TO, "usd");
    const breakdown = await getRevenueBreakdown(TEST_FROM, TEST_TO, "usd");

    expect(summary.currency).toBe("usd");
    expect(breakdown.currency).toBe("usd");
  });
});
