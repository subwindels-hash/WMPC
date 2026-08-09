# WMPC — Platform Feature Control System (Super Admin Global Feature Control)

**Status:** ✅ Delivered &amp; gate-green (2026-08-08) · **Scope:** one centralized Enable/Disable governance system for **every WMPC module, feature, function, integration, AI capability, payment method, workflow, and optional platform capability**, controllable from **Super Admin → Platform Controls → Features &amp; Functions**.

---

## 1. What this is — and what it is not (no duplicates)

The repo already contained three adjacent systems; the audit phase (§28 of the directive) mapped them precisely so this system **extends the architecture instead of duplicating it**:

| Existing system | Purpose | Relationship |
|---|---|---|
| `FeatureFlag` + `featureFlag.service` (Session 6) | **Experimentation** — A/B variants, % rollouts, per-user bucketing | Untouched. Shipping experiments ≠ capability governance. |
| `featureManagement.service` (Session 16) | Canary/blue-green rollout strategies, kill switches, ESG/WCAG | Untouched. Deployment strategy ≠ capability governance. |
| `PlatformSetting` (Session 6) | Key-value global config (commission rate, maintenance mode…) | Untouched. Values ≠ availability. |
| `AuditLog` + `requirePermission(resource, action)` RBAC | Generic audit log + role/permission checks | **Reused** as patterns/middleware. |
| **Platform Feature Control (this system)** | **Governance** — is a capability *available at all*, with hierarchy, dependencies, schedules, environments, financial safeguards, immutable audit | **New, single, centralized layer.** All modules consume `featureEnabled(key)` / `assertFeatureEnabled(key)`. |

## 2. Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│ Catalog (code, typed, one source of truth)                       │
│ backend/src/services/platformFeatureControl.catalog.ts           │
│ 132 capabilities · 33 modules · 5 levels · acyclic dependency DAG│
└──────────────┬───────────────────────────────────────────────────┘
               │ seedFeatureRegistry() — idempotent boot sync
               ▼
┌──────────────────────────────────────────────────────────────────┐
│ Registry (DB) — PlatformFeature (env-agnostic catalog rows)      │
│ State (DB)    — PlatformFeatureState (per environment, UTC)      │
│ Audit (DB)    — PlatformFeatureAudit (append-only, immutable)    │
└──────────────┬───────────────────────────────────────────────────┘
               │
   ┌───────────┴────────────┬─────────────────────────┐
   ▼                        ▼                         ▼
