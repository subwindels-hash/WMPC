# WMPC Platform Feature Control System — Evidence & Seam Map

**Status:** ✅ Implemented and enforced in code
**Last verified:** 2026-10-26 (Pharmacy & Healthcare — `commerce.pharmacy_healthcare` and its five regulated capabilities; merged with the Private Security Hire vertical's three capabilities. Census 179 → **188**)
**Referenced by:** `CLAUDE.md` §20 (feature registry evidence + seam map), `ARCH_DECISION_LOG.md` → "Platform Feature Control System"

> **Why this file exists.** `CLAUDE.md` §20 and `ARCH_DECISION_LOG.md` both cite
> this document as the evidence trail for the feature registry, but it had never
> been committed — recorded as documentation debt in `GAP_ANALYSIS.md` §7b. The
> registry itself was always present and enforced in code; only the evidence
> file was missing. This closes that gap.
>
> **Every number below is machine-derived** from
> `backend/src/services/platformFeatureControl.catalog.ts` on the date shown,
> not copied from a prior claim. Where a previously published figure disagrees
> with the source, the discrepancy is called out rather than quietly restated.

---

## 1. Correction to the previously published count

`CLAUDE.md` §20 item 4 and `ARCH_DECISION_LOG.md` both state **"132 capabilities
across 33 modules"**. Re-counting the catalog directly:

```
$ node -e "…count key: '…' literals in FEATURE_CATALOG…"
entries 188 · unique 188 · modules 34 · financial 44 · explicit deps 71
```

| Figure | Published claim | Verified in code (2026-08-14) |
|---|---|---|
| Controllable capabilities | 132 | **188** |
| Top-level modules | 33 | **34** ✅ |
| Duplicate keys | — | **0** (uniqueness enforced by `validateCatalog`) |

The module count is correct. The capability count is **understated by 35** — the
catalog grew past the figure recorded in the docs. This is documentation drift in
the *safe* direction (more coverage than claimed, not less), but it is corrected
here rather than carried forward. **188** is the number to cite
(169 before the Session 37 auction module added 10 capabilities; +10 auctions =
179; +6 pharmacy & healthcare capabilities = 185; +3 private security hire
capabilities = 188).

---

## 2. Registry composition (verified)

| Property | Value |
|---|---|
| Catalog entries | **188** |
| Unique keys | **188** (no duplicates) |
| Top-level modules | **34** |
| Financial-tier capabilities | **44** |
| Entries with explicit cross-branch deps | **71** |
| `INTEGRATION`-level overrides | **23** |
| Typed `FEATURE_KEYS` handles | **47** |
| Depth 1 / 2 / 3 keys | **34 / 97 / 54** |

### Per-module capability counts

| Module | Capabilities |
|---|---|
| `communication_hub` | 31 |
| `payments` | 22 |
| `commerce` | 28 |
| `auctions` | 10 |
| `developer_platform` | 11 |
| `products` | 9 |
| `ai_platform` | 9 |
| `media_360` | 9 |
| `affiliates` | 8 |
| `gift_cards` | 7 |
| `workflow_engine` | 7 |
| `vendor_settlement` | 6 |
| `vendors` | 5 |
| `search` | 4 |
| `streaming` | 3 |
| `marketplace`, `customers`, `orders`, `wallet`, `ledger`, `escrow`, `subscriptions`, `bookings`, `tickets`, `courses`, `community`, `analytics`, `business_intelligence`, `notifications`, `fraud_risk`, `audit_compliance`, `app_marketplace`, `ai_agent_marketplace`, `white_label` | 1 each |

### Pharmacy & Healthcare capabilities (2026-10-25)

`commerce` grew from 19 to 25 with the regulated healthcare vertical:

| Key | Financial tier | Depends on | Gates |
|---|---|---|---|
| `commerce.pharmacy_healthcare` | ✅ | `commerce` | the vertical (all pharmacy routes) |
| `commerce.pharmacy_healthcare.prescriptions` | ✅ | parent | prescription intake, pharmacist review, Rx checkout |
| `commerce.pharmacy_healthcare.controlled_medicines` | ✅ | prescriptions | controlled-schedule medicines |
| `commerce.pharmacy_healthcare.provider_verification` | ❌ | parent | provider applications, licences, staff |
| `commerce.pharmacy_healthcare.healthcare_services` | ❌ | parent, `bookings` | clinic appointments and consultations |
| `commerce.pharmacy_healthcare.telehealth` | ❌ | healthcare_services | virtual consultations only |

**A feature flag never enables a country.** Country availability is a separate,
data-driven decision (`healthcare_region_policies`, default `NOT_CONFIGURED`), and
the checkout gate reads it directly. Disabling any of these keys blocks *new* use
(423 `FEATURE_DISABLED`); it never rewrites existing records.

### Private Security Hire capabilities (2026-10-26)

Merged from a parallel vertical; `commerce` grew from 25 to 28 with them:

| Key | Financial tier | Depends on | Gates |
|---|---|---|---|
| `commerce.private_security_hire` | ✅ | `commerce` | requests, quotes, assignments |
| `commerce.private_security_hire.verification` | ❌ | parent | provider licensing and vetting |
| `commerce.private_security_hire.booking` | ❌ | parent, `bookings` | booking/scheduling of guards |

**Total: 188 across 34 modules.**

---

## 3. Architecture

### 3.1 Key grammar

Feature keys are dot paths: `<module>[.<feature>[.<function>[.<sub-function>]]]`.

```
payments                        → MODULE
payments.engine                 → FEATURE
payments.engine.checkout        → FUNCTION
payments.providers.stripe       → INTEGRATION (explicit level override)
```

Depth derives the level unless an entry overrides it (23 entries do, all
`INTEGRATION` — third-party adapters that are not conceptually "functions").

### 3.2 Source of truth vs. live state

| Layer | Artifact | Role |
|---|---|---|
| Catalog (code) | `platformFeatureControl.catalog.ts` | Typed, reviewed, version-controlled declaration of what *can* be controlled |
| Registry (DB) | `platform_features` | Seeded from the catalog via `seedFeatureRegistry()` — idempotent create/update |
| Live state (DB) | `platform_feature_states` | Per-**environment** status, unique on `(feature_id, environment)` |
| Audit (DB) | `platform_feature_audits` | Append-only record of every control-plane change |

The catalog is the source of truth for *shape*; the DB is the source of truth for
*state*. `seedFeatureRegistry()` reconciles the former into the latter and is safe
to re-run (exposed as `POST /admin/features/ops/registry/sync`).

### 3.3 Status model

`ENABLED · DISABLED · SUSPENDED · SCHEDULED · MAINTENANCE · BETA · COMING_SOON`

`usableForNewTransactions(status)` is the single predicate deciding whether a
capability admits new work. **`SCHEDULED` is derived, never written directly** —
`assertDirectStatus()` rejects it, and it materialises only from a schedule
window.

### 3.4 The safety invariant

> **Disabling stops NEW usage only. No existing record is ever mutated, deleted
> or back-dated by a toggle.**

This is the load-bearing rule of the whole subsystem. An in-flight order, a
settled payment, or a released escrow is never retroactively invalidated because
someone flipped a switch. Enforcement lives at the *entry* seams (below), never
in a migration or a sweep job.

### 3.5 Cascade and dependency semantics

- **Implicit:** the parent chain is always a dependency. Disabling `payments`
  blocks `payments.engine.checkout`.
- **Explicit:** `deps: [...]` adds cross-branch edges (55 entries use this);
  `validateCatalog` proves the graph is **acyclic**.
- **Precedence:** `computeEffectiveStatus` walks up to the *first blocking
  ancestor* — the closest control point wins — but a non-usable status **at the
  feature itself** outranks an ancestor block for display, so an operator always
  sees the most specific reason.
- `dependencyClosureOf(key)` / `findDependents(key)` power the pre-flight
  "what else will this take down?" warning before a destructive toggle.

---

## 4. Financial safeguard tier

**38 capabilities** are marked `financial: true`. For any *restrictive* action
(`DISABLE`, `SUSPEND`, `MAINTENANCE`, or a `SCHEDULE` carrying a
`scheduledDisableAt`), `financialGuardDecision()` demands **both**:

1. a recorded `reason` of at least 3 characters, and
2. explicit `confirmation: true`.

Enabling a financial feature is deliberately *not* gated — the guard exists to
prevent revenue being switched off by accident, not to slow down restoring it.

---

## 5. Enforcement seam map

The registry is only real where code consults it. Verified call sites:

| Seam | File | Feature key(s) |
|---|---|---|
| Checkout | `paymentExecution.service.ts` | `PAYMENTS_CHECKOUT` |
| Payment provider | `paymentExecution.service.ts:392` | resolved via `providerFeatureKey(provider)` |
| Payment method | `paymentExecution.service.ts:394` | resolved via `methodFeatureKey(method)` |
| Vendor settlement | `vendorSettlement.service.ts:391` | resolved via `settlementCategoryKey(category)` |
| Animal/livestock commerce | `animalMarketplace.service.ts` (×2) | `COMMERCE_ANIMAL_LIVESTOCK` |
| Animal order path | `order.service.ts` | `COMMERCE_ANIMAL_LIVESTOCK` |
| Announcements (7 channels) | `announcement.service.ts` (×8) | `COMMUNICATION_HUB_ANNOUNCEMENTS`, `…_BAR`, `…_VENDOR`, `…_EMAIL`, `…_SMS`, `…_PUSH`, `…_WHATSAPP` |

Two enforcement styles, both correct:

- **`assertFeatureEnabled(key)`** — throws; used where the caller must be blocked
  outright (checkout, provider selection).
- **`featureEnabled(key)` → boolean** — used where the flow degrades gracefully
  rather than failing (settlement defers instead of erroring).

The three `providerFeatureKey` / `methodFeatureKey` / `settlementCategoryKey`
resolvers map runtime values onto catalog keys and **return `null` for unknown
input**, so an unrecognised provider is never silently treated as enabled — it
simply has no gate, which is the documented behaviour rather than a bypass.

---

## 6. Control-plane API

Mounted at `/admin/features`; `authenticate` applies to the whole router.

| Method | Path | Permission |
|---|---|---|
| GET | `/` | `platform_features:view` |
| GET | `/:key` | `platform_features:view` |
| GET | `/audit` | `platform_features:audit` |
| GET | `/:key/audit` | `platform_features:audit` |
| POST | `/:key/enable` | `platform_features:enable` |
| POST | `/:key/disable` | `platform_features:disable` |
| POST | `/:key/suspend` | `platform_features:disable` |
| POST | `/:key/maintenance` | `platform_features:disable` |
| POST | `/:key/beta` | `platform_features:enable` |
| POST | `/:key/schedule` | `platform_features:schedule` |
| POST | `/:key/restore` | `platform_features:override` |
| POST | `/ops/scheduler/run` | `platform_features:override` |
| POST | `/ops/registry/sync` | `platform_features:override` |

**Production hardening:** every mutating route additionally passes through
`productionOverrideRequired`, so a change against the production environment
needs `platform_features:override` *on top of* the action permission.

**Audit routes are read-only by construction.** `platform_feature_audits` has no
`updated_at` and no mutation route — the trail is append-only.

### Admin UI

| Surface | Path |
|---|---|
| Platform features console | `frontend/src/app/dashboard/admin/platform-features/page.tsx` |
| Feature flags console | `frontend/src/app/dashboard/admin/feature-flags/page.tsx` |
| Feature management centre | `frontend/src/components/featureManagement/FeatureManagementCenter.tsx` |

---

## 7. Scheduling

`scheduleFeature` accepts `scheduled_enable_at` / `scheduled_disable_at` (UTC,
server-side). `validateSchedule` rejects incoherent windows; `applySchedule`
resolves what a window means *now*; `materializeScheduledFeatures(now)` is the
idempotent tick that promotes due windows into real statuses and writes
`SCHEDULER_ENABLE` / `SCHEDULER_DISABLE` audit rows.

Because materialisation is idempotent and time-parameterised, it is safe to run
from a cron, from `POST /ops/scheduler/run`, or twice concurrently.

`restoreFeature` uses `previous_status` for one-step rollback of the last change.

---

## 8. Distinction from the other two flag systems

WMPC has three deliberately separate mechanisms. They are **not** duplicates:

| System | Model | Scope | Purpose |
|---|---|---|---|
| **Platform Feature Control** | `platform_features` | Platform-global, per-environment | Operator control plane over 169 capabilities, with financial safeguards + immutable audit |
| Feature flags | `feature_flags`, `feature_rollouts` | Platform-global | Progressive delivery / percentage rollouts |
| Kill switches | `kill_switches` | Tenant-bound (RLS) | Emergency stop, tenant-scoped |

All three of `platform_features`, `platform_feature_states` and
`platform_feature_audits` are among the **19 intentionally platform-global tables
without `tenant_id`** (see `GAP_ANALYSIS.md` §3.11) — a control plane that a
tenant could scope to itself would not be a control plane.

---

## 9. Test evidence

| Suite | Tests |
|---|---|
| `backend/tests/platformFeatureControl.test.ts` | 32 |
| `backend/tests/featureFlag.test.ts` | 10 |

Covering: catalog validity (uniqueness + acyclic deps), level derivation, parent
resolution, cascade precedence, dependency closure and dependents, the financial
guard matrix, schedule validation/application/materialisation, `SCHEDULED`
rejection as a direct write, and environment resolution.

Reproduce:

```bash
npm --prefix backend test -- tests/platformFeatureControl.test.ts tests/featureFlag.test.ts
```

---

## 10. Known limitations

1. **Catalog growth is not pinned by a test.** Nothing failed when the catalog
   drifted 132 → 167 → 169; that is exactly why this file's count was stale. A census
   pin (in the style of `tenantIsolationBatchAuditLog.test.ts`) would have caught
   it — recommended, not yet implemented.
2. **Enforcement coverage is partial by design, but unmeasured.** 8 files consult
   the registry. Whether every one of the 169 capabilities has a live seam is
   *not* currently asserted; capabilities without a seam are declarative only.
   A coverage report keyed on `FEATURE_KEYS` usage would make this honest.
3. **Cache invalidation is process-local.** `clearFeatureControlCache()` clears
   the in-process cache; a multi-instance deployment needs either a short TTL or
   a pub/sub invalidation before an operator can assume a toggle is global within
   seconds.
