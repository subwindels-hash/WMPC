# Digital Product Licensing, Activation, Support & Lifecycle — Architecture Review

**Status:** DELIVERABLE 1 of 15 (§22) — for review. **No implementation code written yet.**
**Date:** 2026-12-12 · Branch `arena/b2ca04ca-wmpc` @ `1934643`
**Specification:** Master Development Specification — Centralized Digital Product Licensing (§1–23)

---

## 1. Executive summary

The specification describes a complete licensing ecosystem. **A working subset already exists in the
codebase**, including a license table, a purchase→license issuance hook wired into every payment path,
and per-user digital access with download caps. The task is therefore a **controlled extension and
hardening of an existing subsystem**, not a greenfield build.

Three findings change the shape of the work and must be accepted or overruled before build:

| # | Finding | Consequence |
|---|---|---|
| **F1** | The repository is under an enforced **feature freeze** (`FEATURE_FREEZE_ACTIVE`). This spec needs **13 new models** (+ possibly 2 enums, + new routes/services/pages). | **Implementation cannot start** until the freeze owner approves a baseline exception. This document is the review artefact for that decision. |
| **F2** | **No migration path for existing plaintext license keys.** `LicenseKey.key` is stored in plaintext. Spec §2 requires hashed storage. | We cannot hash retroactively. This needs a **product decision** (§11, DEC-1). |
| **F3** | **No SMTP transport is provisioned** (established in the previous merge). | Spec §18 (notifications) is code-complete but **inert** until a transport exists. Same blocker as email verification. |

---

## 2. Audit — what already exists (§21 items 1–10)

### 2.1 Models (verified in `backend/prisma/domains/`)

| Existing model | Fields that matter here | Gap vs spec |
|---|---|---|
| `DigitalProduct` | `product_id` (1:1), `file_url`, `version`, `license_enabled`, `license_format`, `expiry_days`, `max_downloads`, `download_count` | No license type, activation limit, support period, update period |
| `DigitalAccess` | `user_id`, `digital_product_id`, `granted_by_order_id`, `downloads_used`, `expires_at`, `license_key` (snapshot), `revoked` | No activation tracking, no support/update entitlement |
| `LicenseKey` | `digital_product_id`, `key` **plaintext**, `status` (`AVAILABLE`\|`ASSIGNED`\|`REVOKED`), `assigned_to_user_id` | No hash, no order link, no activations, no lifecycle dates |
| `Product` | `ProductType.DIGITAL`, `digital_product` relation, `vendor_id` | — (reuse as-is) |
| `Order` / `OrderItem` | transaction linkage | — (reuse as-is) |
| `SupportTicket` | `user_id`, `subject`, `description`, `status`, `priority` | No product/order/license/entitlement linkage |
| `AuditLog` | `user_id`, `role`, `action_type`, `entity_type`, `entity_id`, `metadata`, `ip`, `device` | — (reuse for every license mutation) |
| `ApiKey` | `key_hash`, `key_prefix`, `scopes[]`, `environment` (SANDBOX/PRODUCTION) | — (reuse for the verification API) |
| `UserSubscription` / `SubscriptionPlan` | full billing cycles + invoices | — (reuse for subscription licenses) |

### 2.2 Purchase → issuance is **already wired**

`grantAccessForOrder(orderId)` is called from **four** payment paths:

- `controllers/order.controller.ts:122`
- `services/paymentGateway.service.ts:610`
- `services/auction.service.ts:1865`
- `services/checkoutEntitlement.service.ts:267`

This is the single most important finding for the build: **the correct seam already exists**. New
licensing logic attaches here rather than creating a parallel issuance path.

### 2.3 Reusable platform infrastructure

