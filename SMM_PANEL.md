# WMPC SMM Panel

## Status

Shipped 2026-08-19. The SMM (social media marketing) reseller engine runs
natively on the WMPC stack — **PostgreSQL + Prisma + Express + Next.js/React**
— and replaces the legacy **SmartPanel 4.2 PHP/CodeIgniter 3/MySQL** script
that inspired it. No PHP, no CodeIgniter, no jQuery, no MySQL.

## Why it is a separate module from `NigerianServiceCatalog`

SMM used to be a single `service_type = 'SMM'` row in the Nigerian services
catalog, priced like a bill payment with a flat `product_code`. That shape
cannot express what an SMM service actually is:

| SMM reality | Flat catalog row |
|---|---|
| price is **per 1,000 units** | single face value |
| quantity has a per-service min/max | no quantity concept |
| each internal service maps to **one external provider service id** | one provider per service *type* |
| delivery is asynchronous with start count / remains | one-shot fulfilment |
| drip-feed, refill, cancel are per-service capabilities | none |

So SMM now has its own catalog, order table and provider registry. The
`SMM` Nigerian-services entry remains for the simple "boost this post" style
purchase; the panel below is the real engine.

## Data model (4 tables)

| Table | Purpose |
|---|---|
| `smm_providers` | External panels. API URL, encrypted API key reference, balance, default markup, sandbox flag, sync stats. |
| `smm_services` | Internal catalog. Provider service id, name/category/kind, provider rate + customer `rate` per 1,000, min/max, dripfeed/refill/cancel flags, `deny_duplicates`. |
| `smm_orders` | Wallet-funded orders. Link, quantity, charge, status, provider order id, start count/remains, drip-feed runs/interval, refill id, idempotency key, sync backoff. |
| `smm_order_events` | Per-order status/audit trail. |

Migration `20260819120000_smm_panel_engine` (RLS `tenant_isolation` on all four);
rollback in `scripts/smm-panel-rollback.sql`.

## Mapping from the legacy PHP script

| SmartPanel (PHP) | WMPC (TypeScript) |
|---|---|
| `app/libraries/smms/standard.php` | `src/services/smm/smmProviderClient.ts` |
| `app/modules/order/controllers/order.php` | `src/services/smm/smmRules.ts` + `smmPanel.service.ts` |
| `admin/provider.php`, `admin/services.php`, `admin/order.php` | `frontend/src/app/dashboard/admin/smm/page.tsx` |
| `/order/new_order` view | `frontend/src/app/smm/page.tsx` |
| `cron/status`, `cron/provider` | sweep in `src/jobs/sweeps.job.ts` (2 min) + admin `POST /smm/admin/sweep` |
| MySQL `orders`, `services`, `api_providers` | the four Prisma models above |
| CI sessions/CSRF | existing WMPC JWT auth + RBAC middleware |

### Two deliberate departures from the PHP original

1. **TLS verification is always on.** The PHP connector shipped
   `CURLOPT_SSL_VERIFYPEER = 0` / `CURLOPT_SSL_VERIFYHOST = 0`, which makes
   every provider call — carrying the API key — MITM-able. The client refuses
   a non-`https` provider URL outright.
2. **The API key never leaves the server.** Keys are stored through the
   platform secret store (AES-encrypted `SecretEntry`), referenced from the
   provider row by key name; the admin API returns `hasApiKey`, never the key.

## Order engine rules (`smmRules.ts`, pure + unit-tested)

* **Charge** = `ceil(rate × quantity ÷ 1000)` to the kobo — rounding never
  sells below cost.
* **Custom comments** derive quantity from the comment count; a client-sent
  quantity is ignored.
* **Package** services are one indivisible unit.
* **Drip-feed**: `quantity` is per run, the customer is billed `runs ×
  quantity`, the provider receives the per-run quantity; interval is bounded at
  1440 minutes (24h) and runs at 100.
