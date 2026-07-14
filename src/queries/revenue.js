import pool from "../config/db.js";

/**
 * Both /revenue/summary and /revenue/breakdown call these functions.
 * Consistency is guaranteed by construction: one place defines what
 * "collected revenue" means for the entire API.
 */

/**
 * @param {string} from  - YYYY-MM-DD (inclusive)
 * @param {string} to    - YYYY-MM-DD (inclusive)
 * @param {string} currency - ISO 4217 lowercase (default: 'usd')
 */
export async function getRevenueSummary(from, to, currency = "usd") {
  const result = await pool.query(
    `SELECT COALESCE(SUM(amount_cents), 0)::bigint AS total_cents
     FROM collected_transactions
     WHERE occurred_at >= $1::date
       AND occurred_at < ($2::date + interval '1 day')
       AND currency = $3`,
    [from, to, currency.toLowerCase()],
  );

  return {
    total_cents: parseInt(result.rows[0].total_cents, 10),
    currency: currency.toLowerCase(),
  };
}

/**
 * Returns every day in [from, to] with its total, including zero-revenue days.
 * @param {string} from  - YYYY-MM-DD (inclusive)
 * @param {string} to    - YYYY-MM-DD (inclusive)
 * @param {string} currency - ISO 4217 lowercase (default: 'usd')
 */
export async function getRevenueBreakdown(from, to, currency = "usd") {
  const result = await pool.query(
    `SELECT
       d.day::date                              AS date,
       COALESCE(SUM(ct.amount_cents), 0)::bigint AS total_cents
     FROM generate_series($1::date, $2::date, '1 day'::interval) AS d(day)
     LEFT JOIN collected_transactions ct
            ON ct.occurred_at::date = d.day::date
           AND ct.currency = $3
     GROUP BY d.day
     ORDER BY d.day ASC`,
    [from, to, currency.toLowerCase()],
  );

  return {
    breakdown: result.rows.map((row) => ({
      date:
        row.date instanceof Date
          ? row.date.toISOString().split("T")[0]
          : String(row.date),
      total_cents: parseInt(row.total_cents, 10),
    })),
    currency: currency.toLowerCase(),
  };
}