| Concern | Reuse |
|---|---|
| Tenant isolation | `withTenantId` / `withTenantContext`, `*PlatformContext()` / `*UserContext()` doctrine (all 856 RLS tables) |
| Auth / RBAC | existing `authenticate` + `requireRoles`, portal enforcement |
| API authentication | `ApiKey` + `developerApiAuth.middleware.ts` + `rateLimit.middleware.ts` |
| Notifications | `notification.service.ts`, `emailTemplate.service.ts`, `notification.worker.ts` |
| Payments / refunds | existing `refund.service.ts` (`GATEWAY_REFUND_REQUIRED` posture) |
| Subscriptions | `subscription.service.ts` (`subscribe`, cycles, invoices) |
| Audit | centralized `recordAdminAudit` helper |
| Generated surface | OpenAPI (`openapi:check`), GraphQL, SDKs, capability matrix — all drift-guarded |

### 2.4 What genuinely does **not** exist

- Activation / domain registration engine (spec §4) — **nothing**
- Support and update **entitlement** records with independent expiries (§7, §8) — **nothing**
- License lifecycle states beyond three (§5, §12) — insufficient
- License plans / per-type activation limits (§3) — **nothing**
- Public versioned verification API (§9) — **nothing**
- License management dashboards — customer/seller/admin (§5, §6, §14) — **nothing**
- Licensing-specific notification triggers (§18) — **nothing**

---

## 3. The five engines → concrete mapping

Spec's five-component recommendation, mapped onto real modules. Each is a **new service file**,
which is a freeze-measured metric (`backendServices`).

| Engine | Module (proposed) | Reuses |
|---|---|---|
| License Generator | extend `digitalProduct.service.ts` | `generateLicenseKey`, `grantAccessForOrder` |
| License Verification Server | `digitalLicense.service.ts` | `ApiKey`, rate limiting |
| Activation Manager | `licenseActivation.service.ts` | tenant context, `AuditLog` |
| Entitlement Manager | `licenseEntitlement.service.ts` | `SupportTicket` |
| License Lifecycle Manager | `licenseLifecycle.service.ts` | `subscription.service`, `refund.service` |

**Design rule carried from the spec and enforced in the plan:** license validity, technical support
period and update entitlement are **three independent expiries**. Example 2 in the spec (perpetual
license, 12-month support/updates) is the acceptance test for this separation.

---

## 4. Proposed database design (§16)

**13 new models.** Names follow the existing `@@map` snake_case convention. All carry `tenant_id`
+ `@@index([tenant_id])` and join the RLS doctrine (ENABLE at birth, FORCE per cutover plan).

