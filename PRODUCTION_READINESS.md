# WMPC Production Readiness — 2026-08-11

## Status: NOT PRODUCTION CERTIFIED

This document is the single source of truth for release gating. **Do not deploy to production** until every blocker below is evidenced on staging PostgreSQL with signed checklists.

## 1. Build & Static Certification — PASS

| Check | Command | Result | Evidence |
|---|---|---|---|
| Baseline migration | `npm --prefix backend run db:migrate:baseline:check` | ✅ PASS | `71 enums · 664 tables · 6,241 cols · 335 uniq · 1,278 idx · 276 FK` |
| Backend lint | `npm --prefix backend run lint` | ✅ (see TEST_REPORT.md) | ESLint flat config |
| Backend typecheck | `npm --prefix backend run typecheck` | ✅ | `tsc --noEmit` |
| Backend tests | `npm --prefix backend test` | ✅ **159 files passing, 31 DB-gated skipped / 1,966 tests, 0 failing (2026-08-14 re-run)** | 19 `tenantIsolation*`/`tenantRls*` files / 196+ tests included |
| Backend build | `npm --prefix backend run build` | ✅ | `tsc` |
| Frontend lint | `npm --prefix frontend run lint` | ✅ | `next lint` |
| Frontend typecheck | `npm --prefix frontend run typecheck` | ✅ | `tsc --noEmit` |
| Frontend build | `npm --prefix frontend run build` | ✅ | `next build` (**165 static pages**, 87.3 kB shared First Load JS vs 250 kB budget, 2026-08-14) |
| Backend audit | `npm --prefix backend audit --omit=dev` | ✅ 0 vulns |  |
| Frontend audit | `npm --prefix frontend audit --omit=dev` | ✅ 0 vulns |  |

These checks prove source, types, and static artifacts are healthy. They do **not** prove tenancy, durability, or external integration correctness.

## 2. Tenant Isolation — POLICY LAYER COMPLETE (97.1%), FORCE + STAGING EVIDENCE PENDING

| Scope | Tables | RLS | Middleware | App enforcement |
|---|---|---|---|---|
| Tenants registry | `tenants` | — (registry, not row-isolated) | header + subdomain | ✅ |
| Revenue Guardian + Payment + Settlement (tenant engine) | 29 tables (see RLS_DEPLOYMENT.md) | ✅ 29× `tenant_isolation` | ✅ ALS + GUCs | ✅ `withTenantContext` + `withTenantId` |
| Core commerce (`User`, `VendorProfile`, `Product`, `Order`, `OrderItem`, `Wallet`, `WalletLedger`, `EscrowLedger`, `DigitalAsset`, `ProductMedia`) | **10 / 10 P0 critical** | ✅ ENABLE RLS (FORCE deferred) | ✅ `withTenantId` on primary creates | ⚠️ full `withTenantContext` adoption pending |
| Communication (`Conversation`, `ConversationParticipant`, `ChatMessage`, `ChatAttachment`, `Notification`, `NotificationInbox`) | **6 / 6** | ✅ ENABLE RLS (FORCE deferred) | ✅ `withTenantId` on chat + notification-worker attribution | ⚠️ full `withTenantContext` adoption pending |
| P1–P3 domains (analytics/BI, affiliate/commission, subscription/gift-card/payments, customer-care/AI, data-platform/mesh/content, workflow/search/governance, media/files, events/community/learning, escrow lifecycle, loyalty/referrals/credits, storefront/customization) | 591 | ✅ ENABLE RLS via modules 000003–000008 + batches 09–34 | ✅ `withTenantId` on primary creates | ⚠️ full `withTenantContext` adoption pending |
| Webhooks / integrations + final unbound (bank_transfer_instructions, external_chargebacks, kill_switches, merchant_settlements, reconciliation_records, routing_decisions, settlement_holds, settlement_schedule_configs, webhook_inbound_events) | 9 | ✅ ENABLE RLS (`20260811050000_tenant_rls_batch_remaining`, repaired 2026-08-11) | ✅ `withTenantId` stamped | ⚠️ full `withTenantContext` adoption pending |
| Platform-global reference tables (no `tenant_id` by design) | 19 | — (intentional; registry/geo/currency/feature-flag scope) | super-admin only | — |

**Overall**: **645 / 664 tables (97.1%) under RLS — every table carrying `tenant_id` is covered** (19 remaining tables are platform-global by design). All P3 modules are code-complete: schema binding, additive idempotent RLS migrations (DROP-before-CREATE), service `withTenantId` stamping, backfill-audit + rollback + verify scripts, and contract tests (196 tests / 19 files incl. a completeness invariant guarding against phantom policy targets). RLS remains ENABLE-not-FORCE because services use the raw base Prisma client; **FORCE + per-service `withTenantContext` adoption is the documented next hardening step**, followed by staging PostgreSQL two-tenant negative tests, before any tenant holds real revenue data.

## 3. Staging PostgreSQL Evidence — IN-SANDBOX PRODUCED (real PG 17.10); REAL-STAGING RE-RUN STILL REQUIRED

The sandbox has no Docker daemon and apt/mirror egress is blocked, so a **real
PostgreSQL 17.10 server was stood up from embedded-postgres npm binaries** and the
full evidence suite was executed against it on 2026-08-12 (transcripts:
`docs/ops/embedded-pg-evidence-2026-08-12.md`; reproducible scripts:
`backend/scripts/pg-evidence/*`). This is the real engine — migrations, RLS policies,
and two-tenant negative tests are genuine — and it closed the pre-existing migration
drift (see the evidence doc §2). The provisioned staging instance must still re-run the
same checks before the first tenant onboard:

- [x] **Migrations apply cleanly on an EMPTY database** — 52/52 applied on a fresh DB
      via `scripts/pg-evidence/apply-migrations.mjs` (faithful `prisma migrate deploy`
      equivalent: `_prisma_migrations` bookkeeping, per-migration transactions, sha256
      checksums). Evidence: evidence doc §2.
- [~] `npx --prefix backend prisma migrate deploy` on the provisioned staging instance — **in-sandbox equivalent re-run 2026-08-13: 62/62 migrations on real PG 17.10** (incl. RFQ module; drift fixed); provisioned instance still pending
      (real Prisma CLI; the sandbox cannot download the Prisma schema-engine binary —
      egress to binaries.prisma.sh is blocked — so the sandbox used the equivalent
      runner above).
- [x] `backend/scripts/tenant-rls-verify.sql` — RLS flags and **647 policies** reported
      present (13 result sets, 791 rows; 29 foundation tables FORCE). Evidence: §3.
- [x] **Two-tenant negative tests** — 20/20 PASS on real PG (read isolation across 3
      domains, cross-tenant INSERT/UPDATE/DELETE denied, NULL-tenant writes denied,
      no-GUC zero rows, super-admin bypass, FORCE owner-bypass closed, foundation FORCE
      flow, EXPLAIN index scan, backfill dry-run, homepages platform-classification
      checks). Evidence: §4.
- [~] Legacy backfill dry-run **on a copy of production data** — fresh-DB dry-run re-run 2026-08-13 across 647 tables: only the 5 homepages platform seeds are NULL-tenant (see embedded-pg-evidence-2026-08-13.md); production-copy run pending (fresh-DB previous dry-run:
      NULL-tenant rows only in `homepages` — **classification RESOLVED 2026-08-12**
      (module 10): platform-global, storefront read/write paths platform-scoped;
      evidence doc §4 finding 2).
- [x] `EXPLAIN` plan verifies tenant indexes are used under RLS (Index Scan on
      `products_tenant_id_idx`). Evidence: §4.
- [ ] Attach psql transcripts + screenshots from the provisioned instance.

**Certification remains blocked** until the provisioned-staging re-run is attached —
the in-sandbox evidence de-risks the cutover but is not the sign-off.

### 3.1 The 31 DB-gated suites — engine blocker RESOLVED 2026-08-14 (Prisma 6); tenant-context gap remains

> **RESOLVED 2026-08-14 (`05e62de`).** Upgraded to **Prisma 6.19.3** with
> `engineType = "client"` + the `@prisma/adapter-pg` driver adapter. The client
> now uses the embedded WASM query compiler, so no native `libquery_engine`
> binary is downloaded and `binaries.prisma.sh` is off the path entirely. Full
> CRUD was proven against real PostgreSQL 17.10. **All 31 suites now execute**
> and the passing count rose **1,966 → 2,056** (90 previously-unrunnable tests
> green). ~270 `new PrismaClient()` call sites were routed through a single new
> wiring point, `src/config/prismaAdapter.ts`.
>
> **What remains is a different problem.** ~346 assertions still fail with
> `new row violates row-level security policy`. Those suites predate the
> tenant-isolation work and write rows without tenant context, so PostgreSQL
> correctly rejects them. The fix is to give each suite a tenant context
> (`app.tenant_id` / `app.platform_role` per transaction) — **not** to weaken
> RLS, which would defeat the isolation the tests exist to protect. Tracked as
> its own item.

The history below is retained because it documents how the blocker was
diagnosed, and because one earlier conclusion in it was wrong.

**Re-verified against a live database 2026-08-14.** The earlier reason on
record ("the sandbox has no PostgreSQL/Docker") was **stale and misleading**.
Real PostgreSQL 17.10 runs here from the embedded-postgres binaries already in
devDependencies; 66 migrations, the FORCE-RLS cutover, the negative tests, 43
read probes and a **667-table full-catalog DR drill** have all been executed
against it.

