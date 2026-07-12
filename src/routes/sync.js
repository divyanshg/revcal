import { Router } from "express";
import { syncStripeTransactions } from "../jobs/sync-stripe.js";

const router = Router();

// POST /sync/stripe - Trigger manual sync
router.post("/stripe", async (req, res) => {
  try {
    const result = await syncStripeTransactions();
    res.json({
      success: true,
      message: `Synced ${result.synced} transactions`,
      synced: result.synced,
    });
  } catch (error) {
    console.error("Sync endpoint error:", error);
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

export default router;