```prisma
// ── 1. Seller-defined licensing policy, one per licensed product ──────────
model ProductLicensePlan {
  id                     Int      @id @default(autoincrement())
  tenant_id              Int?
  digital_product_id     Int      @map("digital_product_id")
  name                   String                       // "Single Site", "Developer"…
  license_type           LicenseType                  // see enum below
  activation_limit       Int?                        // null = unlimited / seller-defined
  validity_days          Int?                        // null = perpetual (lifetime)
  support_days           Int?                        // independent of validity
  update_days            Int?                        // independent of validity
  is_subscription        Boolean  @default(false) @map("is_subscription")
  price                  Decimal  @db.Decimal(14,2)
  renewal_price          Decimal? @map("renewal_price") @db.Decimal(14,2)
  upgrade_to_plan_id     Int?     @map("upgrade_to_plan_id")
  additional_activation_price Decimal? @map("additional_activation_price") @db.Decimal(14,2)
  is_active              Boolean  @default(true) @map("is_active")
  created_at             DateTime @default(now()) @map("created_at")
  updated_at             DateTime @updatedAt @map("updated_at")
  // relations: digital_product, licenses[], activations via license
  @@index([digital_product_id])
  @@index([tenant_id])
  @@map("product_license_plans")
}

// ── 2. The issued license (the central record) ────────────────────────────
model ProductLicense {
  id                  Int      @id @default(autoincrement())
  tenant_id           Int?
  license_plan_id     Int      @map("license_plan_id")
  digital_product_id  Int      @map("digital_product_id")
  customer_id         Int      @map("customer_id")
  seller_id           Int      @map("seller_id")
  order_id            Int?     @map("order_id")
  key_hash            String   @unique @map("key_hash")   // SEE DEC-1
  key_prefix          String   @map("key_prefix")         // display/search hint only
  status              LicenseStatus @default(PENDING_ACTIVATION)
  activation_limit    Int?     @map("activation_limit")   // snapshotted at issue
  purchased_at        DateTime @map("purchased_at")
  issued_at           DateTime @default(now()) @map("issued_at")
  validity_expires_at DateTime? @map("validity_expires_at")  // null = perpetual
  support_expires_at  DateTime? @map("support_expires_at")   // INDEPENDENT
  update_expires_at   DateTime? @map("update_expires_at")    // INDEPENDENT
  suspended_reason    String?  @map("suspended_reason")
  revoked_reason      String?  @map("revoked_reason")
  created_at          DateTime @default(now()) @map("created_at")
  updated_at          DateTime @updatedAt @map("updated_at")
  // relations: plan, activations[], renewals[], upgrades[], auditLogs[]
  @@index([customer_id, status])
  @@index([seller_id])
  @@index([order_id])
  @@index([validity_expires_at])
  @@index([support_expires_at])
  @@index([tenant_id])
  @@map("product_licenses")
}

// ── 3. A registered website / installation ───────────────────────────────
model LicenseActivation {
  id                Int      @id @default(autoincrement())
  tenant_id         Int?
  license_id        Int      @map("license_id")
  domain            String                        // normalised host
  environment       String   @default("PRODUCTION") // PRODUCTION|STAGING|DEVELOPMENT|LOCALHOST
  installation_id   String?  @map("installation_id") // client-generated opaque id
  ip_address        String?  @map("ip_address")
  user_agent        String?  @map("user_agent")
  status            String   @default("ACTIVE")   // ACTIVE|DEACTIVATED
  activated_at      DateTime @default(now()) @map("activated_at")
  deactivated_at    DateTime? @map("deactivated_at")
  @@unique([license_id, domain, environment])     // no duplicate live registration
  @@index([license_id, status])
  @@index([tenant_id])
  @@map("license_activations")
}

// ── 4. Support entitlement (independent of license validity) ─────────────
model ProductSupportEntitlement {
  id            Int      @id @default(autoincrement())
  tenant_id     Int?
  license_id    Int      @unique @map("license_id")
  customer_id   Int      @map("customer_id")
  seller_id     Int      @map("seller_id")
  product_id    Int      @map("product_id")
  order_id      Int?     @map("order_id")
  starts_at     DateTime @map("starts_at")
  expires_at    DateTime? @map("expires_at")   // null = lifetime support
  status        String   @default("ACTIVE")    // ACTIVE|EXPIRED|EXTENDED
  created_at    DateTime @default(now()) @map("created_at")
  updated_at    DateTime @updatedAt @map("updated_at")
  @@index([customer_id, status])
  @@index([expires_at])
  @@index([tenant_id])
  @@map("product_support_entitlements")
}

// ── 5. Update entitlement (independent again) ────────────────────────────
model ProductUpdateEntitlement {
  id          Int      @id @default(autoincrement())
  tenant_id   Int?
  license_id  Int      @unique @map("license_id")
  starts_at   DateTime @map("starts_at")
  expires_at  DateTime? @map("expires_at")
  status      String   @default("ACTIVE")
  @@index([expires_at])
  @@index([tenant_id])
  @@map("product_update_entitlements")
}

// ── 6. Published software versions ───────────────────────────────────────
model ProductVersion {
  id                 Int      @id @default(autoincrement())
  tenant_id          Int?
  digital_product_id Int      @map("digital_product_id")
  version            String
  release_notes      String?  @db.Text @map("release_notes")
  minimum_version    String?  @map("minimum_version")
  is_security_release Boolean @default(false) @map("is_security_release")
  file_url           String   @map("file_url")
  released_at        DateTime @default(now()) @map("released_at")
  @@unique([digital_product_id, version])
  @@index([tenant_id])
  @@map("product_versions")
}

// ── 7. Secure download audit ─────────────────────────────────────────────
model ProductDownloadRecord {
  id                 Int      @id @default(autoincrement())
  tenant_id          Int?
  digital_product_id Int      @map("digital_product_id")
  user_id            Int      @map("user_id")
  license_id         Int?     @map("license_id")
  product_version_id Int?     @map("product_version_id")
  ip_address         String?  @map("ip_address")
  created_at         DateTime @default(now()) @map("created_at")
  @@index([user_id])
  @@index([license_id])
  @@index([tenant_id])
  @@map("product_download_records")
}

// ── 8. Renewals ──────────────────────────────────────────────────────────
model LicenseRenewal {
  id          Int      @id @default(autoincrement())
  tenant_id   Int?
  license_id  Int      @map("license_id")
  kind        String                  // LICENSE|SUPPORT|UPDATE
  period_days Int      @map("period_days")
  amount      Decimal  @db.Decimal(14,2)
  order_id    Int?     @map("order_id")
  new_expires_at DateTime @map("new_expires_at")
  created_at  DateTime @default(now()) @map("created_at")
  @@index([license_id])
  @@index([tenant_id])
  @@map("license_renewals")
}

// ── 9. Upgrades ──────────────────────────────────────────────────────────
model LicenseUpgrade {
  id                Int      @id @default(autoincrement())
  tenant_id         Int?
  license_id        Int      @map("license_id")
  from_plan_id      Int      @map("from_plan_id")
  to_plan_id        Int      @map("to_plan_id")
  amount_paid       Decimal  @map("amount_paid") @db.Decimal(14,2)
  new_activation_limit Int?  @map("new_activation_limit")
  order_id          Int?     @map("order_id")
  created_at        DateTime @default(now()) @map("created_at")
  @@index([license_id])
  @@index([tenant_id])
  @@map("license_upgrades")
}

// ── 10. Verification/activation attempt log (fraud + replay) ─────────────
model LicenseVerificationLog {
  id            Int      @id @default(autoincrement())
  tenant_id     Int?
  license_id    Int?     @map("license_id")
  key_prefix    String?  @map("key_prefix")
  outcome       String                  // VALID|INVALID|LIMIT_EXCEEDED|SUSPENDED|EXPIRED…
  domain        String?
  ip_address    String?  @map("ip_address")
  api_key_id    Int?     @map("api_key_id")
  created_at    DateTime @default(now()) @map("created_at")
  @@index([license_id])
  @@index([outcome])
  @@index([tenant_id])
  @@map("license_verification_logs")
}

// ── 11–13. Supporting records ────────────────────────────────────────────
model LicenseRevocation {   // distinct from status for audit completeness (§16)
  id Int @id @default(autoincrement())
  tenant_id Int?
  license_id Int @map("license_id")
  revoked_by Int @map("revoked_by")
  reason String @db.Text
  created_at DateTime @default(now()) @map("created_at")
  @@index([license_id]) @@index([tenant_id]) @@map("license_revocations")
}

model SupportPlan {         // seller-configured support offering (§7)
  id Int @id @default(autoincrement())
  tenant_id Int?
  digital_product_id Int @map("digital_product_id")
  name String
  duration_days Int? @map("duration_days")   // null = lifetime
  price Decimal @db.Decimal(14,2)
  is_active Boolean @default(true) @map("is_active")
  created_at DateTime @default(now()) @map("created_at")
  @@index([digital_product_id]) @@index([tenant_id]) @@map("support_plans")
}

model ProductVersionDownloadPermission { // per-version entitlement gate (§8)
  id Int @id @default(autoincrement())
  tenant_id Int?
  product_version_id Int @map("product_version_id")
  requires_active_update_entitlement Boolean @default(true) @map("requires_active_update_entitlement")
  @@index([tenant_id]) @@map("product_version_download_permissions")
}
```