The actual blocker is narrower and lives entirely in **Prisma 5.20**. Both
failure modes were reproduced end-to-end against `wmpc_clean`:

| Client generated with | Result |
|---|---|
| `noEngine: true` (current default) | `Error validating datasource 'db': the URL must start with the protocol 'prisma://'` |
| `noEngine: false` | `libquery_engine-debian-openssl-3.0.x.so.node` not found — fetchable only from `binaries.prisma.sh`, which is blocked |

The `driverAdapters` preview feature does **not** remove the native-engine
requirement on 5.x. That has now been proven end-to-end twice.

**The fix — Prisma 6 — is technically viable offline.** Verified by installing
`prisma@6`/`@prisma/client@6` (6.19.3) in a scratch directory:

| | Prisma 5.20 | Prisma 6.19.3 |
|---|---|---|
| `runtime/query_compiler_bg.postgresql.wasm-base64.js` | **absent** (0 query-compiler files) | **present, ~2.6 MB embedded base64 WASM** |

Prisma 6 ships the PostgreSQL query compiler *inside the npm package*, which
takes the binary download off the runtime path entirely.

**Correction to an earlier claim in this section.** It previously said
`getGenerators` "no longer exists in `@prisma/internals`" on Prisma 6. **That
was wrong.** It does exist. The scratch test that produced that conclusion
imported the package via ESM, where `@prisma/internals` exposes only
`default`; requiring it via CJS gives the full 122-export surface. The
migration was therefore materially smaller than predicted — the real API
changes were `generatorPaths` → a `registry` map (needing `isNode: true`), an
output path that now defaults to `prisma/.prisma/client`, and
`engineType = "client"` to select the WASM compiler.

Until then these 31 suites stay **skipped, never faked** (`tests/dbGate.ts`).

---

## 4. Operational & Compliance Blockers

- [ ] **Legacy backfill classification — execution on the production copy pending (tooling COMPLETE 2026-08-12; classifier CORRECTED + end-to-end proven 2026-08-14)**
  - **Classifier defect fixed 2026-08-14.** `classify()` decided buckets purely from static lists, so any table not named in a module audit file fell to `MANUAL_QUEUE` **even when a documented FK path to a tenant-bound parent existed**. `inheritanceProbes()` was implemented but never consulted by the classifier. Since `MANUAL_QUEUE` is the bucket that blocks release on owner sign-off, over-reporting it is not a harmless default — it manufactures decisions the tooling can make mechanically. `classify()` is now FK-aware and reports a new `INHERITABLE(fk)` bucket with the join paths printed.
  - **Proven end-to-end on real PG 17.10.** Seeded legacy-shaped rows (`wishlist_items` with `tenant_id IS NULL` across two tenants). Before: `MANUAL_QUEUE 2`. After: `INHERITABLE(fk) 2`, listing all three paths (`list_id → wishlists`, `product_id → products`, `user_id → users`). Executing the documented inheritance UPDATE resolved every row to its correct tenant (1→1, 2→2) with **0 rows disagreeing with the parent**. Fixture removed; census returns to `PLATFORM_GLOBAL(seed) 6` only.
  - Audit coverage re-verified: 105 named + 540 generated = **645 tables, 0 dupes, 0 missing, 0 extra**. The generated audit file was refreshed and picked up a genuine new path — the seasonal-wishlists `list_id → wishlists` FK.
  - Original note: (tooling COMPLETE 2026-08-12, module 11) — 645 covered tables' existing rows have `tenant_id IS NULL`; need per-table owner decision (default tenant, manual queue, orphan tenant). Tooling shipped: `scripts/pg-evidence/backfill-classify.mjs` (SELECT-only classifier + bucket report + `--emit-sql`/`--check-files`) and the missing batch/foundation audit SQL (`scripts/tenant-rls-batch-backfill-audit.sql`, 540 tables; coverage invariant pinned by tests). Run on the staging copy, review the bucket report, then execute the per-bucket UPDATEs after owner sign-off.
- [ ] **Hosted CI** — **re-verified blocked 2026-08-14** (session 33): committing `.github/workflows/ci.yml` and pushing was rejected with *"refusing to allow a GitHub App to create or update workflow ... without `workflows` permission"*. The rejection blocks the **entire push**, not just the workflow file, so the probe commit was reverted. The workflow was meanwhile **extended** with a third job, `rls-evidence`, which stands up real PostgreSQL 17.10 from the embedded-postgres binaries (no Docker, no egress), applies all 66 migrations to an empty DB, runs the phase 5b+6 FORCE cutover, asserts ENABLE-count == FORCE-count, then runs the two-tenant negative tests, RFQ negative tests, all 43 read-posture probes, the backfill census and the DR restore drill. Every one of those commands was executed locally against a real engine before being added. YAML validated (3 jobs). Original note: workflow authored + gates locally verified at `docs/ops/ci-workflow.yml` (2026-08-12; backend gates: baseline:check → typecheck → lint → tests, Node 22, WASM client generation). Activation blocked: pushing to `.github/workflows/` is rejected until the Arena GitHub App gains `workflows: write` — **re-verified 2026-08-12** (push of `ci.yml` from `arena/019ff52c-shop` rejected with the same permission error; commit staged locally). After activation: attach Actions run URL.
- [ ] **Object storage / malware scanner / payment provider** — S3/R2, scanner credentials, Flutterwave/Paystack/Stripe live keys are not configured in staging; scans and payouts are stubbed/sandbox.
- [~] **Backup restore & DR** — real restore drill executed 2026-08-13 on embedded PG 17.10: `scripts/pg-evidence/dr-restore-drill.mjs` (backup → fresh-DB restore via the staging migration runner → COPY load → row-count + sha256 content verification) passed **15/15 tables**; transcript `docs/ops/dr-drill-transcript-2026-08-13.md` + BackupRecord/DrDrill rows recorded. Full-catalog pg_dump-based drill remains for staging.
- [~] **Deployed observability** — deployment package completed 2026-08-19: private Prometheus/Alertmanager/Grafana profile, PostgreSQL/Redis/Node exporters, 16 dashboard panels, 10 alert rules, scrape-token protection, runbook, validator and isolated incident drill evidence. Hosted runner deployment, firing/resolved screenshots and SRE sign-off remain externally pending.
- [~] **FORCE RLS + `withTenantContext` adoption** — **phases 5b + 6 EXECUTED 2026-08-14 on real PostgreSQL 17.10**: all **648/648** RLS tables are now FORCE (was 29 foundation-only), verified by 20/20 two-tenant negative tests, 43/43 read-posture probes, 9/9 RFQ negative tests, 15/15 DR restore drill, and a rollback→re-apply rehearsal (648→29→648). Executing the cutover exposed five real defects that would otherwise have fired during a staging cutover: `gateway-read-probe` and `tax-aml-read-probe` were silently downgrading FORCE on the foundation tables `provider_accounts` / `financial_domain_events`; `two-tenant-negative-tests` was downgrading `products` post-cutover; `inventory-read-probe` had an assertion that could never pass; `analytics-read-probe` broke on any re-run (FK to shipments); and `wallet-read-probe.mjs` was syntactically invalid so had never executed. All fixed and re-verified. Evidence: `docs/ops/force-rls-cutover-evidence-2026-08-14.md`. **UPDATE (2026-08-15, session 35)**: the **entire backend test suite** — not just the probes — now runs green under FORCE: `WMPC_RUN_DB_TESTS=1 npm test` on embedded PostgreSQL 17.10 with `force-rls-cutover.sql` applied (654/654 FORCE) → **195 files · 2,537 tests · 0 failures**. To get there: the 31 DB-gated legacy suites (369 RLS failures from missing tenant context) were retrofitted with the tenant-aware harness in `tests/dbGate.ts` (itDb/beforeAllDb/afterAllDb/tenantPrisma/fixtures/uniq), a cross-request transaction-bleed bug in `withTenantContext` (module-level `activeTx`) was fixed to ALS-only scoping, and 19 services adopted the `<svc>PlatformContext()` read posture for list/get/search/stats paths that still read with the raw base client (zero rows under FORCE). Full account: `SESSION_35_AUDIT.md`. Provisioned-staging re-run with the real Prisma CLI still required for sign-off. SEE GAP_ANALYSIS.md §6. **Phases 1–4 + 5a adopted 2026-08-12** — ALL writers, service AND non-service layers, run inside `withTenantContext` GUC-scoped transactions (870 service wrappers / 212 files + 27 non-service wrappers / 9 files across jobs, queue, middleware, controllers; base `prisma.$transaction(` census = 0; pinned by `tests/tenantIsolationTenantContextAdoption.test.ts` (66 tests after module 12)). **Module 12 (2026-08-12) satisfied the phase-6 auth-read guardrail**: identity-resolution reads (login/register/2FA/refresh/reset + auth/rbac/windels.auth middleware) run under the explicit `authIdentityContext()` (SUPER_ADMIN GUC) and session writes under `authUserWriteContext(<user.tenant_id>)` — `users`/`refresh_tokens`/`password_reset_tokens`/`vendor_profiles` are now FORCE-flippable (live bugs fixed: header-less login for tenant users, cross-tenant duplicate emails). **Module 13 (2026-08-12) cleared the catalog read posture**: the marketplace is a cross-tenant mall — all 7 public catalog read functions run under `catalogPlatformContext()` (SUPER_ADMIN GUC) and `recordProductView` attributes views to the product's own tenant (`catalogWriteContext`) — `products`/`product_views`/`flash_sales`/`order_items` catalog paths are FORCE-flippable (probe 10/10 incl. FORCE simulation). Remaining sequenced in `docs/ops/force-rls-cutover-plan.md`: phase 5b `wmpc_runtime` runtime-role switch + phase 6 per-domain FORCE flips (both need staging PostgreSQL evidence; 29 foundation tables already carry FORCE, 616 batch tables ENABLE-only). All 31 ad-hoc `prisma.auditLog.create` call sites are tenant-attributed (completed 2026-08-12). Product sign-off required on FORCE cutover order.

