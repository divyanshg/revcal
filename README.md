# RevCal - Revenue Metrics Service

A revenue metrics service that guarantees consistency across multiple views and prevents silent revenue drift from unmapped transaction statuses.

## 🎯 Problem Statement

Build a metrics service that:
- ✅ Normalizes transaction data from multiple payment sources (Stripe, etc.)
- ✅ Uses an **allow-list** (not exclusion list) to define "collected revenue"
- ✅ Exposes the same revenue number through multiple endpoints (summary & breakdown)
- ✅ **Guarantees consistency** - both views always agree
- ✅ Catches new/unmapped statuses before they silently become revenue

## 🏗️ Architecture

```
┌─────────────┐
│   Stripe    │
│  (Test Mode)│
└──────┬──────┘
       │
       │ Sync Job (manual or scheduled)
       ▼
┌──────────────────────────────────────┐
│     Supabase Postgres Database       │
│                                      │
│  ┌────────────────────────────┐     │
│  │  transactions table        │     │
│  │  - source_system           │     │
│  │  - source_transaction_id   │     │
│  │  - amount_cents            │     │
│  │  - source_status           │     │
│  │  - canonical_status ✓      │     │
│  └────────────────────────────┘     │
│                                      │
│  ┌────────────────────────────┐     │
│  │  collected_transactions    │     │
│  │  (VIEW - allow-list only)  │     │
│  │  WHERE canonical_status    │     │
│  │        = 'collected'       │     │
│  └────────────────────────────┘     │
└──────────────────────────────────────┘
       │
       │ Both endpoints query the SAME view
       ▼
┌──────────────────────────────────────┐
│      Express API Server              │
│                                      │
│  GET /revenue/summary                │
│  GET /revenue/breakdown              │
│  POST /sync/stripe                   │
│  GET /health                         │
└──────────────────────────────────────┘
```

## 🔑 Key Design Decisions

### 1. **Allow-list Strategy**
- ✅ `canonical_status IN ('collected', 'uncollected', 'pending')`
- ✅ Only `'collected'` counts as revenue
- ❌ No exclusion lists that silently pass through new statuses

### 2. **Single Source of Truth**
- Both `/summary` and `/breakdown` query the **same database view**
- Impossible for them to disagree
- View definition: `WHERE canonical_status = 'collected'`

### 3. **Unmapped Status Detection**
```javascript
default:
  console.warn(`⚠️ UNMAPPED STATUS: "${stripeStatus}" - defaulting to PENDING`);
  return CANNONICAL_STATUS.PENDING;
```
- Unknown statuses default to `pending` (NOT collected)
- Logged for immediate detection
- Prevents silent revenue inflation

### 4. **Consistency Test**
```javascript
assert(summary.total_cents === sum(breakdown[].total_cents))
```
- Automated test that runs on every deploy
- Fails loudly with actual numbers if views drift

## 🚀 Live Deployment

**Deployed on Render:** [Your Render URL here]

### Try it:
```bash
# Health check
curl https://your-app.onrender.com/health

# Get revenue summary
curl "https://your-app.onrender.com/revenue/summary?from=2026-01-01&to=2026-01-31"

# Get daily breakdown
curl "https://your-app.onrender.com/revenue/breakdown?from=2026-01-01&to=2026-01-31"

# Trigger Stripe sync
curl -X POST https://your-app.onrender.com/sync/stripe
```

## 💻 Run Locally

### Prerequisites
- Node.js 20+
- pnpm
- Supabase account (free tier)
- Stripe test account

### Setup

1. **Clone the repo**
```bash
git clone [your-repo-url]
cd revcal
```

2. **Install dependencies**
```bash
pnpm install
```

3. **Set up Supabase database**

Run the SQL in `migrate-database.sql` in your Supabase SQL Editor:
```sql
-- Creates transactions table with allow-list constraint
-- Creates collected_transactions view
```

4. **Configure environment variables**

