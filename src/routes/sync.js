import { Router } from "express";
import { syncStripeTransactions } from "../jobs/sync-stripe.js";

const router = Router();

// POST /sync/stripe
// Body (optional): { "from": "YYYY-MM-DD", "to": "YYYY-MM-DD" }
router.post("/stripe", async (req, res) => {
  const { from, to } = req.body ?? {};

  const startDate = from ? new Date(from) : undefined;
  const endDate = to ? new Date(to) : undefined;

  if ((from && isNaN(startDate)) || (to && isNaN(endDate))) {
    return res.status(400).json({
      error: "Invalid date format. Use YYYY-MM-DD for from and to",
    });
  }

  try {
    const result = await syncStripeTransactions({ startDate, endDate });

    if (result.skipped) {
      return res.status(409).json({
        success: false,
        message: "A sync is already in progress",
      });
    }

    res.json({
      success: true,
      message: `Synced ${result.synced} transactions`,
      synced: result.synced,
    });
  } catch (error) {
    console.error("Sync endpoint error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