## 5. Deployment Pre-flight (when all above checked)

```bash
git status --short --branch            # clean
git log --oneline --decorate -5        # tip is 20260811000000_tenant_rls_foundation
npm --prefix backend run db:migrate:baseline:check
npm --prefix backend test && npm run build
npm --prefix frontend run build
npx --prefix backend prisma migrate deploy   # on staging, then prod
psql "$DATABASE_URL" -f backend/scripts/tenant-rls-verify.sql
# Attach: CI run URL, psql output, two-tenant test transcript, backup restore log
```

## 5a. Accessibility — WCAG 2.2 AA

**Target standard:** WCAG 2.2 Level AA on every customer-facing surface.
**Status:** controls implemented and self-verified · **independent audit ⬜ PENDING**

**Implemented controls** (verified present in the working tree):

| Control | Where |
|---|---|
| Accessibility & Inclusive Design Framework (Step 263) | `frontend/src/app/accessibility` + `components/accessibilityFramework/` |
| Audit persistence | `AccessibilityAudit` model (Session 16) |
| Keyboard operability + visible focus indicators | build requirement, `ENGINEERING_STANDARDS.md` §7 |
| ARIA labelling on interactive surfaces | build requirement |
| `prefers-reduced-motion` honoured by all decorative motion | e.g. `christmas-home/ChristmasAtmosphere.tsx` |
| High-contrast themes · adjustable font sizes · colour-blind-safe palettes | accessibility framework |
| Captions / transcripts for media | accessibility framework |
| Accessible search, image-upload and voice-input affordances | homepage components |

**Verification performed (self-assessed, automated + structural):**
- 9-viewport sweep 1920→320 px: **0 px horizontal overflow**, no clipped
  controls, no overlapping text, no broken cards.
- 486 focusable elements enumerated and keyboard-reachable on the most complex
  page; 28/28 scripted interaction checks passed.
- Reduced-motion code path exercised.

**⬜ PENDING — required before claiming compliance externally:**
1. Independent third-party WCAG 2.2 AA audit (not commissioned).
2. Assistive-technology testing matrix — JAWS, NVDA, VoiceOver (not executed).
3. Remediation log + VPAT / accessibility conformance report.

> This platform has **not** been certified WCAG 2.2 AA by an external auditor.
> The controls above are real and self-verified; that is not the same as
> certification, and this document does not claim otherwise.

## 5b. Disaster Recovery & Business Continuity

**Status:** controls + **full-catalog drill EXECUTED 2026-08-14 — 667/667 tables verified** · cross-host / PITR staging drill ⬜ PENDING

> **Blocker corrected.** The full-catalog drill was recorded as blocked on `pg_dump` availability. `pg_dump`/`pg_restore` are indeed absent here (the embedded-postgres package ships only `initdb`, `pg_ctl`, `postgres` — verified), **but the drill never needed them**: it uses server-side `COPY … TO`, executed by the database process itself, which requires no client tooling. `dr-restore-drill.mjs --all-tables` now discovers every base table from the catalog, orders them by FK dependency (Kahn; self-refs ignored, cycles appended not dropped), and verifies both row counts **and** sha256 content checksums. Proven with real seeded rows, not an empty catalog. A latent bug was fixed in the same pass: the admin connection hardcoded `/wmpc`, so any other source database was silently backed up from the wrong place. Evidence: `docs/ops/dr-full-catalog-drill-2026-08-14.md`. Still open: cross-host restore, PITR/WAL replay, retention and off-site durability — those need real infrastructure.

**Objectives**

| Objective | Target |
|---|---|
| RPO (max data loss) | ≤ 5 minutes via PITR / WAL archiving |
| RTO (max downtime) | ≤ 60 minutes for full restore |
| Backup frequency | continuous WAL + daily full snapshot |
| Retention | 30 days PITR window; 12 monthly archives |
| Drill cadence | quarterly, transcript committed to `docs/ops/` |

**Control models in schema:** `BusinessContinuityPlan` (Step 170),
`BackupRecord`, `DrDrill` — drills are recorded as rows, not prose.

**Executed drill — 2026-08-13 (embedded PostgreSQL 17.10)**
- Runner: `backend/scripts/pg-evidence/dr-restore-drill.mjs`
- Flow: backup → restore into a fresh database via the staging migration runner
  → `COPY` load → verification.
- Result: **15/15 tables passed**, verified by row count **and sha256 content
  hash** (a row-count-only check can pass on corrupt data).
- Transcript: `docs/ops/dr-drill-transcript-2026-08-13.md`; `BackupRecord` and
  `DrDrill` rows written.

**⬜ PENDING:**
1. Full-catalog `pg_dump`-based drill on real staging (all 667 tables) — the
   executed drill covered a 15-table representative set.
2. PITR replay to an arbitrary timestamp on managed infrastructure.
3. Region-failover rehearsal and a timed RTO measurement under load.
4. On-call escalation dry-run against the runbook.

## 5c. Compliance Evidence — NDPR / GDPR / PCI-DSS

**NDPR (Nigeria Data Protection Regulation)** — primary regime; the marketplace
operates from Abuja, NG.
- Lawful-basis and consent capture; data-subject access/erasure paths
  (auto-delete + legal/GDPR module, Session 7).
- Audit logging tenant-attributed across all 31 ad-hoc `auditLog.create` sites.
- ⬜ PENDING: registered DPO details and annual NDPR audit filing.

**GDPR** — applied for EU data subjects.
- Right to access / erasure / portability implemented (Session 7 legal module).
- Data minimisation: reverse geocoding resolves to city granularity and stores
  no coordinates.
- ⬜ PENDING: signed DPAs with sub-processors (blocked on provider selection);
  records of processing activities (ROPA) sign-off.

**PCI-DSS** — scope-reduction strategy.
- **No card data is stored, processed or transmitted by WMPC.** Card capture is
  delegated to the payment providers (Flutterwave / Paystack / Stripe), keeping
  the platform in **SAQ-A** scope.
- Tokenised references only; secret scanning enforced in the gate.
- ⬜ PENDING: signed SAQ-A once live provider credentials are provisioned; ASV
  scan of the production domain.

**Cross-cutting technical controls:** tenant isolation via RLS (§2), encrypted
transport, rate limiting + helmet, RBAC with no self-service privilege
escalation, immutable financial ledgers.

## 5d. FINAL AUDIT — Release Checklist

Live tally from `node scripts/release-gate.mjs` (2026-08-13). This checklist is
the executive review artefact for criterion #12.

| # | Criterion | Result |
|---|---|---|
| 1 | Schema / migration integrity | ✅ PASS |
| 2 | Baseline migration matches schema | ✅ PASS — 73 enums · 667 tables · 6,280 cols · 1,287 idx · 281 FK |
| 3 | Security gates | ✅ PASS — lint 0 errors · helmet + rate limit · secret scan clean |
| 4 | AI safety validation + backend suite | ✅ PASS — 1,816 tests, 0 failures |
| 5 | Performance objectives | ✅ PASS — First Load JS 87.3 kB / 250 kB · 162 static pages |
| 6 | WCAG 2.2 AA | ⚠️ controls present · **external audit PENDING** (§5a) |
| 7 | DR validation | ⚠️ drill executed 15/15 · **full staging drill PENDING** (§5b) |
| 8 | Observability coverage | ✅ PASS — `/health` + admin health surfaces |
| 9 | Docs updated | ✅ PASS |
| 10 | Compliance evidence | ⚠️ documented · **sign-offs PENDING** (§5c) |
| 11 | Runbooks | ✅ PASS |
| 12 | Executive review | ⬜ **PENDING** — see below |

**Executive review — outstanding conditions.** Production certification is
withheld until:

1. §4 operational blockers cleared (staging PG evidence, backfill execution,
   hosted CI, provider credentials, deployed observability).
2. FORCE-RLS cutover order approved by the product owner, then phases 5b + 6
   executed with staging transcripts.
3. The 31 environment-gated suites (522 tests) run green against real
   PostgreSQL.
4. External WCAG audit, full DR drill, and compliance sign-offs (§5a–§5c).
5. Provider credentials provisioned. (The 4 × HTTP 501 paths in
   `nigerianService.service.ts` are **resolved as of 2026-08-15, session 45** —
   every provider that declares OTP/VIRTUAL_NUMBER/ESIM now has a handled
   branch, including the SANDBOX eSIM journey, whose credentials leg was dead
   code. The 501 is retained deliberately as the fail-closed guard for a
   provider with no adapter, which is correct behaviour, not a gap.)

**Verdict: 🔴 NOT PRODUCTION CERTIFIED.** Feature engineering is complete across
all defined spec parts; every remaining item is operational evidence or a human
sign-off. No party may self-certify (§6).

## 6. Sign-off Matrix

