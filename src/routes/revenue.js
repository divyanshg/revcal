import { Router, Request, Response } from "express";
import pg from "pg";
import { env } from "../../env.js";

const router = Router();
const { Pool } = pg;

// Use direct Postgres connection (not Supabase client)
const pool = new Pool({
  connectionString: env.DATABASE_URL,
});

// Validate date format (YYYY-MM-DD)
function isValidDate(dateString) {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;

  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date.getTime());
}

// GET /revenue/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get("/summary", async (req, res) => {
  const { from, to } = req.query;

  // Validate inputs
  if (
    typeof from !== "string" ||
    typeof to !== "string" ||
    !isValidDate(from) ||
    !isValidDate(to)
  ) {
    return res.status(400).json({
      error: "Invalid date format. Use YYYY-MM-DD for both from and to",
    });
  }

  try {
    const result = await pool.query(
      `
      SELECT COALESCE(SUM(amount_cents), 0) as total_cents
      FROM collected_transactions
      WHERE occurred_at >= $1::date
        AND occurred_at < ($2::date + interval '1 day')
    `,
      [from, to],
    );

    res.json({
      total_cents: parseInt(result.rows[0].total_cents),
    });
  } catch (error) {
    console.error("Error fetching revenue summary:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /revenue/breakdown?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get("/breakdown", async (req, res) => {
  const { from, to } = req.query;

  // Validate inputs
  if (
    typeof from !== "string" ||
    typeof to !== "string" ||
    !isValidDate(from) ||
    !isValidDate(to)
  ) {
    return res.status(400).json({
      error: "Invalid date format. Use YYYY-MM-DD for both from and to",
    });
  }

  try {
    const result = await pool.query(
      `
      SELECT
        occurred_at::date as date,
        COALESCE(SUM(amount_cents), 0) as total_cents
      FROM collected_transactions
      WHERE occurred_at >= $1::date
        AND occurred_at < ($2::date + interval '1 day')
      GROUP BY occurred_at::date
      ORDER BY date ASC
    `,
      [from, to],
    );

    res.json({
      breakdown: result.rows.map((row) => ({
        date: row.date.toISOString().split("T")[0],
        total_cents: parseInt(row.total_cents),
      })),
    });
  } catch (error) {
    console.error("Error fetching revenue breakdown:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
