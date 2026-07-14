import { Router } from "express";
import { getRevenueSummary, getRevenueBreakdown } from "../queries/revenue.js";

const router = Router();

function isValidDate(dateString) {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) return false;
  const date = new Date(dateString);
  return date instanceof Date && !isNaN(date.getTime());
}

// GET /revenue/summary?from=YYYY-MM-DD&to=YYYY-MM-DD[&currency=usd]
router.get("/summary", async (req, res) => {
  const { from, to, currency } = req.query;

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
    res.json(await getRevenueSummary(from, to, currency));
  } catch (error) {
    console.error("Error fetching revenue summary:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// GET /revenue/breakdown?from=YYYY-MM-DD&to=YYYY-MM-DD[&currency=usd]
router.get("/breakdown", async (req, res) => {
  const { from, to, currency } = req.query;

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
    res.json(await getRevenueBreakdown(from, to, currency));
  } catch (error) {
    console.error("Error fetching revenue breakdown:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