| Role | Checks before sign |
|---|---|
| Engineering lead | §1 + §2 (P0 module landed) + staging PG evidence + backfill audit |
| SRE | §3 (migrate + RLS + negative tests), backup drill, observability |
| Product / Security | §4 legacy classification, permissions review, pentest |
| Release manager | Hosted CI green on `arena/019fecdd-shop` → `main` PR |

No single party may self-certify production. The PR must link to this document and to `TEST_REPORT.md`.

## 7. History

- 2026-08-16 (session 52 — tenant-stamp backlog driven to ZERO; **full FORCE-RLS cutover exercised**): closed the 290-write backlog session 51 pinned. Wrote a **brace-matching transformer** rather than a regex (a regex sweep corrupted three service files in session 50): it respects strings, template literals, `${}` interpolation and comments, and skips any payload already carrying `tenant_id`. Applied **334 stamps across 115 files**, then auto-added the `withTenantId` import to the 9 files that lacked it. The change is safe by construction — `withTenantId()` is a documented pass-through when no tenant is in context, so it is inert for platform-level writes and correct for tenant-scoped ones. **Four pre-existing tests asserted certain models must STAY unstamped** (`semanticSearchIndex`, `savedSearch`, `metadataSchema`, `evidenceItem`) as historical module-scope boundaries; checked the schema and migrations before overriding them — all four are now tenant-bound **and carry `tenant_isolation` policies**, so the assertions were stale and leaving those creates unstamped would write NULL-tenant rows. Assertions inverted with the reasoning recorded inline. **Verification is the headline: applied the real `force-rls-cutover.sql` FORCE statements to bring all 685 tables to FORCE RLS — the actual go-live posture — and ran the DB-gated suite against it: 2,722 passing, 2 failing.** Those same 2 fail on the identical database with the stamps stashed (2,721 passing / 2 failing), so they are pre-existing fixture contamination, not regressions. `tenantStampCoverage.test.ts` budget lowered 290 → **0** and upgraded from a ratchet to an absolute gate: any new unstamped write to a tenant-bound table now fails CI. Offline suite **184 files · 2,172 tests · 0 failures**; typecheck, lint and all six drift guards green. **This removes the code-side blocker for the FORCE-RLS cutover**; the remaining cutover work is operational (runtime-role grant needs superuser, provisioned-staging sign-off).
- 2026-08-16 (session 51 — tenant-stamp census across every service): generalised last session's `auth.service` finding into a schema-wide sweep. Parsed all 685 tenant-bound models against every `.create({ data: ... })` in `src/` and found **340 writes that neither call `withTenantId()` nor pass an explicit `tenant_id`** (48 of the 340 do pass one, leaving **292 genuinely unstamped**). Cross-referencing against `pg_class.relforcerowsecurity` on a freshly migrated database sharpened that into two very different problems. **(1) LIVE — 2 writes hit tables that are FORCE RLS today** (`vendorSettlement.service.ts` → `settlement_audit_entries`), so they fail right now; proven on real PostgreSQL 17.10 (`UNSTAMPED insert REJECTED -> new row violates row-level security policy`, `STAMPED insert: ACCEPTED`). Fixed with record-derived `t.tenant_id`, matching the 10 sibling writes in the same file that already did this, and re-verified against the live FORCE table. A third write on the same path (`FAILED` audit at line 591) was stamped in the same pass. **(2) LATENT — 290 writes target tables that are ENABLE-only.** Under ENABLE the owner role bypasses the policy, so these do not fail: they silently insert **NULL-tenant rows**, which is arguably worse than an error because the data lands unattributed and the backfill classifier has to guess later. Completing the FORCE-RLS cutover — the documented go-live step — converts all 290 into hard production failures, so this is a **release blocker for that cutover, not a style issue**. `tests/tenantStampCoverage.test.ts` (4 tests) encodes both: a hard gate at zero for FORCE tables (verified to fail against the pre-fix tree, naming both offending lines) and a ratchet budget of 290 for the rest that can only decrease. Suite **184 files · 2,171 tests · 0 failures**; typecheck, lint and all six drift guards green.
- 2026-08-16 (session 50 — booted the server and drove it over HTTP; RLS write/read posture): started the real API against embedded PostgreSQL 17.10 with the seeded database and exercised vendor workflows with curl. Four more defects, each invisible to static review and to the offline suite. (1) **The seed created no `Tenant` at all** and left every `users.tenant_id` NULL. With 685 `tenant_isolation` policies whose WITH CHECK is `tenant_id::text = NULLIF(current_setting('app.tenant_id',true),'')`, a NULL tenant makes the check evaluate to **NULL — not TRUE** — so authenticated writes were rejected schema-wide (the test harness already assumed tenant 1 existed; the seed never produced it). Seed now upserts a default tenant and attaches all seeded users. (2) **Four `create` calls in `auth.service` set `authUserWriteContext` but never called `withTenantId()`** — the GUC was scoped while the row column stayed NULL, so on a correctly-seeded DB **login itself failed**: `new row violates row-level security policy for table "refresh_tokens"`, then `"login_activity"`. `refresh_tokens`/`password_reset_tokens`/`login_activity` all stamped. (3) **12 identity lookups across 8 services** (`prisma.user.findFirst({ where: { role: { name: 'VENDOR' } } })`) ran under a tenant context, so RLS hid the caller's own row and a valid vendor was rejected: `POST /products` → `403 NOT_VENDOR`, `POST /events` → `403 NOT_VENDOR`. Moved to `authIdentityContext()`. **Correction mid-fix**: the first attempt used `withTenantContext`, which short-circuits to an enclosing transaction and silently discards the context it is handed — verified inert, then switched to `withFreshTenantContext`. (4) **Product categories are platform-global (`tenant_id` NULL)** but were read under the caller's tenant GUC, so every category was hidden and valid ones rejected with `400 Category does not exist` — no vendor in any tenant could create a categorised product. Verified after the fixes over real HTTP: login, `POST /products`, `POST /events`, publish and vendor listings all succeed. `tests/identityReadPosture.test.ts` (8 tests) pins all four; **6 of the 8 fail against the pre-fix tree**. Suite **183 files · 2,167 tests · 0 failures**; DB-gated run 2,717 passing with 2 pre-existing failures (identical before and after the change — fixture contamination, not regressions). Typecheck, lint and all six drift guards green.
- 2026-08-16 (session 49 — RBAC grants + seed bootstrap, verified on real PG 17.10): stood up embedded PostgreSQL, applied all 77 migrations and ran the real seed rather than reading code. Found **four defects, three of which broke `npm run db:seed` — step 2 of the README Quick Start — on any fresh database**: (1) `prisma/seed.ts` was the only `new PrismaClient()` in the repo skipping `prismaClientOptions()`, and Prisma 6 `engineType="client"` cannot open a socket without a driver adapter, so the seed died instantly; (2) `await import('bcryptjs')` + `bcrypt.hash(...)` — bcryptjs is CommonJS so the callables sit on `.default`, giving "bcrypt.hash is not a function"; (3) `phoneCode:` against schema field `phone_code`, hidden from the typechecker by a `data: c as never` cast (cast removed, so the compiler now guards it). With the seed finally running, (4) surfaced: **11 permissions required by routes were granted to no role at all**. Because `requirePermission` matches an exact `(resource, action)` row and only SUPER_ADMIN bypasses, these were hard 403s for every real user — probed live: a VENDOR could not create/update/publish an event, sell tickets, check attendees in, list their own events, reply to a review on their own product, or open an affiliate program, and **no role** could open the platform-feature console that `FEATURE_CONTROL_SYSTEM.md` documents for ADMIN. Granted the vendor-scoped set to VENDOR and the console set to ADMIN; `platform_features:override` deliberately left SUPER_ADMIN-only (with `productionOverrideRequired` it is what keeps production feature mutations SUPER_ADMIN-gated) and that reservation is now asserted with a documented reason. Re-probed after the fix: 0 ungranted except the reservation. `tests/rbacPermissionCoverage.test.ts` (8 tests) parses routes vs seed so a new `requirePermission` without a grant fails CI, and pins the three seed-bootstrap fixes; **6 of the 8 fail against the pre-fix tree**. Suite **182 files · 2,159 tests · 0 failures**; typecheck, lint and all six drift guards green.
- 2026-08-16 (session 48 — mobile contract + socket audit): ran the same contract diff against the **mobile** app and the **socket** layer. Sockets are clean in both directions (11 server-emitted events all have listeners; every client emit is handled — an earlier "7 orphan listeners" reading was my own grep missing the `emitToUser` helper, corrected before acting). Mobile was not: **5 of 20 call paths did not exist**. Worst was `GET /auth/me` in `bootstrapAuth` — unlike the other broken calls it had **no fallback**, so bootstrap threw on every launch, hit its catch and **cleared the stored tokens, logging the user out each time the app opened** despite a valid session; real path is `GET /users/profile`. `/platform-features` + `/platform-features/public` (both absent) meant the feature slice silently fell back to `DEFAULT_FEATURES` for ever and no server flag ever reached the app — repointed at the public `GET /feature-flags`, whose resolved `Record<string, boolean>` the slice already handled. `/analytics/events` (absent; real path `POST /analytics/track`) meant **the mobile app has been reporting zero analytics**; also fixed attribution, which always sent the literal `entityType: 'mobile_app'` and so resolved to a null vendor — real entity ids are now lifted out of metadata. `/customer-care/message` does not exist and no endpoint generates a conversational reply (`appendCareMessage` only persists), so the dead call was removed and the search-assisted path made the declared behaviour; the screen also **claimed it had escalated to a human specialist while making no escalation call at all**, which is now stated truthfully. Contract test generalised over frontend **and** mobile (8 tests); verified to fail against the pre-fix mobile tree. Mobile typecheck/lint/tests green (12 passing); backend **2,151 passing / 0 failures**; all eight drift guards green.
- 2026-08-16 (session 47b — frontend/backend contract): extended the reachability audit across the API boundary by diffing every `api.<verb>('/path')` literal in the frontend against the generated OpenAPI document. **3 of 204 frontend call paths targeted endpoints that do not exist**, and all three were wrapped in `.catch(...)` so each produced a silent 404 with a plausible fallback: (1) the voice page called `GET /auth/me` (no such route — the own-profile read is `GET /users/profile`), leaving `myUserId` permanently null, which disabled the "you cannot call yourself" guard and inverted the direction arrow on every call-log row; (2)/(3) the Telegram mini-app posted to `/cart/items` then `/cart`, neither of which exists — **there is no customer-facing cart REST API at all**, only the service-credentialed WINDELS M2M gateway a browser cannot call — then displayed "Sign in / link account to sync cart", blaming authentication for a bug unrelated to it while the item was never added anywhere. Fixed the profile call and rewired the mini-app to dispatch to the same Redux/localStorage cart slice the web storefront uses (which genuinely does share the cart on-device, unlike the comment that claimed a shared server cart). `tests/frontendApiContract.test.ts` (4 tests) now walks every frontend call literal and fails CI on any path absent from OpenAPI. Frontend typecheck, lint and build green (87.5 kB shared, budget 250 kB); backend suite **2,147 passing / 0 failures** across three consecutive runs.
- 2026-08-16 (session 47 — route reachability): applied the "does anything actually reach this?" audit to the HTTP layer. Router wiring itself was clean (198/198 route modules imported AND `router.use()`d — verified by parsing `routes/index.ts`, not by grep). One layer down, **two exported controller handlers were referenced by no route file at all**: `notification.markAllRead` (its `markAllNotificationsRead` service worked, and the single-notification `PUT /:id/read` sibling was routed — only the bulk action was unreachable) and `productTypeEngine.getTypedProduct` (the typed read including all nine product-type extensions; the plain catalog read returns none of them, so there was no other way to get them over HTTP). Both wired: `POST /notifications/read-all` (mirroring the existing `POST /archive-all` bulk convention) and `GET /product-types/products/:productId`. Regenerated the derived artifacts the change invalidated — OpenAPI **1,557 → 1,559 operations**, GraphQL 680 → 681 Query fields, all five SDKs, docs portal. `tests/routeReachability.test.ts` (5 tests) adds a **general sweep**: every exported controller handler must be referenced by some route file, so this defect class fails CI instead of needing to be read. **4 of the 5 fail against the pre-fix code** (verified by reverting); the 5th asserts the sweep itself sees >500 handlers so a broken regex cannot make it vacuously pass. Suite **180 files · 2,143 tests · 0 failures**; all eight drift guards green.
- 2026-08-16 (session 46 — background-job wiring): found and fixed a **stray `}` in `src/jobs/sweeps.job.ts`** that closed `startSweepSchedulers()` early, stranding the last five scheduler blocks at module top level. Measured with `setInterval` stubbed: importing the module started **5 timers** — including under `NODE_ENV=test`, defeating the `NODE_ENV !== 'test'` guard in `src/index.ts` — while the intended entry point registered only **6 of 11** sweeps (campaign activation, promotion lifecycle, gift-card expiry reminders, gift-card merchant authorization expiry, gift-card webhook delivery and gift-card expiration were all unreachable through it). After the fix: **0 timers on import, 11 on call**. Closed with `tests/sweepSchedulerWiring.test.ts` (5 tests) that assert timer-registration behaviour rather than grepping for a substring — the pre-existing assertion in `nigerianServiceWebhook.test.ts` only checked that `runServiceReconciliationSweep` appears in the file, which passes while the code is orphaned, and is how this survived. **4 of the 5 new tests fail against the pre-fix code** (verified by reverting). Suite **179 files · 2,136 tests · 0 failures**; typecheck, lint, baseline:check, openapi:check, docs-portal:check green.
- 2026-08-15 (session 45 — unfinished-module pass): closed the last two items with real code left. (1) **SANDBOX eSIM journey**: `sandboxProvider.purchase` returned no `fulfillment`, so a purchasable SANDBOX ESIM order reached SUCCESS with no credentials — `ownedEsimOrder` threw 409 on every read and the `getSandboxEsimUsage` branch was dead code; `listEsimPackages` separately 400'd on SANDBOX, making discovery unreachable. Fixed with deterministic credentials shaped exactly like the Airalo/Twilio payloads (ICCID satisfies the real `/^\d{18,22}$/` validator; reserved `+1 555` numbers; non-resource service types still return none; PROCESSING orders carry none) plus `listSandboxEsimPackages` and a widened controller enum. 12 regression tests, **8 verified to fail against the pre-fix code**. (2) **Part XXII documentation drift**: the spec-coverage audit still carried gift cards at 🟡 with a "missing" list that sessions 35+ had closed — each closure re-verified against the schema and services before flipping the row to 🟢 (wallet passes are out of scope, not outstanding). Suite **178 files · 2,131 tests · 0 failures**; typecheck, lint, baseline:check, openapi:check (1,192 paths) green.
- 2026-08-16 (session 44 — FORCE-RLS evidence + SBOM signing pipeline): full evidence chain on real PostgreSQL 17.10 (embedded): 77/77 migrations on fresh DBs (685 RLS / 685 policies), verify census 831 rows, two-tenant negative tests 20/20, new `parts-xvi-xxi-rls-tests.mjs` 11/11 under FORCE, FORCE cutover applied (685/685), **entire backend suite under FORCE green: 222 files · 2,806 tests · 0 failures** on a clean suite DB. Transcript `docs/ops/embedded-pg-evidence-2026-08-16.md`. Classifier: `flight_airlines`/`flight_routes` added to platform-seed allowlists. **SBOM signing pipeline shipped** (`sbom:sign`/`sbom:verify`, RSA/EC/Ed25519, key-gated CI step, round-trip pinned by 4 tests); org key PENDING. CI activation re-attempt rejected again (GitHub App `workflows` permission) — still blocked externally.