Create `.env`:
```bash
DATABASE_URL=postgresql://...
DIRECT_URL=postgresql://...
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_KEY=your_service_role_key

STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
```

5. **Sync initial data from Stripe**
```bash
pnpm sync
# Or: node main.js 2026-01-01 2026-01-31
```

6. **Start the server**
```bash
pnpm dev
```

7. **Run tests**
```bash
pnpm test
```

## 📊 API Endpoints

### `GET /revenue/summary?from=YYYY-MM-DD&to=YYYY-MM-DD`

Returns total revenue collected in date range.

**Example:**
```bash
curl "http://localhost:3000/revenue/summary?from=2026-01-01&to=2026-01-31"
```

**Response:**
```json
{
  "total_cents": 115000
}
```

### `GET /revenue/breakdown?from=YYYY-MM-DD&to=YYYY-MM-DD`

Returns daily breakdown of collected revenue.

**Example:**
```bash
curl "http://localhost:3000/revenue/breakdown?from=2026-01-01&to=2026-01-31"
```

**Response:**
```json
{
  "breakdown": [
    { "date": "2026-01-15", "total_cents": 35000 },
    { "date": "2026-01-20", "total_cents": 50000 },
    { "date": "2026-01-25", "total_cents": 30000 }
  ]
}
```

### `POST /sync/stripe`

Manually trigger Stripe transaction sync (last 7 days).

### `GET /health`

Health check endpoint for monitoring.

## 🧪 Edge Cases & Safeguards

### 1. **New Unmapped Status Appears**
```javascript
// Stripe adds a new status "on_hold"
mapStripeStatusToCanonical("on_hold")
// → Logs: ⚠️ UNMAPPED STATUS: "on_hold" - defaulting to PENDING
// → Returns: PENDING (not counted as revenue)
```

### 2. **Database Constraint Violation**
```sql
-- Attempt to insert invalid canonical_status
INSERT INTO transactions (canonical_status) VALUES ('paid');
-- → ERROR: check constraint violated
-- → Only 'collected', 'uncollected', 'pending' allowed
```

### 3. **View Consistency**
```javascript
// Both endpoints use identical SQL:
SELECT ... FROM collected_transactions WHERE occurred_at >= $1 AND ...
// → Impossible for summary and breakdown to disagree
```

### 4. **Invalid Date Inputs**
```bash
curl "http://localhost:3000/revenue/summary?from=invalid&to=2026-01-01"
# → 400 Bad Request: "Invalid date format. Use YYYY-MM-DD"
```

## 🎬 Demo Video

[Link to 5-minute demo video]

Covers:
- Live deployment walkthrough
- Consistency test demonstration
- Edge case: unmapped status detection
- Multi-source scalability

## ⚖️ Tradeoffs Made

### 1. **Database View vs. Application Logic**
- ✅ **Chose:** Postgres view for allow-list filtering
- **Why:** Single source of truth, impossible to have inconsistent queries
- **Tradeoff:** Less flexible than application-level filtering, but more reliable

### 2. **Upsert Strategy**
- ✅ **Chose:** `ON CONFLICT ... DO UPDATE`
- **Why:** Idempotent syncs, safe to re-run
- **Tradeoff:** Slightly slower than INSERT-only, but prevents duplicates

### 3. **Default for Unmapped Statuses**
- ✅ **Chose:** Default to `PENDING` (not collected)
- **Why:** Conservative approach prevents revenue inflation
- **Tradeoff:** Could undercount if new status is actually collected, but fails safely

### 4. **Date Range Filtering**
- ✅ **Chose:** Inclusive start, exclusive end (SQL standard)
- **Why:** `occurred_at >= $1 AND occurred_at < ($2 + 1 day)`
- **Tradeoff:** Slightly more complex than simple `BETWEEN`, but handles edge cases correctly

### 5. **Sync Strategy**
- ✅ **Chose:** Manual/on-demand sync via endpoint
- **Why:** Free tier friendly, predictable resource usage
- **Tradeoff:** Not real-time, but good enough for daily metrics