**Two enums** (freeze-measured):

```prisma
enum LicenseType { SINGLE_SITE MULTI_SITE DEVELOPER EXTENDED ENTERPRISE UNLIMITED SUBSCRIPTION LIFETIME }

enum LicenseStatus {
  PENDING_ACTIVATION ACTIVE INACTIVE EXPIRED SUSPENDED REVOKED PENDING_RENEWAL
}
```

> `LicenseKeyStatus` (existing, 3 values) stays untouched for the legacy `LicenseKey` table.

---

## 5. API specification (§9)

Versioned under `/api/v1/licenses`, all responses shaped `{ success, data | error: { code, message } }`.

### 5.1 Public verification API (machine-authenticated, `ApiKey` + rate limit)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/licenses/verify` | Validate key → status, product, entitlements |
| `POST` | `/licenses/activate` | Register a domain / installation |
| `POST` | `/licenses/deactivate` | Release an activation |
| `GET` | `/licenses/:prefix/entitlements` | Support + update entitlement status |
| `POST` | `/licenses/updates/check` | Is an update available **and** permitted? |

Every request: `X-API-Key`, idempotency key, structured error codes, logged to
`LicenseVerificationLog`. **All decisions server-side** (spec §13).

### 5.2 Customer API (session auth)

`GET /my/licenses` · `GET /my/licenses/:id` · `POST /my/licenses/:id/activate` ·
`POST /my/licenses/:id/activations/:aid/deactivate` · `POST /my/licenses/:id/renew` ·
`POST /my/licenses/:id/upgrade` · `POST /my/licenses/:id/support/renew` ·
`GET /my/licenses/:id/documents`

