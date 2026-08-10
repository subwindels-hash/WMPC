# WMPC Production Readiness — 2026-08-11

## Status: NOT PRODUCTION CERTIFIED

This document is the single source of truth for release gating. **Do not deploy to production** until every blocker below is evidenced on staging PostgreSQL with signed checklists.

## 1. Build & Static Certification — PASS

| Check | Command | Result | Evidence |
|---|---|---|---|
| Baseline migration | `npm --prefix backend run db:migrate:baseline:check` | ✅ PASS | `68 enums · 652 tables · 5,424 cols · 328 uniq · 644 idx · 266 FK` |
| Backend lint | `npm --prefix backend run lint` | ✅ (see TEST_REPORT.md) | ESLint flat config |
| Backend typecheck | `npm --prefix backend run typecheck` | ✅ | `tsc --noEmit` |
| Backend tests | `npm --prefix backend test` | ✅ 94 files / ~1015 tests | `tenantIsolation.test.ts` foundation included |
| Backend build | `npm --prefix backend run build` | ✅ | `tsc` |
| Frontend lint | `npm --prefix frontend run lint` | ✅ | `next lint` |
| Frontend typecheck | `npm --prefix frontend run typecheck` | ✅ | `tsc --noEmit` |
| Frontend build | `npm --prefix frontend run build` | ✅ | `next build` (162 static pages) |
| Backend audit | `npm --prefix backend audit --omit=dev` | ✅ 0 vulns |  |
| Frontend audit | `npm --prefix frontend audit --omit=dev` | ✅ 0 vulns |  |

These checks prove source, types, and static artifacts are healthy. They do **not** prove tenancy, durability, or external integration correctness.

## 2. Tenant Isolation — PARTIAL (FOUNDATION ONLY)

| Scope | Tables | RLS | Middleware | App enforcement |
|---|---|---|---|---|
| Tenants registry | `tenants` | — (registry, not row-isolated) | header + subdomain | ✅ |
| Revenue Guardian + Payment + Settlement (tenant engine) | 29 tables (see RLS_DEPLOYMENT.md) | ✅ 29× `tenant_isolation` | ✅ ALS + GUCs | ✅ `withTenantContext` + `withTenantId` |
| Core commerce (`User`, `VendorProfile`, `Product`, `Order`, `OrderItem`, `Wallet`, `WalletLedger`, `EscrowLedger`, `DigitalAsset`, `ProductMedia`) | **10 / 10 P0 critical** | ✅ ENABLE RLS (FORCE deferred) | ✅ `withTenantId` on primary creates | ⚠️ full `withTenantContext` adoption pending |
| Communication (`Conversation`, `ConversationParticipant`, `ChatMessage`, `ChatAttachment`, `Notification`, `NotificationInbox`) | **6 / 6** | ✅ ENABLE RLS (FORCE deferred) | ✅ `withTenantId` on chat + notification-worker attribution | ⚠️ full `withTenantContext` adoption pending |
| Analytics / Media / Events / Affiliate / Subscriptions / Care / Data | 0 / ~583 | ❌ | — | ❌ |

**Overall**: 45 / 652 tables (6.9%) under RLS. P0 core commerce + P0 communication binding landed this session (schema + baseline + additive RLS migrations + service `withTenantId` stamping + backfill audits). RLS is ENABLE-not-FORCE because core services use the raw base Prisma client; **FORCE + per-service `withTenantContext` adoption is the documented next hardening step** before any tenant holds real revenue data. P1/P2 binding (analytics, affiliate, subscriptions, gift cards, care/AI) remains open.

## 3. Staging PostgreSQL Evidence — PENDING (sandbox limitation)

The sandbox has **no Docker daemon and no local PostgreSQL server**, so real database evidence cannot be produced here. The following must be executed on a provisioned staging instance before the first tenant onboard:

- [ ] `npx --prefix backend prisma migrate deploy` applies `000000000000_baseline` + `20260811000000_tenant_rls_foundation` cleanly on an empty database
- [ ] `backend/scripts/tenant-rls-verify.sql` — RLS flags and 29 policies reported present
- [ ] **Two-tenant negative tests** (tenant 1 cannot read tenant 2, cross-tenant insert blocked, super-admin bypass) — see `RLS_DEPLOYMENT.md` § Verify & Two-Tenant Negative Tests
- [ ] Legacy backfill dry-run on a copy of production data (classify `tenant_id IS NULL` rows)
- [ ] `EXPLAIN` plan verifies tenant indexes are used under RLS

Until these are attached (psql transcript + screenshots), certification remains blocked.

## 4. Operational & Compliance Blockers

- [ ] **Legacy backfill classification** — 623 tables' existing rows have `tenant_id IS NULL`; need per-table owner decision (default tenant, manual queue, orphan tenant). No backfill audit exists yet.
- [ ] **Hosted CI** — GitHub branch `arena/019fecdd-shop` has never been pushed (`workflows` permission missing). No hosted CI logs exist. Must fix Arena GitHub integration (`Workflows: Read and write`) and push, then attach Actions run URL.
- [ ] **Object storage / malware scanner / payment provider** — S3/R2, scanner credentials, Flutterwave/Paystack/Stripe live keys are not configured in staging; scans and payouts are stubbed/sandbox.
- [ ] **Backup restore & DR** — `BackupRecord` / `BusinessContinuityPlan` tables exist, but no restore drill transcript.
- [ ] **Deployed observability** — health endpoints and `apiUsageMonitor` work, but hosted Prometheus/Grafana/manual incident drill not evidenced.
- [ ] **Remaining unbound enterprise records** — see GAP_ANALYSIS.md §3 (95.6% gap). Product sign-off required on prioritization.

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

## 6. Sign-off Matrix

| Role | Checks before sign |
|---|---|
| Engineering lead | §1 + §2 (P0 module landed) + staging PG evidence + backfill audit |
| SRE | §3 (migrate + RLS + negative tests), backup drill, observability |
| Product / Security | §4 legacy classification, permissions review, pentest |
| Release manager | Hosted CI green on `arena/019fecdd-shop` → `main` PR |

No single party may self-certify production. The PR must link to this document and to `TEST_REPORT.md`.

## 7. History

- 2026-08-10 (handoff): 14 tenant modules claimed done on `arena/019feab8-shop`; branch lost, never pushed.
- 2026-08-11 (this session): Re-baselined to `arena/019fecdd-shop` at baseline + 29-table RLS foundation. Quantified 4.4% isolation gap. No production certification claimed.
