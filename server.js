import express from "express";
import revenueRouter from "./src/routes/revenue.js";
import syncRouter from "./src/routes/sync.js";
import pool from "./src/config/db.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Health check — reuses the shared pool, no open/close per request
app.get("/health", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({
      status: "healthy",
      timestamp: new Date().toISOString(),
      database: "connected",
    });
  } catch (error) {
    res.status(503).json({
      status: "unhealthy",
      timestamp: new Date().toISOString(),
      database: "disconnected",
      error: error.message,
    });
  }
});

// Mount routes
app.use("/revenue", revenueRouter);
app.use("/sync", syncRouter);

app.listen(PORT, () => {
  console.log(`🚀 Revenue API server running on port ${PORT}`);
  console.log(`📊 Revenue endpoints: /revenue/summary, /revenue/breakdown`);
  console.log(`🔄 Sync endpoint: POST /sync/stripe`);
  console.log(`💚 Health check: GET /health`);
});

export default app;