### 5.3 Seller API (RBAC `VENDOR`, scoped to own products)

`GET /vendor/licenses` · `GET /vendor/licenses/:id` · `POST /vendor/licenses/:id/suspend` ·
`POST /vendor/licenses/:id/revoke` · `POST /vendor/licenses/:id/reinstate` ·
`GET /vendor/licenses/plans` · `POST /vendor/licenses/plans` · `PATCH /vendor/licenses/plans/:id` ·
`GET /vendor/licenses/analytics`

**Enforced:** seller isolation — a vendor may only touch licenses whose `seller_id` matches their
own. Verified by a negative test (spec §20, cross-seller access).

### 5.4 Admin API (RBAC `ADMIN`/`SUPER_ADMIN`)

`GET /admin/licenses` · `GET /admin/licenses/stats` · `POST /admin/licenses/:id/revoke` ·
`POST /admin/licenses/:id/reinstate` · `GET /admin/licenses/audit` · `GET /admin/licenses/reports`

Every admin mutation writes an `AuditLog` row with admin id, timestamp, reason, affected records.

**Surface cost:** ≈ 30 paths / ≈ 34 operations → needs a registered freeze exception.

---

## 6. Migration plan (§22 item 3)

Strictly **additive**; no destructive change to any existing table.

| Step | Action | Reversible |
|---|---|---|
| M1 | Create 13 tables + 2 enums via `prisma migrate` | Yes — `DROP TABLE` rollback |
| M2 | Backfill `ProductLicense` from existing `LicenseKey` rows where `status = ASSIGNED`, deriving customer/seller/product from `DigitalAccess` + `DigitalProduct` | Yes — new tables only |
| M3 | Backfill `ProductSupportEntitlement` / `ProductUpdateEntitlement` from `DigitalProduct.expiry_days` for legacy rows (flagged `backfilled = true` at the audit level) | Yes |
| M4 | Leave `LicenseKey`, `DigitalAccess`, `DigitalProduct` **in place and functional** | Yes |
| M5 | Dual-read: new code reads `ProductLicense`, falls back to `LicenseKey` until M2 verified | Yes |
| M6 | Retire legacy read path in a **later** release, after evidence | Deferred |