- 2026-08-15 (session 42 — Parts XVI & XXI proper implementation): completed **Steps 191–200 / 271–280** — 20-step coverage map (`docs/part-xvi-xxi-coverage.md`; 18 steps already implemented by existing modules, mapped with evidence); genuine gaps built end-to-end: **Step 191 AI Commerce Assistant** (`CommerceAssistantSession`/`Message` + `commerceAssistant.service.ts` — grounded replies from verified data only, escalation, feedback, `/api/v1/ai-commerce-assistant/*`) and **Step 192 Advanced Product Discovery** (`SimilarProduct`/`FrequentlyPurchasedWith` + `productDiscovery.service.ts` — deterministic fallback ranking + recompute from real order history, `/api/v1/products/:id/similar` + `/frequently-bought-with` + `/discovery/recompute`). Migration `20260815100000_parts_xvi_xxi_commerce` (4 tenant-bound tables + `tenant_isolation` RLS) + baseline regen (704 models) + rollback + backfill audit + FORCE cutover regen (**685 tenant tables / 656 candidates**) + census re-pins (migration integrity, backfill coverage, adoption 942→946/224→225) + 23 new tests (full offline suite **2,111 passing / 0 failing**) + derived artifacts regenerated (OpenAPI 1,192/1,557; SDKs; GraphQL; diagrams; portal). Spec-gap registry (GAP_ANALYSIS §7a) rows flip ⬛ → ✅. Certification stance unchanged — remaining items are operational evidence + org-key decisions.
- 2026-08-15 (session 41 — component library): completed **Component-library package (STEP 211/227)** — `packages/wmpc-ui` (`@wmpc/ui`): 13 zero-dependency React primitives styled exclusively from `var(--wmpc-*)` design tokens. Token system extended at the sources: status palettes (`danger/success/warning/info`, 11 steps each) in `tailwind.config.ts` + semantic status vars in `globals.css`; `generate-tokens.mjs` emits `--wmpc-success/danger/warning/info` (65 palette steps + 14 semantic vars; `tokens:check` green). Frontend wiring: `@wmpc/ui` alias, tokens loaded via `globals.css` `@import`, **`/design-system` showcase page — `next build`-verified: 252 static pages, shared First Load 87.5 kB**. Catalog derived by `frontend/scripts/generate-component-catalog.mjs` (`ui:check` byte-stable). Guards: `tests/designSystemPackage.test.ts` (6, incl. token drift lock + package/app `tsc --noEmit`), CI steps, release-gate #13 extended. **Honest note**: typechecked + built in the monorepo; not published to a registry (no credentials — operational). Offline suite **2,103 passing / 176 gated-skipped / 0 failing**.
- 2026-08-15 (session 40 — documentation portal): completed **Documentation portal (STEP 212/233)** — `docs/portal/index.html` (self-contained single-file portal: 73 documents rendered via `marked`, searchable sidebar, 11-artifact catalogue, zero network/deps) + `docs/portal/index.json` (8 sections) + `frontend/src/lib/docs-catalog.json` + frontend `/docs` + `/docs/[slug]` (73 SSG pages — **typechecked and `next build`-verified**: 251 static pages, shared First Load 87.5 kB) + DB-gated 16-volume library seed (`backend/scripts/seed-documentation-portal.ts`). Generated by `backend/scripts/generate-docs-portal.mjs` (new devDep `marked`); guarded by `docs-portal:check` (byte-stable), `tests/documentationPortal.test.ts` (6), CI step, release-gate #13. Offline suite **2,097 passing / 176 gated-skipped / 0 failing**; frontend typecheck + build green; SBOM regenerated.
- 2026-08-15 (session 39 — SDKs): completed **SDKs (STEP 217/222)** — `sdk/` with five zero-dependency clients (TypeScript fetch / Python stdlib urllib / PHP stream contexts / Java JDK HttpURLConnection / .NET HttpClient+System.Text.Json), each exposing **1,548 operations** derived from `docs/windels-platform.openapi.yaml` by `backend/scripts/generate-sdk.mjs` (path params → args, JSON bodies → body args, untyped `x-schema-derived: false` shapes stay untyped). Hand-written runtimes attach `Authorization: Bearer` + `X-Tenant-ID`; errors are structured (`WmpcApiError`/`WmpcApiException`). Guards: `sdk:check` (byte-stable), `tests/platformSdk.test.ts` (6: per-language parity, TS `tsc --noEmit`, Python `ast` parse, brace/namespace sanity, drift lock), CI step, release-gate #13 extended. **Honest note**: TS typechecked + Python AST-verified in-sandbox; Java/PHP/.NET structurally verified (no toolchains); end-to-end integration against a live deployment is operational evidence. Offline suite **2,091 passing / 176 gated-skipped / 0 failing**; all drift checks green.
- 2026-08-15 (session 38 — IaC): completed **Infrastructure as Code (STEP 206/226)** — `infra/docker/` (backend multi-stage, offline WASM Prisma client, non-root, HEALTHCHECK; frontend Next.js standalone), `infra/terraform/aws/` (9 files: VPC/NAT/SGs, RDS PostgreSQL 16 encrypted + backups + deletion-protection, ElastiCache Redis 7 TLS+auth, ECS Fargate backend+frontend behind ALB with HTTPS, SSM secrets + IAM, CPU autoscaling), `infra/helm/wmpc/` (deployments, `prisma migrate deploy` pre-install/pre-upgrade hook Job, services, ingress, HPA, non-root securityContext). Structural drift guard `infra:check` (`backend/scripts/validate-infra.mjs`) + `tests/infrastructureAsCode.test.ts` (5) + CI step + release-gate #13. `frontend/next.config.mjs` → `output: 'standalone'`. **Honest note**: no terraform/helm/docker binaries in sandbox — structure validated; real `terraform validate`/`helm template`/`docker build` on a provisioned runner remains operational evidence. Offline suite **2,085 passing / 176 gated-skipped / 0 failing**; all drift checks green.
- 2026-08-15 (session 37 — GraphQL schema artifact + repo-health repair): completed the **GraphQL schema (STEP 201/222)** — `backend/docs/windels-platform.graphql` (700 model types · 73 enums · 676 Query fields · 872 Mutation fields) derived from `prisma/schema.prisma` + `docs/windels-platform.openapi.yaml` by `backend/scripts/generate-graphql.mjs`, guarded by `graphql:check`, `tests/graphqlSchema.test.ts` (5), CI step + release-gate criterion #13 (gate now 13 criteria). **Repair**: main was broken — commit `3c91558` (Steps 271–280 placeholder batch) had replaced the 15,141-line `prisma/schema.prisma` with a 24-line routes file; restored from `2f82bf6` (baseline:check green, 700 models/73 enums/700 tables/6,773 cols), regenerated the Prisma client (690 stale-client typecheck errors → 0), reverted the 74 broken placeholder files (157 further typecheck errors: missing controllers, models without migrations, bad `rbac` imports), kept the 21 step-spec docs (`docs/part-xvi/`, `docs/part-xxi/`). Full offline suite **2,080 passing / 176 gated-skipped / 0 failing**; lint 0; SBOM + diagrams drift checks green (SBOM 2,515 components incl. new `yaml`/`graphql`). Certification stance unchanged — still blocked on operational evidence, not code.
- 2026-08-11 (re-baseline): Re-baselined at baseline + 29-table RLS foundation. Quantified isolation gap. No production certification claimed.
- 2026-08-11 (P3 finish, branch `arena/019ff41e-shop`): Completed the two remaining P3 modules — webhooks/integrations + final unbound models. Repaired `batch_remaining` migration (9 real tables); RLS now covers **647/666 tables (97.1%)**, every tenant-bound table. Full gates green: baseline:check, tsc, eslint, 1,396 tests (31 live-DB files gated behind `WMPC_RUN_DB_TESTS=1`). Vitest forks workers raised to 3 GB heap (OOM fix). No production certification claimed — staging PostgreSQL evidence still pending.
- 2026-08-13 (unfinished-modules execution run): re-ran the embedded-PG evidence chain with the new modules — **62/62 migrations on a fresh PG 17.10** (execution caught + fixed a real RFQ-migration drift: baseline enum collision), **FORCE-RLS cutover APPLIED on the real engine** (647 FORCE → 20/20 negative tests under full FORCE → rollback → re-apply), NEW rfq-negative-tests 9/9, backfill dry-run clean, api_analytics unique upsert verified. **Search relevance backend completed**: Meilisearch adapter behind `SEARCH_BACKEND` (authoritative PG filters + graceful SQL fallback, post-commit product indexing, reindex script, 13 tests). **DR restore drill executed**: backup → restore → verify passed 15/15 critical tables with checksum verification (transcript + BackupRecord rows). Evidence: `docs/ops/embedded-pg-evidence-2026-08-13.md` + `docs/ops/dr-drill-transcript-2026-08-13.md`.