* **Duplicate protection** (`deny_duplicates`) blocks a second live order for
  the same service + link.
* **Status mapping** normalises the messy provider vocabulary
  (`In progress`/`inprogress`/`Partial`/`Cancelled`…). Anything unknown maps to
  `PROCESSING` — an unrecognised status can never silently complete an order
  (money released) or refund it.

## Money doctrine

| Movement | Deterministic reference |
|---|---|
| Charge | `SMM-<orderId>` |
| Full refund | `SMM-REFUND-<orderId>` |
| Partial-delivery refund | `SMM-PARTIAL-<orderId>` |

* Debit happens **before** the provider call, under a `PENDING → CHARGED`
  guarded claim; the provider dispatch is a second `CHARGED → PROCESSING`
  claim. A crash between them resumes exactly once.
* A provider rejection refunds in full inside a guarded claim
  (`CHARGED/PROCESSING/IN_PROGRESS → REFUNDED`) — money is never stranded
  against an order that will never deliver.
* `PARTIAL` issues a pro-rata credit for `remains`, rounded **down**, so a
  provider over-reporting `remains` can never refund more than was charged.
* Every credit/debit rides in the same transaction as its status claim, via the
  canonical `debitWalletInTx` / `creditWalletInTx` primitives.

## API surface (`/api/v1/smm`)

| Method | Path | Access |
|---|---|---|
| GET | `/services` | public |
| POST | `/services/quote` | public (authoritative price) |
| POST | `/orders` | customer |
| GET | `/orders` | customer |
| POST | `/orders/:id/sync` | customer (ownership-checked) |
| POST | `/orders/:id/cancel` | customer |
| POST | `/orders/:id/refill` | customer |
| GET/PUT | `/admin/providers` | ADMIN, SUPER_ADMIN |
| POST | `/admin/providers/:id/sync-services` | ADMIN, SUPER_ADMIN |
| POST | `/admin/providers/:id/sync-balance` | ADMIN, SUPER_ADMIN |
| GET | `/admin/services`, PATCH `/admin/services/:id` | ADMIN, SUPER_ADMIN |
| GET | `/admin/orders`, `/admin/stats` | ADMIN, SUPER_ADMIN |
| POST | `/admin/sweep` | ADMIN, SUPER_ADMIN |

## Frontend

* **`/dashboard/admin/smm` — SMM Service Management**: provider CRUD (sandbox
  or live), service sync, provider balance, catalog table with enable/disable,
  order oversight, manual status sweep.
* **`/smm` — customer panel**: category + search, service-type-aware form
  (comments box for custom comments, package notice, drip-feed runs/interval),
  a live server quote before the wallet is touched, and order tracking with
  refresh/cancel/refill.

Both are linked from the sidebar (`SMM Panel` for admins, `SMM` for customers).

## Sandbox posture

A provider marked **sandbox** runs entirely in-process: a deterministic catalog
of ~12 services across Instagram/TikTok/YouTube/X, deterministic order ids
(`SBX-SMM-<orderId>`, so a retry never double-orders) and a deterministic
status progression. An operator can exercise the whole flow — sync catalog,
order, charge, status sweep, partial refund — with no external account and no
network egress.

## Verification

`tests/smmPanel.test.ts` — 23 tests over pricing, order planning (comments /
package / drip-feed bounds), the status machine (including "unknown status
never becomes terminal"), partial-refund arithmetic, the provider client
contract (form encoding, https enforcement, provider-error surfacing, catalog
normalisation, deterministic sandbox) and reference/idempotency helpers.
Suite: **185 files · 2,198 tests**; typecheck, lint, baseline:check,
openapi:check, sdk, diagrams and docs-portal all regenerated and green.

## Not built (deliberately)

Subscriptions/auto-renewing SMM services, mass order upload, a reseller-facing
API v2 for other panels and per-user custom pricing all exist in the legacy
script. They are natural extensions of these tables but were left out of this
pass rather than shipped half-wired.