Control plane (Super Admin)  Module enforcement        Scheduler
/admin/features/* API        featureEnabled(key)       materializeScheduledFeatures()
+ Super Admin UI             assertFeatureEnabled(key) (boot interval, 60s)
```

### Feature hierarchy (§2)
Keys are dot paths: `<module>[.<feature>[.<function>[.<sub-function>]]]`, level derived from depth (`INTEGRATION`/`SUB_FUNCTION` explicit where appropriate, e.g. `payments.providers.stripe`, `ai_platform.customer_care.agents_200`). **Parent chain is an implicit dependency** — disabling `payments` cascades to `payments.providers.stripe` (`blockedBy` shown in UI), while disabling `payments.providers.stripe` alone leaves Paystack/Flutterwave and the whole Payments module ON — control at the right level without killing the module.

### Dependency model (§18)
- Explicit cross-branch deps in the catalog (e.g. `ai_platform.recommendations → ai_platform + products + search`, exactly the spec chain).
- `validateCatalog` enforces: unique keys, existing parents, existing deps, **acyclic** (boot refuses an invalid registry).
- **Enabling** requires all dependencies usable → `409 FEATURE_DEPENDENCY_DISABLED` with the list.
- **Disabling/suspending** with active dependents → `409 FEATURE_HAS_DEPENDENTS` until `confirmDependents: true` — no silent broken configurations; critical paths require explicit confirmation.

### Status model (§16)
🟢 ENABLED · 🔴 DISABLED · 🟡 SCHEDULED (derived: a pending UTC window exists — never set directly) · 🟠 SUSPENDED · ⚫ MAINTENANCE · 🔵 BETA · 🟣 COMING_SOON. Only `ENABLED` and `BETA` allow **new usage**.

### Scheduled control (§17)
`scheduled_enable_at` / `scheduled_disable_at` stored as **server-side UTC**. Two-layer effect:
1. **Lazy evaluation** — `applySchedule()` is applied at read time, so a due window is honored immediately even before the materializer runs.
2. **Materializer** — `materializeScheduledFeatures()` runs on a 60s boot interval (and via `POST /admin/features/ops/scheduler/run`), flips due windows into stored state and writes `SCHEDULER_ENABLE`/`SCHEDULER_DISABLE` audit rows (`admin_name: system:scheduler`).
Manual status changes clear pending windows (manual wins). Spec example works verbatim: *Physical Vendor Settlement: Current ON → Scheduled OFF @ 2026-08-20 00:00 UTC*.

### Environments (§26)
Independent state rows for `development` / `staging` / `production` (`NODE_ENV→environment` mapping; `test→development`). A dev toggle cannot touch production. **Production mutations require `platform_features:override` in addition** to the action permission (`productionOverrideRequired` middleware).

### RBAC (§21)
Existing `requirePermission(resource, action)` middleware — permissions: `platform_features:view | enable | disable | schedule | override | audit`. SUPER_ADMIN bypasses per existing RBAC semantics (it is the Super Admin console); ADMIN roles can be granted granular perms through the existing role-permission system. Financial controls additionally require `reason` (≥3 chars) **and** `confirmation: true` (dual-confirmation policy hook; org dual-authorization can be enforced via `ticketRef` change-request workflow).

### Financial safety (§19/§20) — hard invariants
A toggle is a **state-row write only**. By construction there is no code path from the control plane to payments, wallets, ledger, escrow, settlements, refunds, transfers or reconciliation records — verified by pure-helper design (`usableForNewTransactions(status) → boolean` is the entire enforcement contract).

- Disabling = **stop new usage**. Existing transactions continue their lifecycle: payment webhooks/confirmations are **not** gated; settlement holds never mark paid.
- **Payments enforcement seam** — `executePaymentIntent()` gates `payments.engine.checkout`, the picked provider (`payments.providers.*`), and the method (`payments.methods.*`) **before** a new attempt is recorded. `processEngineWebhook` / `confirmPaymentIntent` stay ungated → disabling a provider never strands in-flight payments or corrupts transactions.
- **Settlement enforcement seam (§7)** — `createTransferInstruction()` checks `vendor_settlement`, `vendor_settlement.automatic_bank_transfer`, and the vendor-category schedule (`vendor_settlement.food | .digital | .physical`, honoring T+1/T+1/T+7). When off → **HOLD**: no transfer instruction created, settlement stays `APPROVED` (payable balance preserved, ledger untouched, nothing marked paid), a `TRANSFER_HELD_FEATURE_DISABLED` entry is written to the existing `SettlementAuditEntry` trail, and the caller gets `423 SETTLEMENT_HELD_BY_FEATURE_CONTROL`. Re-enabling resumes safely: the idempotency key `TRF-<settlement_ref>` is still unused → retry can never double-pay.
- Every control-plane change writes an immutable `PlatformFeatureAudit` row (feature, environment, action, previous/new status, admin id+name, reason, notes, IP, device, ticket ref, effective time). Append-only model: no `updated_at`, no mutation routes.

### Fail-open / fail-closed contract
- **Enforcement on unknown keys fails OPEN** (with a one-time console warning): a typo in *consuming* code must never break checkout. All 132 catalog keys are registered at boot.
- **Control plane on unknown keys fails CLOSED** (`404 FEATURE_NOT_FOUND`).

## 3. File plan (as delivered)

| File | Role |
|---|---|
| `backend/src/services/platformFeatureControl.catalog.ts` | Typed catalog — 132 entries, `FEATURE_KEYS`, provider/method/category key mappers |
| `backend/src/services/platformFeatureControl.service.ts` | Central service — pure helpers (`validateCatalog`, `applySchedule`, `computeEffectiveStatus`, `dependencyClosureOf`, `findDependents`, `financialGuardDecision`, `usableForNewTransactions`…) + DB control plane (seed/list/set/schedule/restore/audit/materialize) + 15s read cache |
| `backend/src/controllers/platformFeatureControl.controller.ts` | zod-validated controller + `productionOverrideRequired` middleware |
| `backend/src/routes/platformFeatureControl.routes.ts` | Routes mounted at **`/admin/features`** in the existing API router (§23 — no new API framework) |
| `backend/prisma/schema.prisma` | +2 enums (`PlatformFeatureStatus`, `PlatformFeatureLevel`), +3 models (`PlatformFeature`, `PlatformFeatureState`, `PlatformFeatureAudit`) → 641 models / 65 enums; baseline migration regenerated (65 enums · 641 tables · 5,331 cols · 322 uniques · 628 indexes · 266 FKs) |
| `backend/src/services/paymentExecution.service.ts` | Provider/method/checkout gating seam |
| `backend/src/services/vendorSettlement.service.ts` | Automatic-transfer hold seam (§7) |
| `backend/src/index.ts` | Boot: registry sync + 60s schedule materializer |
| `frontend/src/app/dashboard/admin/platform-features/page.tsx` | Super Admin UI (Super Admin → Platform Controls → Features &amp; Functions) |
| `frontend/src/components/layout/Sidebar.tsx` | Nav: “🎛️ Platform Controls” (next to Session 6 🚩 Feature Flags) |
| `backend/tests/platformFeatureControl.test.ts` | 32 pure-helper tests (no DB) |

## 4. API (Super Admin, authenticated)

`GET /admin/features?environment&module&status&q` · `GET /admin/features/:key` · `POST /admin/features/:key/enable|disable|suspend|maintenance|beta` · `POST /admin/features/:key/schedule` (`{enableAt?, disableAt?}` ISO UTC) · `POST /admin/features/:key/restore` · `GET /admin/features/:key/audit` · `GET /admin/features/audit` · `POST /admin/features/ops/scheduler/run` · `POST /admin/features/ops/registry/sync`.

Error contract: `423 FEATURE_DISABLED` (enforcement), `409 FEATURE_DEPENDENCY_DISABLED` (enable blocked, list attached), `409 FEATURE_HAS_DEPENDENTS` (needs `confirmDependents`), `400 FINANCIAL_CONFIRMATION_REQUIRED`, `404 FEATURE_NOT_FOUND`, `423 SETTLEMENT_HELD_BY_FEATURE_CONTROL` (transfer hold — safe, resumable).

## 5. Module consumption (§24)

```ts
import { featureEnabled, assertFeatureEnabled, FEATURE_KEYS } from './platformFeatureControl.service.js';

if (await featureEnabled(FEATURE_KEYS.SETTLEMENT_AUTO_TRANSFER)) { executeSettlement(); }
await assertFeatureEnabled(providerFeatureKey(provider)); // throws 423 when off
```

Keys are centralized/typed in `FEATURE_KEYS` + mapper helpers; the full registry is discoverable at `GET /admin/features`. No scattered `if (true)`/`if (false)` toggles; new sessions should gate via this service.

## 6. Super Admin UI (§25)

Hierarchical module-grouped table (Feature · Level · Status badge · Dependencies with count + dependents warning · Last changed by · Actions **Enable | Disable | Suspend | Schedule | Restore | Audit**), global stats, search + module/status filters, environment switcher (dev/staging/🔒 production), dependency warnings in confirmation dialogs, financial-safeguard callouts (💰), schedule modal (enable-at/disable-at → UTC), per-feature immutable audit drawer, safe-disable explanation in every destructive dialog.

## 7. Multi-tenant boundary (§27)
Platform controls (`payments.providers.stripe` globally, `affiliates` system, `commerce.food` globally) live **only** here. Vendor-level settings (a vendor's own affiliate program config, their own products) remain in the vendor surfaces under vendor permissions — two different layers, non-conflicting by design. Disabling a platform capability gates *platform availability*; vendor entitlements continue to be enforced by their existing layer.

## 8. Validation evidence (2026-08-08)
`tsc --noEmit` 0 errors (backend + frontend) · ESLint 0 errors · **722/722 tests (62 files)** (+32) · backend build ✅ · frontend build ✅ (**161 pages**, `/dashboard/admin/platform-features` in manifest) · baseline migration drift check ✅ · **Release gate 12/12 PASS**.

## 9. Operate / extend
- **Add a capability:** append a `CatalogEntry` (validator guarantees integrity) → boot sync (or `POST /ops/registry/sync`) → consume `assertFeatureEnabled` at the new seam. Registry upserts preserve existing per-env states.
- **Future sessions** wire their seams through this single service (payments/refunds, gift-card external API, developer-platform access, AI agents, workflows, communications) — the control plane, UI, audit and safeguards already exist.