- 2026-08-12 (unfinished-modules completion batch): closed every in-sandbox-completable open item one by one. (1) Fixed the pre-existing `nigerianService.resumeMyGatewayService` typecheck error — backend `tsc --noEmit` is now fully clean. (2) Built the Marketplace RFQ sourcing module the B2B homepage seam was waiting for: `POST /api/v1/marketplace/rfq` + request/quote lifecycle, vendor matching via the existing search engine, notifications, audit, tenant-attributed writes, 2 new tenant-bound tables with `tenant_isolation` RLS (647/666 coverage), backfill/rollback scripts and 14 tests. (3) Built `GET /currency/rates` + `GET /currency/convert` (display-only, NGN-base, provider-adapter seam) and wired the sourcing/B2B homepages to fetch live rates (8 tests). (4) Built the executable FORCE-RLS cutover: `scripts/force-rls-cutover.mjs` generates guardrail-ordered per-domain `FORCE ROW LEVEL SECURITY` SQL (618 candidates, 9 domains) + reverse rollback + phase-5b runtime-role grants, pinned by 7 tests. (5) Completed the four writer-less analytics tables: `product_analytics` (view + purchase/revenue hooks), `enterprise_reports` (BI report registry), `api_analytics` (per-gateway upsert + `@@unique([api_id, period])` migration), `data_lineages` (record-derived writer) — 10 tests. (6) Completed the Prometheus seam: public `GET /observability/metrics` scrape endpoint from the existing in-memory usage monitor (3 tests; existing ingest endpoints preserved). Hosted CI re-attempt confirmed still blocked (GitHub App `workflows` permission — external). Offline suite now 1739 tests / 0 failures.

