# WMPC Test Report — 2026-08-11

> **Current evidence pointer (2026-09-27):** this file preserves the original 2026-08-11 test narrative. The current verified baseline is commit `92faf42`, hosted CI [run 36276839836](https://github.com/subwindels-hash/WMPC/actions/runs/36276839836): backend 2,357 tests, frontend 90 tests, eight deterministic browser journeys, backend/frontend/mobile gates, real PostgreSQL tenant/DR evidence, and the 13-criterion release gate all passed. These results do not certify hosted staging. Current phase and blockers: [`docs/ops/production-readiness-status-2026-09-27.md`](docs/ops/production-readiness-status-2026-09-27.md).

## Summary

| Suite | Result |
|---|---|
| `npm --prefix backend run db:migrate:baseline:check` | ✅ PASS — `71 enums · 664 tables · 6,241 cols · 335 uniq · 1,278 idx · 276 FK` — 000000000000_baseline matches schema |
| `npm --prefix backend test` | ✅ **139 files passing | 31 DB-gated skipped (170 total) · 1,450 tests passed · 0 errors** — incl. 20 `tenantIsolation*`/`tenantRls*` files / 249 tests (53 in `tenantIsolationTenantContextAdoption.test.ts` after the phase-5a pins) |
| `npm --prefix backend run lint` | ✅ clean (`eslint src/ tests/`) |
| `npm --prefix backend run typecheck` | ✅ clean (`tsc --noEmit`, 0 errors) |
| `npm --prefix frontend run build` | pending |
| Frontend static pages | 162 |

### Worker OOM fix (2026-08-11)

Vitest forks-pool workers run many files sequentially in one process; per-file module graphs (the generated Prisma client alone is ~12 MB per `PrismaClient` over 664 models) are only partially released between files, so a worker crossed the default ~2 GB V8 heap limit and died (`Worker exited unexpectedly`, `V8 FatalProcessOutOfMemory`) after all its tests had passed — all 139 files green but the run exited 1. Fixed by raising the forks-pool worker heap to 3 GB in `backend/vitest.config.ts` (`poolOptions.forks.execArgv: ['--max-old-space-size=3072']`); measured need ≈1.5 GB/worker, GitHub-hosted runners provide 7 GB. Full suite now exits 0.

### Live-DB test gate (`tests/dbGate.ts`)

31 test files require a live PostgreSQL connection (`new PrismaClient()` + real queries). They are pure DB-integration suites that can never pass offline (the sandbox engine binary is a placeholder — see Generation below). Each is wrapped with `describeDb` from `backend/tests/dbGate.ts`, which maps to `describe.skip` unless `WMPC_RUN_DB_TESTS=1`. This makes the offline suite honest (no false-timeout failures) while keeping the suites executable on staging:

```bash
WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm --prefix backend test   # staging only
```

Sandbox limitation (2026-08-12 update): a **real PostgreSQL 17.10 server now runs in-sandbox** (embedded-postgres npm binaries) and the SQL-level evidence suite is executed against it (migrations, verify SQL, 17/17 two-tenant negative tests — see the Staging-Only Suites section). The 31 `describeDb` suites still cannot run here because the **Prisma native query engine** cannot be downloaded (binaries.prisma.sh egress blocked; no 5.20 WASM engine exists — verified 2026-08-12); suites needing external providers (real S3, Paystack, malware scan) remain stubbed/offline.

## Backend — Foundation Contracts (new)

File: `backend/tests/tenantIsolation.test.ts` — pure-helper, no DB, 100% offline.

| Describe | Tests | What is locked |
|---|---|---|
| `tenant GUC sanitization` | 3 | `'` escaped to `''`, `;` stripped, 128-char cap, 6× `SET LOCAL` statements (`ROLE` + 5 GUCs) |
| `AsyncLocalStorage tenant context` | 2 | concurrent tenant isolation (ALS), null outside context |
| `X-Tenant-ID header parsing` | 4 | numeric id vs slug fallback, array header, empty handling |
| `frontend tenant storage key contract` | 2 | `wmpc_tenant_id` key, `X-Tenant-ID` case-insensitive |
| `RLS additive migration contracts` | 5 | file exists, 29 tables covered, `shared_with_tenant_id` special, GUC + super-admin, DROP-before-CREATE (29 each), helpers, WITH CHECK (29) |
| `withTenantId payload helper` | 1 | inject when undefined, respect explicit, null context pass-through |
| `certification boundary invariants` | 2 | 4.4% gap quantified, pending staging evidence list |

All tests are deterministic and run without network or DB.

## Backend — Tenant-Isolation Contract Families (19 files, 196 tests)

All pure-helper / source-scan contracts, 100% offline:

| File | Tests | Locks |
|---|---|---|
| `tenantIsolation.test.ts` | 19 | GUC sanitization, ALS, header parsing, foundation migration shape |
| `tenantIsolationCoreCommerce` / `Communication` / `AnalyticsBi` / `AffiliateCommission` / `SubscriptionGiftcardPayments` / `CustomerCareAi` / `DataPlatformMeshContent` / `WorkflowSearchGovernance` | — | per-module 000001–000008 policy + stamp contracts |
| `tenantIsolationMediaFiles` / `EventsCommunity` / `EscrowLifecycle` / `LoyaltyBundle` / `WebhooksIntegrations` | — | P3 long-tail module contracts |
| `tenantIsolationBatchRemaining.test.ts` | — | 9 finish-module tables: ENABLE + policy + GUC shape |
| `tenantIsolationWebhooksIntegrationsFinish.test.ts` | — | FINAL_TABLES (9) + PLATFORM_GLOBAL_TABLES (19) constants, stamp regexes, verify-2k expectation |
| `tenantIsolationBatchStamps` / `BatchAuditLog` | — | 133-service stamp census + 31-site auditLog census (STAMPS_BATCH.md is source of truth) |
| `tenantRlsMigrationIntegrity.test.ts` | 4+ | **zero phantom policy targets across all migrations**; every numbered-batch target exists in the baseline; **completeness invariant: exactly 645 tenant-bound tables, all covered** |

## Backend — Pre-existing Suites (150 files incl. gated; 119 passing + 31 gated)

All sessions 2–32 pure-helper tests continue to pass, including:

- `authFoundation` (hashing), `apiUsage`, `health`, `pagination`, `qr`, `bulkCsv`, `cartRefund`, `coupon`, `creator`, `dispute`, `emailTemplate`, `enterpriseCatalog`, `featureFlag`, `financialOverview`, `flashSale`, `food`, `forum`, `imageSearch`, `legal`, `loyalty`, `monetization`, `nigerianService`, `platformFeatureControl`, `retention`, `shippingZone`, `storefront`, `twoFactor`, `unifiedProduct`, `vendorSla`, `vendorStore`
- Session deep suites: `session10`–`session32Deep` (incl. `session32Deep` consumer registry completeness, notifier templates)
- `locationEngine`, `session11`–`session30Expanded` / `session31Deep` / `session32` (payment execution, financial event bus routing, baseline DDL)

Sample run (post-stub-engine, post-OOM-fix):

```
Test Files  139 passed | 31 skipped (170)
     Tests  1450 passed (1972)
     Errors  0
  Duration  ~89s (transform + collect + tests)
```

Latest run (2026-08-12, FORCE-RLS phase 5a — jobs/queue/middleware/controllers adoption):
5a added 18 contract tests (35 → 53 in `tenantIsolationTenantContextAdoption.test.ts`): per-file wrapper
pins (escrowRelease.job 4, eventReminder.job 3, subscriptionRenewal.job 5, fraudScan.job 5,
notification.worker 5, rbac.middleware 1, animalMarketplace.controller 1, security.controller 1,
storefront.controller 2),
non-service census (27 wrappers / 9 files — no strays), no-stray-`PrismaClient` in job/worker files,
platform-context discovery reads + per-row tenant writer scopes for out-of-request code, giant-tx and
network-in-tx guardrails, explicit tenant stamps on job-created rows, and the src-wide
`prisma.$transaction(` = 0 burn-down pin.

Generation for offline CI (self-contained — no stub server needed):

```bash
npm ci --prefix backend --no-audit --no-fund
npm --prefix backend run db:generate:offline   # WASM-only; fetch-engine download no-op'd by the script
npm --prefix backend test
```

## Frontend

No frontend unit tests are configured in this workspace (Next.js 14.2.6). Static certification is via `next lint`, `tsc --noEmit`, and `next build` (162 pages). Tenant header injection (`frontend/src/lib/api.ts`) and storage (`wmpc_tenant_id` + `useTenant`) are covered indirectly by the backend `tenantIsolation.test.ts` contract tests until frontend harness is added.

## Staging-Only Suites

**Executed in-sandbox on real PostgreSQL 17.10 — 2026-08-12** (transcript: `docs/ops/embedded-pg-evidence-2026-08-12.md`; reproducible: `backend/scripts/pg-evidence/*`):

- ✅ `backend/scripts/tenant-rls-verify.sql` — 13 result sets / 791 rows; census **645 ENABLE · 29 FORCE · 645 policies** (runner: `scripts/pg-evidence/verify-rls.mjs`)
- ✅ Two-tenant negative tests — **17/17 PASS** (`scripts/pg-evidence/two-tenant-negative-tests.mjs`): read isolation, cross-tenant INSERT/UPDATE/DELETE denial, NULL-tenant denial, no-GUC zero rows, SUPER_ADMIN bypass, FORCE owner-bypass closed, foundation-FORCE flow, EXPLAIN index scan
- ✅ 52/52 migrations on a FRESH empty database (`scripts/pg-evidence/apply-migrations.mjs`) — fixed pre-existing drift in `20260811012000_animal_livestock_commerce`
- ✅ Legacy backfill dry-run — fresh DB has NULL-tenant rows only in `homepages` (known platform seed; classification decision pinned in evidence doc §4 finding 2)
- ⏳ Payment provider webhook signature verification (HMAC with real secrets) — needs external credentials
- ⏳ Malware-scanned media upload flow — needs scanner credentials
- ⏳ Backup restore drill — needs staging ops

Still required on the provisioned staging instance (sign-off gate): real `prisma migrate deploy` + psql transcripts + the 31 `describeDb` suites (`WMPC_RUN_DB_TESTS=1`), which need the Prisma native engine (binaries.prisma.sh egress is blocked in the sandbox).

## How to Reproduce

```bash
# Backend offline generation + tests
npm ci --prefix backend --no-audit --no-fund
node backend/scripts/stub-engine-server.mjs 5555 &
PRISMA_ENGINES_MIRROR=http://127.0.0.1:5555 npm --prefix backend run db:generate:offline
kill %1
npm --prefix backend run db:migrate:baseline:check
npm --prefix backend test

# Frontend
npm ci --prefix frontend --no-audit --no-fund
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

## Known Gaps

- Tenant binding is code-complete (645/664 tables = 97.1%, all tenant-bound tables covered; 19 platform-global tables intentionally unbound). **RLS negative tests PASSED in-sandbox on real PG 17.10 (17/17, 2026-08-12)**; the provisioned staging instance must re-run the same scripts for sign-off.
- The 31 `describeDb`-gated suites are skipped offline; they must run once on staging (`WMPC_RUN_DB_TESTS=1`) before production sign-off (they need the Prisma native engine — egress-blocked in the sandbox).
- No hosted CI run URL (`.github/workflows/ci.yml` push rejected — `workflows` permission awaited; file staged on `arena/019ff52c-shop`).
- Error-path coverage for tenant middleware is contract-tested (header parsing, sanitization) but not integration-tested against a live Express server.

---

## 2026-10-24 — WMPC Global Digital Gift Card Store (session evidence)

Scope: the WMPC-native gift card store (buyer journey, secure delivery,
redemption, admin console). All commands run in this workspace on
2026-10-24.

| Check | Command | Result |
|---|---|---|
| Backend typecheck | `npm --prefix backend run typecheck` | ✅ 0 errors (`[typescript] unchanged project checks`) |
| Gift card acceptance suite | `npx vitest run tests/giftCardStoreAcceptance.test.ts` | ✅ **25/25 passed** (25) |
| Gift card regression subset | `npx vitest run tests/giftCard` | ✅ **88 passed** / 128 DB-gated skipped (18 files: 8 passed, 10 skipped) |
| Live end-to-end walk | `node scripts/gift-card-store-e2e.mjs` | ✅ **31/31 checks passed** |
| Frontend typecheck | `npm --prefix frontend run typecheck` | ✅ 0 errors |
| Frontend lint | `npx next lint` | ✅ no errors or warnings from the new `giftCardStore` files |
| Frontend generators | `routes:check`, `ui:check`, `tokens:check` | ✅ all in sync |
| Migration | `prisma/migrations/20261024120000_gift_card_store` | ✅ applied on local PostgreSQL (`1 applied / 106 skipped`) |

### Live end-to-end run (31/31)

`backend/scripts/gift-card-store-e2e.mjs` against the running API and the local
PostgreSQL (demo buyer `testcustomer@windels.test`, NGN wallet):

1. sign-in · 2. verified wallet top-up · 3. seven NG denominations with premium
finishes + pre-purchase restrictions · 4. cross-currency purchase refused with a
clear reason (no auto-conversion) · 5. server-authoritative quote · 6. purchase →
`PAID` order + `ACTIVE` card + secret-free package · 7. idempotent replay returns
the same card/order · 8. card listed in the buyer account (no credentials in the
list) · 9. front/back/QR/barcode served to the owner only with `no-store`, and
401 anonymously · 10. owner reveal of code + PIN (`no-store`) · 11. partial
redemption moves exactly half · 12. duplicate redemption replays the same
reference without moving money · 13. over-redemption refused
(`GIFT_CARD_INSUFFICIENT_BALANCE`) · 14. remainder redeems to `FULLY_REDEEMED`
· 15. exhausted card refused · 16. balance reads ₦0 · 17. receipt matches order,
serial, currency, region and expiry and carries no credential · 18. public
verification resolves the card without balance or secret · 19. QR payload points
at the verification page and contains neither serial nor code · 20. a card
outside the account is not readable.

Artifacts written by the run: `/tmp/wmpc-gift-card-e2e.json`,
`/tmp/wmpc-gift-card-back.png`.

### Known gaps / caveats

* `describeDb` suites (including gift-card DB integration) remain gated behind
  `WMPC_RUN_DB_TESTS=1`; the lifecycle is covered instead by the live E2E walk
  above, which exercises the real service + PostgreSQL path.
* Delivery email logs `send failed` locally (no SMTP); in-account delivery is
  authoritative and no credential is ever emailed.
* Mobile/tablet/desktop responsiveness was verified by inspection of the
  responsive layout classes (`sm:`/`lg:`/`xl:` breakpoints, 5:3 card aspect,
  horizontally scrollable admin tables) rather than by a browser screenshot in
  this session.