**Baseline regenerated** (`db:migrate:baseline`) — the repo requires it and it will show a large
diff (expected; it is generated).

---

## 7. Customer / seller / admin dashboard specs (§22 items 6–8)

| Surface | Route (new pages, freeze-measured) | Core content |
|---|---|---|
| Customer | `/dashboard/digital-products/licenses` | All licenses, statuses, activations, entitlements, copy key, renew/upgrade, docs, open ticket |
| Seller | `/dashboard/vendor/licenses` | Issue list, plans CRUD, activations/domains, failed attempts, suspend/revoke, revenue |
| Seller | `/dashboard/vendor/licenses/plans` | Plan builder (type, limit, validity/support/update days, pricing) |
| Admin | `/dashboard/admin/licenses` | Platform stats, search, inspect, revoke, disputes, audit, reports |

**≈ 4 new pages.** Status vocabulary exactly as spec §5: Active, Inactive, Expired, Suspended,
Revoked, Pending Activation, Pending Renewal.

---

## 8. Security architecture (§13) — how each requirement is met

| Requirement | Mechanism |
|---|---|
| Secure generation | `crypto.randomBytes` (existing `generateLicenseKey`); upgrade to 32-char grouped format `WIND-XXXX-…` |
| Hashed storage | `key_hash` = bcrypt/sha256 — **see DEC-1** |
| API auth | `ApiKey.key_hash` + `developerApiAuth.middleware` + environment separation |
| Rate limiting | existing `rateLimit.middleware` per key + per IP |
| Replay protection | idempotency keys on activate/deactivate; `@@unique` on live activation |
| Duplicate activation prevention | `@@unique([license_id, domain, environment])` + conditional `updateMany` claim |
| Tenant isolation | `tenant_id` + `*PlatformContext`/`*UserContext` on every read path |
| Seller isolation | `seller_id` filter enforced in service, not controller |
| No client-side trust | every decision server-side; no key validated in frontend |
| Concurrency | activation count claimed inside a transaction with conditional update |
| Suspicious patterns | `LicenseVerificationLog` outcome aggregation → fraud engine |

---

## 9. Test plan (§20) mapped to real infrastructure

DB-backed suites gated by `WMPC_RUN_DB_TESTS=1` against disposable PostgreSQL, following
`tests/emailVerification.db.test.ts` (6/6 green precedent).

| Suite | Cases from spec §20 |
|---|---|
| `licenseGeneration.db.test.ts` | success, failed payment, duplicate webhook, duplicate prevention, correct assignments |
| `licenseActivation.db.test.ts` | success, invalid key, wrong product, unauthorized customer, 2nd-domain reject, multi-site, limit enforcement, deactivate/reactivate, **concurrent** |
| `licenseLifecycle.db.test.ts` | expired, revoked, suspended, reinstated, renewal, upgrade, refund, chargeback |
| `licenseSupport.db.test.ts` | auto-entitlement, correct expiry, expired rejection, renewal, extension, unauthorized access, ticket ownership |
| `licenseUpdates.db.test.ts` | version publication, entitlement verification, expired entitlement, unauthorized download, version history |
| `licenseSecurity.db.test.ts` | cross-seller, cross-customer, cross-tenant, credential protection, rate limit, audit integrity, concurrency |
| `licenseIndependence.db.test.ts` | **spec Example 2**: perpetual license + 12-month support/updates expire independently |

---

## 10. Performance & scalability (§17)

- Indexes listed in §4 cover the hot paths (`customer_id,status`, `key_hash` unique, `expires_at`).
- License lookups by key are a single unique-index hit — no scan.
- Entitlement expiry is **derived** (compare `expires_at` vs now), not a cron mutation, so reads are
  cheap and there is no clock-drift window.
- Expiry **notifications** go through the queue (`notification.worker`) rather than inline.
- Reported numbers (**§22 item 13 / §23**) are **not yet produced** — they need a real load test,
  which this environment cannot run credibly (2 vCPU, 4 GB). Stated as a gap, not a claim.

