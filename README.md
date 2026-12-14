# RevCal: revenue metrics that never drift

> A revenue metrics service that guarantees every view reports the same number, and keeps unknown payment statuses from silently counting as revenue.

![Node.js](https://img.shields.io/badge/node-20+-339933?logo=node.js&logoColor=white)
![Postgres](https://img.shields.io/badge/postgres-supabase-4169E1?logo=postgresql&logoColor=white)
![Tests: Vitest](https://img.shields.io/badge/tests-vitest-6E9F18?logo=vitest&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-green)

## The problem

Revenue dashboards drift in two common ways:

1. **Views disagree.** The summary total and the daily breakdown are computed by different queries, and one day they stop matching.
2. **New statuses leak in.** Revenue is defined as "everything except failed and refunded", so when the payment provider adds a status, it counts as revenue by default.

RevCal is designed so that neither can happen.

## How it works

```text
 Stripe (test mode)
        │  sync job: idempotent upsert, ON CONFLICT DO UPDATE
        ▼
 ┌──────────────────────────── Postgres ────────────────────────────┐
 │ transactions                                                      │
 │   source_system, source_transaction_id, amount_cents, currency,   │
 │   source_status, canonical_status  CHECK IN (collected,           │
 │                                     uncollected, pending)         │
 │                                                                   │
 │ collected_transactions  VIEW: WHERE canonical_status='collected'  │
 └──────────────────────────────┬────────────────────────────────────┘
                                │  both endpoints read the same view
                                ▼
          Express API: GET /revenue/summary · GET /revenue/breakdown
```

### Key design decisions

| Decision | Why | Trade-off |
|---|---|---|
| **Allow-list, not exclusion list.** Only `collected` counts as revenue. | A new status can never become revenue by accident. | Each new status needs an explicit mapping. |
| **Unknown statuses map to `pending` and log a warning.** | Fails safe: revenue can be undercounted but never inflated. | A genuinely collected new status is undercounted until it's mapped. |
| **A database `CHECK` constraint on `canonical_status`.** | Invalid values are rejected at the schema level, not just in app code. | Schema migration needed to add a status. |
| **One Postgres view feeds both endpoints.** | Summary and breakdown cannot disagree by construction. | Less flexible than per-endpoint queries. |
| **Idempotent upserts keyed on `(source_system, source_transaction_id)`.** | Sync is safe to re-run, and other payment sources can be added. | Slightly slower than insert-only. |
| **Breakdown uses `generate_series`.** | Every day in the range is returned, including zero-revenue days. | |

```js
// src/utils.js
switch (stripeStatus) {
  case "succeeded":                return COLLECTED;
  case "pending": case "processing":
  case "requires_action": case "requires_confirmation":
                                   return PENDING;
  case "canceled": case "failed":
  case "requires_payment_method":  return UNCOLLECTED;
  default:
    console.warn(`UNMAPPED STATUS DETECTED: "${stripeStatus}"`);
    return PENDING;                // never counted as revenue
}
```

## API

| Endpoint | Description |
|---|---|
| `GET /revenue/summary?from=YYYY-MM-DD&to=YYYY-MM-DD[&currency=usd]` | Total collected revenue in the range (both dates inclusive) |
| `GET /revenue/breakdown?from=YYYY-MM-DD&to=YYYY-MM-DD[&currency=usd]` | Collected revenue per day, including zero days |
| `POST /sync/stripe` | Pull recent transactions from Stripe |
| `GET /health` | Health check |

```bash
$ curl "localhost:3000/revenue/summary?from=2026-01-01&to=2026-01-31"
{ "total_cents": 115000, "currency": "usd" }

$ curl "localhost:3000/revenue/breakdown?from=2026-01-15&to=2026-01-16"
{ "breakdown": [ { "date": "2026-01-15", "total_cents": 35000 },
                 { "date": "2026-01-16", "total_cents": 0 } ],
  "currency": "usd" }
```

Invalid dates return `400 Bad Request`.

## Tests

`pnpm test` runs Vitest against a live database:

- summary `total_cents` equals the sum of breakdown `total_cents`
- the breakdown includes every day in the range, including zero-revenue days
- uncollected transactions never appear in totals
- unmapped statuses default to `pending`, and every known Stripe status maps correctly

The consistency test was checked by deliberately breaking a query and confirming that it fails.

## Run locally

**Requirements:** Node 20+, pnpm, a Postgres database (Supabase free tier works) and a Stripe test-mode key.

```bash
git clone https://github.com/divyanshg/revcal.git
cd revcal
pnpm install

# 1. Create the schema: run migrate-database.sql in the Supabase SQL editor or with psql
psql "$DIRECT_URL" -f migrate-database.sql

# 2. Configure secrets
cp .env.example .env    # fill in DATABASE_URL and STRIPE_SECRET_KEY (sk_test_...)
```

The `pnpm` scripts inject secrets with [`myssh vault run`](https://github.com/divyanshg/myssh-cli). Without myssh, use a `.env` file and run the commands directly:

```bash
node src/jobs/sync-stripe.js   # sync Stripe test transactions
npx tsx watch server.js        # API on http://localhost:3000
npx vitest run                 # tests (server must be running)
```

Environment variables are validated at startup with Joi, and every SQL query is parameterized.

## Project structure

```text
revcal/
├── server.js                 # Express app and health check
├── migrate-database.sql      # table, CHECK constraint, indexes, view
├── src/
│   ├── config/{env,db}.js    # Joi-validated env, pg pool
│   ├── constants.js          # canonical statuses
│   ├── utils.js              # Stripe → canonical status mapping
│   ├── queries/revenue.js    # summary and breakdown SQL
│   ├── routes/               # /revenue, /sync
│   ├── jobs/sync-stripe.js   # idempotent Stripe sync
│   └── tests/                # consistency and edge-case tests
├── Dockerfile
└── render.yaml               # Render deployment
```

## Roadmap

- [ ] A second payment source (PayPal or Razorpay) to prove the multi-source model
- [ ] Scheduled sync and a Stripe webhook receiver
- [ ] Alerts when an unmapped status appears
- [ ] Multi-currency conversion

## Notes

Built as a take-home assessment. I used Claude (via Claude Code) to help with architecture discussion, SQL and test scaffolding. I verified every constraint, edge case and test myself against a real Postgres database.

## License

[MIT](LICENSE)
