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
| GET | `/admin/providers/:id/impact`, `/admin/services/impact` | ADMIN, SUPER_ADMIN (read-only delete preview) |
| DELETE | `/admin/providers/:id` | ADMIN, SUPER_ADMIN (confirmation-carrying) |
| DELETE | `/admin/services` | ADMIN, SUPER_ADMIN (confirmation-carrying) |
| GET | `/admin/orders`, `/admin/stats` | ADMIN, SUPER_ADMIN |
| POST | `/admin/sweep` | ADMIN, SUPER_ADMIN |

## Deleting a provider, or the whole catalog

Social media services are the part of the platform where a "delete" button sits
directly on top of rows that carry financial history, so both admin actions run
through one guardrail instead of a `deleteMany()` on click.

**`DELETE /admin/providers/:id`** — one provider and the catalog synced from it.
**`DELETE /admin/services`** — every social media service (optionally scoped with
`providerId`). Both accept a JSON (or `?confirm=`) body of
`{ confirmation, mode: "archive" | "hard", reason? }`:

| | `archive` (default for a provider) | `hard` |
|---|---|---|
| provider row | `is_active = false` | deleted |
| its services | `is_enabled = false`, rows kept | deleted when nothing references them; **disabled** when an order or subscription does |
| live subscriptions | paused, with the reason recorded | must not exist (refusal otherwise) |
| orders, wallet, ledger | untouched | untouched |
| stored API key | kept (restore stays possible) | `SecretEntry` deleted with the provider |
| per-user rates, favourites | kept | deleted with the catalog they point at |
| reversible? | yes — re-activate / re-enable | no |

An archive is honest when there is nothing to archive: if the provider was
already deactivated the message says so instead of implying work was done. The
preview's "customer accounts using this catalog" figure counts distinct customers
up to a scan cap of 2 000 rows, because it is there to inform an admin and never
to gate a decision — the gating figures (orders in flight, live subscriptions,
total orders) are exact aggregates.

The rules are pure and unit-tested in `smm/smmDeletionRules.ts`; refusal codes
are `SMM_PROVIDER_HAS_ACTIVE_ORDERS`, `SMM_PROVIDER_HAS_ORDER_HISTORY`,
`SMM_PROVIDER_HAS_ACTIVE_SUBSCRIPTIONS`, `SMM_SERVICES_HAVE_ACTIVE_ORDERS`,
`SMM_NO_SERVICES` and `SMM_CONFIRMATION_MISMATCH`, each with a message that says
what to do instead (deactivate, wait for the sweep, cancel the plan).

Three properties make the destructive path safe rather than merely checked:

1. **Nothing is trusted to a cascade.** `smm_services.provider_id` is
   `onDelete: Cascade`, so a naive provider delete would silently eat the whole
   catalog. Every delete is explicit, in dependency order, and each `deleteMany`
   carries the dependency that would make it unsafe
   (`services: { none: {} }`, `orders: { none: {} }`, `subscriptions: { none: {} }`).
2. **One transaction, verified counts.** Impact and write happen inside the same
   `withTenantContext` transaction; the affected-row count is compared with the
   count the admin was shown, and a mismatch (an order landing in between)
   throws — rolling the whole batch back instead of leaving a half-erased
   catalog. `service_count` on the affected providers is refreshed in the same
   transaction so the admin table cannot end up quoting a stale number.
3. **The tenant boundary is asserted, not assumed.** The write runs on the
   platform context — the SMM catalog is platform-global, and a tenant GUC could
   not see every order pinning a row — so a non-super ADMIN is re-checked
   against its own `tenant_id` (`SMM_PROVIDER_NOT_IN_TENANT`, 403) and rows
   belonging to another tenant block a hard delete instead of being cascaded
   away. Prisma FK errors (`P2003`/`P2025`) are mapped to a clear 409, never a
   500 that quotes table names.

No schema change is involved: *archive* reuses `is_active` / `is_enabled` (the
same switches the sync already uses for services a provider has dropped), and
history protection is enforced by the existing `smm_orders` foreign keys — which
is also why nothing here needed a migration.

The action, the mode, the counts and the admin's reason are recorded in the
normal admin audit trail (`smm_provider_archive`, `smm_provider_hard_delete`,
`smm_services_bulk_delete`, `smm_services_bulk_archive`) — and so is a refusal
(`…_delete_denied`), outside the rolled-back transaction, so the evidence that a
guardrail was reached survives it.

## Frontend