---

## 11. Open decisions — need an owner

| ID | Question | Recommendation | Why it blocks |
|---|---|---|---|
| **DEC-1** | Hash existing plaintext `LicenseKey.key` values? | **Do not hash retroactively.** Migrate legacy keys into `ProductLicense` with `key_hash` computed *from the stored plaintext during backfill* (one-time, inside the migration), then stop storing plaintext for **new** keys. Requires a one-time read of existing plaintext. | Without a decision, §2's "store as hashes" cannot be satisfied for legacy rows |
| **DEC-2** | Approve the feature-freeze exception? | Register `approvedExceptions` for +13 models, +2 enums, +5 services, +1 route module, ~30 paths, ~34 ops, +4 pages — with this document as the ticket | **Implementation is frozen without it** |
| **DEC-3** | Scope: all of §1–23 in one release, or phased? | **Phased** (§13) — a single PR cannot honestly ship this at production quality | Determines what "done" means per PR |
| **DEC-4** | `localhost`/staging activations count against limits? | Count them, but flag `environment`; sellers choose via policy (spec §4 allows either) | Changes activation-limit semantics |

---

## 12. Honest effort estimate

| Phase | Content | Estimate |
|---|---|---|
| P1 | Schema + migration + backfill + plans config | 2–3 PRs |
| P2 | Generator + activation engine + verification API | 3–4 PRs |
| P3 | Entitlements (support/update) + versions + secure download | 2–3 PRs |
| P4 | Lifecycle: renew/upgrade/revoke/suspend | 2–3 PRs |
| P5 | Customer/seller/admin dashboards | 3–4 PRs |
| P6 | Notifications + analytics + reports | 2 PRs |
| P7 | Full test matrix (§9 above) + load evidence | 2–3 PRs |

**~16–22 focused PRs.** Each must pass `freeze:check`, `openapi:check`, `db:migrate:baseline:check`,
`docs:check`, `security:check` and its own DB-backed suite.

This is **not** deliverable in one agent session as a production-grade system. A single-session sprint
would produce exactly what the spec forbids: "a collection of disconnected APIs" that no test proves.

---

## 13. Recommended phasing

1. **P1 first, alone.** Get the schema + backfill reviewed and merged, with zero behaviour change to
   the existing purchase path.
2. **P2 activation engine next** — it is the highest-risk, highest-value core (§4), and it is what the
   verification API depends on.
3. **Keep the existing `grantAccessForOrder` seam** and extend it; do not build a second issuance path.

---

## 14. Deliverables tracker (§22)

| # | Deliverable | Status |
|---|---|---|
| 1 | Architecture document | ✅ this file |
| 2 | ERD | ✅ §4 (model graph) — diagram version on request |
| 3 | Migration plan | ✅ §6 |
| 4 | API specifications | ✅ §5 |
| 5 | Lifecycle documentation | ✅ §3 + states in §4 |
| 6 | Customer dashboard spec | ✅ §7 |
| 7 | Seller dashboard spec | ✅ §7 |
| 8 | Admin dashboard spec | ✅ §7 |
| 9 | Security architecture | ✅ §8 |
| 10 | Tenant isolation report | ⏳ needs implementation to verify |
| 11 | Integration test results | ⏳ needs implementation |
| 12 | Concurrency test results | ⏳ needs implementation |
| 13 | Performance/scalability results | ⏳ cannot be produced credibly here (§10) |
| 14 | Deployment & rollback plan | ✅ §6 (rollback per migration step) |
| 15 | Operational monitoring docs | ⏳ P6 |

---

## 15. What I recommend next

**Approve or reject DEC-1 through DEC-4**, then green-light **P1 only**. On approval I will implement
the schema + migration + backfill with the legacy path untouched, the baseline regenerated, the freeze
exception registered, and a DB-backed test proving no change to existing purchase behaviour.