## 📚 Sources & References

### Documentation
- [Stripe API Docs - Payment Intents](https://stripe.com/docs/api/payment_intents)
- [Supabase Postgres Guide](https://supabase.com/docs/guides/database/overview)
- [Express.js Routing](https://expressjs.com/en/guide/routing.html)
- [Node-postgres Documentation](https://node-postgres.com/)

### Free Tier Accounts Used
- **Stripe Test Mode** - Payment data source
- **Supabase Free Tier** - Postgres database
- **Render Free Tier** - API deployment

### Libraries
- `stripe` - Official Stripe Node.js library
- `pg` - PostgreSQL client for Node.js
- `express` - Web framework
- `vitest` - Testing framework
- `@supabase/supabase-js` - Supabase client

### Stack Overflow / Blog Posts
- [PostgreSQL CHECK constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)
- [SQL UPSERT patterns in Postgres](https://www.postgresqltutorial.com/postgresql-tutorial/postgresql-upsert/)
- [Express error handling best practices](https://expressjs.com/en/guide/error-handling.html)

## 🤖 AI Usage

This project was built with assistance from **Claude (Sonnet 4.5)** via Claude Code.

**Chat history:** [Claude conversation share link - ADD YOUR LINK HERE]

### How AI was used:
1. **Initial architecture design** - Discussed allow-list vs exclusion-list approaches
2. **SQL schema design** - CHECK constraints and view definitions
3. **TypeScript/JavaScript implementation** - Revenue endpoints and consistency tests
4. **Error handling patterns** - Unmapped status detection
5. **Deployment configuration** - Render.yaml and Dockerfile setup

### What was reviewed/verified:
- ✅ SQL constraint correctness (tested against actual Postgres)
- ✅ Consistency test actually catches drift (artificially broke it to verify)
- ✅ Unmapped status handling (tested with mock Stripe status)
- ✅ Date range edge cases (tested boundary conditions)
- ✅ All endpoints tested manually with curl

## 📋 Project Structure

```
revcal/
├── server.js                      # Express server + health check
├── main.js                        # Stripe sync CLI tool
├── env.js                         # Environment variable validation
├── utils.js                       # Status mapping + allow-list
├── constants.js                   # Canonical status definitions
├── db.js                          # Supabase client
├── src/
│   ├── routes/
│   │   ├── revenue.js            # Revenue endpoints
│   │   └── sync.js               # Sync trigger endpoint
│   ├── jobs/
│   │   └── sync-stripe.js        # Stripe sync job
│   └── tests/
│       └── revenue.consistency.test.js
├── migrate-database.sql           # Database schema + migration
├── render.yaml                    # Render deployment config
├── Dockerfile                     # Docker deployment
└── README.md
```

## 🧪 Run Tests

```bash
# Run consistency test
pnpm test

# Watch mode
pnpm test:watch
```

The consistency test:
1. Seeds test data
2. Calls both `/summary` and `/breakdown`
3. Asserts `summary.total_cents === sum(breakdown.total_cents)`
4. **Fails loudly** with actual numbers if they disagree

## 🔐 Security Notes

- ⚠️ Never commit `.env` file
- ⚠️ Use Supabase **service role key** (Secret key) for backend, not anon key
- ⚠️ All environment variables are validated on startup via Joi schema
- ⚠️ SQL uses parameterized queries (no injection risk)

## 📈 Future Improvements

- [ ] Add second payment source (PayPal, Square) to prove multi-source works
- [ ] Scheduled sync via cron job or Render cron
- [ ] Webhook receiver for real-time Stripe updates
- [ ] Currency conversion for multi-currency support
- [ ] Metrics dashboard UI
- [ ] Alert system for unmapped statuses

## 📝 License

MIT

---

Built by [Your Name] as a take-home assessment demonstrating:
- ✅ Revenue metrics that never drift
- ✅ Allow-list strategy for safety
- ✅ Automated consistency verification
- ✅ Production deployment