* **`/dashboard/admin/smm` — SMM Service Management**: provider CRUD (sandbox
  or live), service sync, provider balance, catalog table with enable/disable,
  order oversight, manual status sweep, and confirmation-carrying deletion —
  **Delete** per provider row and **Delete all services** over the catalog, each
  opening a dialog that first fetches `…/impact`, shows what depends on the rows
  (services, orders, in-flight orders, live subscriptions, custom rates,
  favourites, billed volume), offers *Deactivate* vs *Delete permanently* with
  the server's own verdict on each, and does not enable its action button until
  the required phrase has been typed (`PEAK_SMM` for a provider,
  `DELETE ALL SERVICES` for the catalog) and the irreversibility acknowledged.
  A refusal (in-flight order, history, another tenant's rows) is surfaced
  verbatim from the API and leaves the dialog open with the catalog untouched.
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

## Phase 2 (2026-08-19) — the six deferred features, now shipped

| Feature | How it works |
|---|---|
| **Per-user pricing** (`smm_user_prices`) | An admin sets a customer's rate per service; `effectiveRate()` prefers a valid override and falls back to the list rate. A rate **below provider cost is refused** — a typo cannot sell at a guaranteed loss. The catalog, the quote and the charge all use the same resolved rate. |
| **Favourite services** (`smm_favorite_services`) | Toggle per service; the catalog returns `isFavorite` in the same query pass, and the order form can filter to favourites only. |
| **Mass order** | Paste `service id \| link \| quantity` lines. Each line gets a deterministic key (`<batch>-L<n>`) and goes through the **same** `placeOrder()` path, so a bad line reports its own error without discarding the batch, and re-submitting an identical batch creates nothing new. Capped at 100 lines. |
| **Subscriptions** (`smm_subscriptions`) | Auto-orders one run every N minutes up to `posts` runs or `expires_at`. `planSubscription()` quotes the **maximum total spend before the first charge**; the sweep (5 min) uses `subscriptionRunKey(id, runIndex)` so a replayed sweep cannot double-charge a run, and expiry is evaluated *before* a run so an expired subscription can never place one last order. Pause/resume/cancel are guarded against terminal states. |
| **Average completion time** | Hourly sweep averages charge→completion across the last 25 completed orders per service. Fewer than 3 usable samples leaves the average NULL and the UI says "Not enough data" rather than quoting an invented figure. |
| **Reseller API v2** | `POST /api/v2/smm` speaks the standard SMM contract (`key` + `action`: services/add/status/orders/balance/refill/refill_status/cancel) with the ecosystem's flat JSON shape — an existing reseller client needs no special-casing. Keys are SHA-256 hashed on the shared `ApiKey` table under the `smm:reseller` scope; the plaintext is shown exactly once. Ownership is in the WHERE clause, so a reseller can only ever read their own orders. |

**One money path.** Manual, mass, subscription and API orders all call
`placeOrder()`, so wallet debits, refunds, duplicate protection and per-user
pricing behave identically no matter how the order arrived. `smm_orders.source`
records which (`MANUAL | MASS | SUBSCRIPTION | API`).

Migration `20260819160000_smm_panel_phase2` (3 tables + 2 columns, RLS on all
three); rollback in `scripts/smm-panel-phase2-rollback.sql`.
Verification: `tests/smmPanelPhase2.test.ts` — 24 tests over pricing fallback,
mass-order parsing (including the partial-failure contract), the subscription
lifecycle state machine, average-time arithmetic and the reseller status
mapping. Suite: **188 files · 2,277 tests · 0 failures.**

### DB verification (2026-08-19)

`tests/smmPanelDb.test.ts` — 10 integration tests against **real PostgreSQL 17**
proving the wallet actually moves: debit equals the quote with one `SMM-<id>`
ledger row, a replayed idempotency key produces no second debit, a per-user
override changes the real charge, a bad mass-order line does not discard the
good ones, a refund credits exactly once, and the subscription sweep charges
one run while an immediate re-run charges nothing. See
`docs/ops/embedded-pg-evidence-2026-08-19.md`.

## Provider / service deletion (2026-10-19)

`tests/smmDeletionRules.test.ts` — 20 tests over the guardrail itself: the
confirmation phrase (including that a *different* provider's code is not a
confirmation for this one), the active-status set derived from the status
machine's own `isTerminalSmmStatus` so "still needed by an order" cannot drift
from what the sweeps consider settled, every refusal code, the archive-vs-hard
split, and the count guard that turns a mismatched delete into an abort.

`tests/smmPanelDeletionDb.test.ts` — 11 integration tests against **real
PostgreSQL 17** under FORCE RLS: a preview changes nothing; a refused hard
delete leaves services, provider, wallet balance and ledger row count
byte-identical and is written to the audit trail as a denial; history pins a
service even after its order completes; an in-flight order refuses a bulk
catalog wipe outright; archiving pauses a live subscription and hides the
catalog while the order still resolves its service and provider names; a hard
delete of a clean provider takes its catalog, its per-user rates, its
favourites, its terminal subscription history and its **stored credential**, and
nothing else; a bulk wipe deletes only never-ordered rows, disables the
history-pinned ones and refreshes `service_count`; and a plain ADMIN is blocked
from another tenant's provider (403) where a super admin is not.

`frontend/tests/components/SmmDeletionAdmin.test.tsx` — 9 tests on the dialog:
impact comes from the API, the permanent option is disabled when the server says
history needs the rows, nothing is sent without the exact phrase plus the
acknowledgement, switching mode re-locks the action, the archive and hard calls
carry the right body, and an API refusal is shown verbatim with the catalog
still on screen.

### Still not built in the SMM module

Provider-side service caching (the 15-minute JSON cache the PHP script used —
WMPC syncs on demand instead), and SmartPanel's tickets/blog/affiliate
features, which the WMPC platform already provides as first-class modules.