- 2026-08-12 (audit-log attribution): Stamped the final 11 ad-hoc `prisma.auditLog.create` call sites — request-scoped via `withTenantId` ALS, job/worker/webhook via explicit record-derived `tenant_id`. Census 31/31 with test-pinned regression guard. Hard blocker status unchanged (staging PostgreSQL evidence + FORCE RLS plan still pending).
- 2026-08-12 (FORCE-RLS adoption phases 1–2): 56 money-path + order/checkout-core writer functions now execute inside `withTenantContext` GUC-scoped transactions; provider network calls hoisted outside tx windows; payout notify is a true post-commit hook; engine create-paths thread explicit tenantId via `getServiceContext` overrides. Phases 3–6 in `docs/ops/force-rls-cutover-plan.md`. Hard blocker status unchanged (staging PostgreSQL evidence still pending).
- 2026-08-12 (FORCE-RLS adoption phases 3–4 + 5a): All remaining SERVICE writers adopted (870 wrappers / 212 files; burn-down of base `prisma.$transaction(` in src/** = 0). Phase 5a then adopted every NON-SERVICE direct DB call — jobs, queue workers, middleware, controllers (27 wrappers / 9 files): out-of-request discovery reads run under a platform context (`platformRole: 'SUPER_ADMIN'` GUC) and per-row writes under the row's own tenant GUC, so WITH CHECK passes post-FORCE; cron loops stay per-row transactions; notify/queue/email/SMS never inside a PG tx; all job-created rows tenant-stamped; stray module/per-request `PrismaClient`s removed from all job/worker files (jobs/queue hold zero unscoped DB calls; remaining middleware request reads are phase-6-adjacent — auth-critical FORCE-flip guardrail documented). Contract: 53 tests. Remaining: phase 5b runtime-role switch + phase 6 per-domain FORCE flips — both staging-PostgreSQL-gated. Hard blocker status unchanged.
- 2026-08-12 (embedded-PG staging evidence): stood up real PostgreSQL 17.10 in-sandbox (embedded-postgres npm binaries) and executed the full evidence suite — **52/52 migrations on a fresh DB** (fixed pre-existing drift in `20260811012000_animal_livestock_commerce`: non-idempotent FK adds now DROP-before-CREATE), **tenant-rls-verify.sql green (647 policies / 29 FORCE)**, **17/17 two-tenant negative tests** (read isolation, cross-tenant INSERT/UPDATE/DELETE denial, NULL-tenant denial, no-GUC zero rows, SUPER_ADMIN bypass, FORCE owner-bypass closed, foundation-FORCE runtime flow, EXPLAIN index scan, backfill dry-run). Findings: `homepages` seed row is NULL-tenant; runtime-role membership semantics (policies apply to owner sessions via membership). Offline suite 139 files / 1,450 tests / 0 failures. Hosted CI push still blocked (`workflows` permission). Hard blocker: provisioned-staging re-run + Prisma-native-engine-dependent DB suites still pending. See `docs/ops/embedded-pg-evidence-2026-08-12.md`.
- 2026-08-12 (module 54 — user profile read posture): own profile record-derived; admin user console + digital-identity / verification catalogs + leftover commerceOS identities platform-scoped. Evidence: `userprofile-read-probe.mjs`; 5 new pins (suite 230). users / digital_identities / digital_credentials / verifiable_credentials / verification_attempts FORCE-flippable. Last unfinished FORCE-RLS read-posture module.
- 2026-08-12 (module 53 — monetization read posture): public featured placements + banner ads + API-pricing catalog platform-scoped. Quote stays unwrapped (`platform_settings`). Evidence: `monetization-read-probe.mjs`; 3 new pins. featured_placements / banner_ads / api_monetizations FORCE-flippable.
- 2026-08-12 (module 52 — legal/compliance pages read posture): public ToS/privacy pages + admin GDPR console platform-scoped; my data-requests/export + consents record-derived. Evidence: `legal-read-probe.mjs`; 4 new pins. legal_documents / data_requests / consent_records / accessibility_compliances FORCE-flippable.
- 2026-08-12 (module 51 — announcements read posture): public catalog + homepage bar + by-id analytics platform-scoped. `getActiveBar` moved off ambient (census 862 → 861). Evidence: `announcement-read-probe.mjs`; 3 new pins. announcements / announcement_impressions FORCE-flippable.
- 2026-08-12 (module 50 — tax/AML/financial-crime read posture): checkout tax + tax-rule catalog + AML/compliance-check + financial-overview/event-bus consoles platform-scoped. Evidence: `tax-aml-read-probe.mjs`; 5 new pins. tax_rules / aml_transaction_monitorings / compliance_checks / financial_domain_events FORCE-flippable.
- 2026-08-12 (module 49 — data platform/mesh/content-intelligence read posture): admin data-catalog + mesh products/contracts + digital-twin + knowledge-graph consoles platform-scoped. `semanticSearch` moved off ambient (census 863 → 862). Evidence: `dataplatform-read-probe.mjs`; 4 new pins. data_catalogs / data_products / digital_twin_assets / knowledge_graph_nodes / digital_twin_networks FORCE-flippable.
- 2026-08-12 (module 48 — workflow/governance read posture): admin workflow + governance-policy/body/checklist + marketplace-review + command-center consoles platform-scoped. Evidence: `workflow-read-probe.mjs`; 5 new pins. workflows / workflow_runs / governance_policies / governance_bodies / compliance_checklists FORCE-flippable.
- 2026-08-12 (module 47 — WhatsApp commerce read posture): wa_id federation + channel catalog platform-scoped; cart + order-by-number record-derived. Evidence: `whatsapp-read-probe.mjs`; 4 new pins. identity_federations / WhatsApp cart paths FORCE-flippable.
- 2026-08-12 (module 46 — customer care/AI workforce/support tickets read posture): CRM timeline + 360 view record-derived; care-agent/escalation/analytics/supervision + AI-OS catalogs + agent/task lists platform-scoped. Evidence: `customercare-read-probe.mjs`; 4 new pins. support_tickets / customer_interactions / customer_care_conversations FORCE-flippable.
- 2026-08-12 (module 45 — image/voice search read posture): public visual-search mall platform-scoped (`imageSearchPlatformContext`); voice STT has no Prisma and feeds module-14 search. Evidence: `imagesearch-read-probe.mjs`; 3 new pins. product_visual_index FORCE-flippable.
- 2026-08-12 (module 44 — omnichannel/POS edge read posture): admin channel catalog + channel-order lists platform-scoped; POS/edge device + offline-queue consoles platform-scoped. Evidence: `omnichannel-read-probe.mjs`; 3 new pins. omnichannel_channels / channel_orders / edge_devices / offline_queues FORCE-flippable.
- 2026-08-12 (module 43 — b2b read posture): admin/unscoped account+PO+quote lists platform-scoped; owner/vendor lists record-derived; public by-id/reg/number + procurement lists platform-scoped. Evidence: `b2b-read-probe.mjs`; 4 new pins. b2b_accounts / purchase_orders / b2b_quotes FORCE-flippable.
- 2026-08-12 (module 42 — livestream read posture): public catalog + by-id detail platform-scoped; vendor streams record-derived. Evidence: `livestream-read-probe.mjs`; 3 new pins. live_streams / live_stream_products FORCE-flippable.
- 2026-08-12 (module 41 — media/files read posture): public product-media gallery + asset register/assignments + DAM/document/EAM lists platform-scoped. Evidence: `media-read-probe.mjs`; 4 new pins. product_media / assets / asset_assignments / content_assets / managed_documents FORCE-flippable.
- 2026-08-12 (module 40 — vendor store/sla/success read posture): vendor SLA score + performance + health record-derived; marketplace revenue average platform-scoped. Evidence: `vendor-read-probe.mjs`; 4 new pins. Vendor SLA/success/store-settings tables FORCE-flippable.
- 2026-08-12 (module 39 — app store/theme studio read posture): public app catalog + by-id/slug + versions + theme packages/themes platform-scoped. Evidence: `appstore-read-probe.mjs`; 4 new pins. App-store + theme catalog tables FORCE-flippable.
- 2026-08-12 (module 38 — animal marketplace read posture): public listings + by-id + policy + checkout seam + admin analytics platform-scoped. Evidence: `animal-read-probe.mjs`; 3 new pins. Animal listing/policy/eligibility tables FORCE-flippable.
- 2026-08-12 (module 37 — warehouse/inventory read posture): vendor inventory history + low-stock + warehouses/stock/picks/transfers record-derived; bins-by-warehouse-id platform-scoped. Evidence: `inventory-read-probe.mjs`; 4 new pins. Inventory/warehouse tables FORCE-flippable.
- 2026-08-12 (module 36 — show love read posture): received-gift inbox record-derived; product like + vendor follower counts platform-scoped. Evidence: `showlove-read-probe.mjs`; 3 new pins. Like/follow/gift tables FORCE-flippable.
- 2026-08-12 (module 35 — digital products/creator read posture): vendor catalog + buyer library + creator stats record-derived; by-key license verify + public leaderboard platform-scoped. Evidence: `creator-read-probe.mjs`; 4 new pins. Digital-product/access/license-key tables FORCE-flippable.
- 2026-08-12 (module 34 — appointments/bookings/courses/learning read posture): vendor/customer appointments + enrollments + course progress record-derived; public chapter listing + academy/assessment catalogs platform-scoped. Evidence: `learning-read-probe.mjs`; 6 new pins. Appointment/course/academy/assessment tables FORCE-flippable.
- 2026-08-12 (module 33 — coupons/flash-sales/promotions read posture): by-code coupon validation + public flash/promo listings + campaign consoles platform-scoped; vendor coupon lists record-derived. Evidence: `promo-read-probe.mjs`; 5 new pins. Coupon/flash/promo/campaign tables FORCE-flippable.
- 2026-08-12 (module 32 — blog/cms/page-builder read posture): public blog listing + by-slug getPost (moved off ambient wrapper) + published pages + landing catalog + FAQ platform-scoped (`blogPlatformContext` / `pageBuilderPlatformContext` / `cmsPlatformContext`). Census 864 → 863. Evidence: `blog-read-probe.mjs`; 4 new pins. Blog + page-builder + CMS tables FORCE-flippable.
- 2026-08-12 (module 31 — forum/community discussions read posture): public category/topic/post listing + by-id ownership checks + slug uniqueness platform-scoped (`forumPlatformContext`); paid-community member/post listings platform-scoped (`communityMemberPlatformContext`). Evidence: `forum-read-probe.mjs`; 3 new pins. Forum + community-discussion tables FORCE-flippable.
- 2026-08-12 (module 30 — nigerian services read posture): public catalog/quote + admin dashboards + webhook-by-ref platform-scoped (`nigerianServicePlatformContext`); my-orders/logs/eSIM/resume record-derived (`nigerianServiceUserContext`). Evidence: `nigerian-service-read-probe.mjs`; 3 new pins. Nigerian-service tables FORCE-flippable.
- 2026-08-12 (module 29 — wishlist read posture): my-wishlist + membership check record-derived (`wishlistUserContext`). Evidence: `wishlist-read-probe.mjs`; 2 new pins. wishlist_items FORCE-flippable.
- 2026-08-12 (module 28 — reviews/ratings read posture): product-page reviews + admin moderation platform-scoped (`reviewPlatformContext`); my-reviews record-derived (`reviewUserContext`); app-store reviews/averages platform-scoped (`appReviewPlatformContext`). Evidence: `review-read-probe.mjs`; 4 new pins. reviews/review_helpful/app_reviews FORCE-flippable.
- 2026-08-12 (module 27 — gift cards read posture): public templates/listings + by-code checkout validation platform-scoped (`giftCardPlatformContext` / `giftCardCheckoutPlatformContext`); 5 external-payment admin/merchant lists platform-scoped (`externalGiftCardPlatformContext`). WINDELS gateway gift-card reads stay on module 16. Evidence: `giftcard-read-probe.mjs`; 5 new pins. Gift-card + external-payment tables FORCE-flippable.
- 2026-08-12 (module 26 — orders/checkout read posture): getOrder platform-scoped (by-id + RBAC); listOrders/listRefunds/listReturns user-vs-admin split (record-derived vs SUPER_ADMIN); cartRecoveryAnalytics platform-scoped. Evidence: `order-read-probe.mjs`; 6 new pins. Orders/refunds/returns/cart_sessions FORCE-flippable.
- 2026-08-12 (module 25 — wallet/escrow/payments read posture): wallet balance + ledger + payment-transaction history record-derived (`walletUserContext` / `paymentUserContext`); admin wallet/escrow totals + 8 payment-engine list consoles platform-scoped (`walletPlatformContext` / `escrowPlatformContext` / `paymentIntentPlatformContext`). Closes a live empty-console bug on foundation-FORCE tables (`payment_intents` et al.). Evidence: `wallet-read-probe.mjs`; 6 new pins. Wallet/escrow/payment-transaction tables FORCE-flippable.
- 2026-08-12 (module 24 — loyalty/bundles read posture): loyalty account/transactions record-derived (`loyaltyUserContext`); product-bundle listing platform-scoped (`bundlePlatformContext`). Evidence: `loyalty-read-probe.mjs` 7/7 incl. FORCE simulation on loyalty/bundle tables; 2 new pins (census 864; suite 1,510 tests). Loyalty/bundle tables FORCE-flippable.
- 2026-08-12 (module 23 — affiliate/commission read posture): public program listing/detail + link-by-code platform-scoped (`affiliatePlatformContext`); my-links/my-referrals + vendor commission summary record-derived; checkout rate resolution + admin consoles platform-scoped. Evidence: `affiliate-read-probe.mjs` 7/7 incl. FORCE simulation on affiliate/commission tables; 3 new pins + readerAliases census (suite 1,508 tests). Affiliate/commission tables FORCE-flippable.
- 2026-08-12 (module 22 — subscription/billing read posture): public plan listing + admin console platform-scoped (`subscriptionPlatformContext`); my-subscription/my-invoices + customer installment plans record-derived (`subscriptionUserContext`/`installmentUserContext`). Evidence: `subscription-read-probe.mjs` 7/7 incl. FORCE simulation on subscription tables; 3 new pins + readerAliases census (suite 1,505 tests). Subscription tables FORCE-flippable.
- 2026-08-12 (module 21 — events/community read posture): public event listing/detail + admin console platform-scoped (`eventPlatformContext`); my-tickets/vendor-events record-derived (`eventUserContext`); stream sessions public-scoped + playback record-derived. Evidence: `event-read-probe.mjs` 7/7 incl. FORCE simulation on events/event_tickets/ticket_purchases/stream_sessions; 3 new pins (suite 1,502 tests). Events tables FORCE-flippable.
- 2026-08-12 (module 20 — fraud/AML read posture): the fraud engine's 6 platform-wide read surfaces (scoring signal gathering, alert list/stats/trend/breakdown, at-risk users) run under `fraudPlatformContext()` (SUPER_ADMIN GUC). Evidence: `fraud-read-probe.mjs` 5/5 incl. FORCE simulation on fraud_alerts/fraud_rules/device_fingerprints; 2 new pins (suite 1,499 tests). Fraud tables FORCE-flippable.
- 2026-08-12 (module 19 — shipment/logistics read posture): public tracking + shipment-by-id + shipping-zone validation platform-scoped (`shipmentPlatformContext`); order/driver/vendor shipment reads record-derived (`shipmentUserContext`); delivery-framework repos + courier catalogs platform-scoped. Evidence: `shipment-read-probe.mjs` 7/7 incl. FORCE simulation on shipments; 5 new pins + readerAliases census (suite 1,497 tests). Shipment tables FORCE-flippable.
- 2026-08-12 (module 18 — chat/notification read posture): user-owned conversation/message/inbox reads now resolve the caller's own tenant (record-derived via `authIdentityContext`) and run under `chatUserContext`/`notificationUserContext` — header-less clients (socket.io/mobile) keep chat + inbox post-FORCE; participant checks still enforce access. Evidence: `chat-read-probe.mjs` 6/6 incl. FORCE simulation on conversations/conversation_participants/chat_messages/notifications; 3 new pins (suite 1,492 tests). Chat/notification tables FORCE-flippable.
- 2026-08-12 (module 17 — analytics/admin-reporting read posture): vendor dashboards run under the vendor's own tenant (record-derived `vendorAnalyticsContext`); admin platform stats/event listing, admin financial reports (4), and BI reports/executive summary (3) run under explicit SUPER_ADMIN contexts (`analyticsPlatformContext`/`adminReportingPlatformContext`/`biReportingPlatformContext`). Evidence: `analytics-read-probe.mjs` 7/7 incl. FORCE simulation on orders/analytics_events/bi_reports/scheduled_reports; 4 new pins (suite 1,489 tests). Analytics tables FORCE-flippable.
- 2026-08-12 (module 16 — WINDELS M2M gateway read posture): cross-tenant gateway reads (product by id, gift card by code, payment-method catalog) now platform-scoped (`catalogPlatformContext`/`gatewayPlatformContext`); `getCustomerContext` identity-scoped; the gateway guard derives the user's tenant from the user row when the header is absent (record-derived, module-12 doctrine). Evidence: `gateway-read-probe.mjs` 7/7 incl. FORCE simulation on products/provider_accounts/gift_cards/gift_card_redemptions; 5 new pins (suite 1,485 tests). Gateway tables FORCE-flippable.
- 2026-08-12 (module 15 — food/vendor-storefront read posture): the public vendor menu page now serves tenant-owned menus via `foodPlatformContext()` (SUPER_ADMIN GUC); vendor-authenticated reads (own menus, kitchen queue) tenant-ambient; vendor-guard identity lookups use `authIdentityContext()`. Evidence: `food-read-probe.mjs` 6/6 incl. FORCE simulation on food_menus/menu_categories/dishes/kitchen_orders; 4 new pins (census 865; suite 1,480 tests). Food tables FORCE-flippable.
- 2026-08-12 (module 14 — search/geo read posture): search classified as a cross-tenant marketplace surface — `searchProducts`/`autocomplete`/`trendingSearches` under `searchPlatformContext()` (SUPER_ADMIN GUC), `recentSearches` tenant-ambient, `listSearchIndexes` + product-location reads (display rules, region pricing, effective price, enrichment) platform-scoped. Evidence: `search-read-probe.mjs` 8/8 incl. FORCE simulation on the search tables; 5 new pins (census 863; suite 1,476 tests). Search-domain tables FORCE-flippable.
- 2026-08-12 (module 13 — storefront/catalog read posture): marketplace catalog classified as a cross-tenant mall — all 7 public catalog read functions (feed, flash enrichment, recommendations ×4, recently-viewed) now run under `catalogPlatformContext()` (SUPER_ADMIN GUC); `recordProductView` attributes views to the product's own tenant (was: NULL tenant_id → WITH CHECK denied → header-less view tracking silently dropped every event). Evidence: `storefront-read-probe.mjs` 10/10 incl. FORCE simulation on products/product_views/flash_sales/order_items; 5 new pins (adoption census 863 → 862; suite 1,471 tests). Catalog tables FORCE-flippable.
- 2026-08-12 (module 12 — auth identity read posture): verified live that ambient-context auth wrappers broke **header-less login for tenant users** (NULL-GUC hides tenant rows) and allowed **cross-tenant duplicate emails** (register collision check). Fixed: identity-resolution reads across auth.service (login/register/2FA/refresh/reset) + auth/rbac/windels.auth middleware now run under the explicit `authIdentityContext()` (SUPER_ADMIN GUC); session writes run under `authUserWriteContext(<user.tenant_id>)` (record-derived, WITH CHECK-safe post-FORCE). Evidence: `auth-read-probe.mjs` 9/9; 8 new test pins (adoption census 868 → 863; suite 1,466 tests). Phase-6 auth-critical FORCE flips unblocked (guardrail 6 satisfied).
- 2026-08-12 (module 10 — homepages platform-global classification): verified the `homepages` NULL-tenant seed row was a **live bug** (tenant-scoped sessions read 0 homepages → tenant-admin `activateHomepage` 404, logged-in tenants got null `GET /storefront/homepage`). Decision: homepages are platform-admin-managed marketplace templates; all 4 storefront homepage functions now run under explicit `homepagePlatformContext()` (SUPER_ADMIN GUC; ambient request context would otherwise win). Negative-test suite extended to **20/20** (3 new homepages checks); adoption census re-pinned 870 → 868 (module-10 block in `tenantIsolationTenantContextAdoption.test.ts`, 58 tests). `homepages` FORCE-flip prerequisite cleared. CI push re-attempted — still blocked.
