-- RevCal Database Schema
-- Run this in your Supabase SQL editor (or any Postgres instance) before starting the server.

-- ============================================================
-- transactions table
-- ============================================================
CREATE TABLE IF NOT EXISTS transactions (
  id                    BIGSERIAL    PRIMARY KEY,
  source_system         TEXT         NOT NULL,
  source_transaction_id TEXT         NOT NULL,
  amount_cents          BIGINT       NOT NULL,
  currency              TEXT         NOT NULL DEFAULT 'usd',
  source_status         TEXT         NOT NULL,

  -- Allow-list enforced at the database level.
  -- Any value outside this set is a schema violation, not a silent default.
  canonical_status      TEXT         NOT NULL
    CHECK (canonical_status IN ('collected', 'uncollected', 'pending')),

  occurred_at           TIMESTAMPTZ  NOT NULL,
  created_at            TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT transactions_source_unique
    UNIQUE (source_system, source_transaction_id)
);

-- Indexes for the revenue query patterns (date range + currency)
CREATE INDEX IF NOT EXISTS idx_transactions_occurred_at
  ON transactions (occurred_at);

CREATE INDEX IF NOT EXISTS idx_transactions_canonical_currency
  ON transactions (canonical_status, currency);

-- ============================================================
-- collected_transactions view
-- Single definition of "collected revenue" — both
-- /revenue/summary and /revenue/breakdown query this view.
-- Changing this view is the only place that needs to change
-- if the allow-list definition ever evolves.
-- ============================================================
CREATE OR REPLACE VIEW collected_transactions AS
  SELECT *
  FROM transactions
  WHERE canonical_status = 'collected';
