# FORCE RLS Cutover Plan — `withTenantContext` Adoption Rollout

**Status**: phases 1–4 (all services) + 5a (jobs/queue/middleware/controllers) adopted 2026-08-12. **Phases 5b (runtime-role switch) and 6 (per-domain FORCE flips) EXECUTED 2026-08-14 on real PostgreSQL 17.10** — all **648/648** RLS tables flipped to FORCE (was 29), 20/20 two-tenant negative tests, 43/43 read-posture probes, 9/9 RFQ negative tests, 15/15 DR restore, plus a full rollback→re-apply rehearsal. Evidence: `docs/ops/force-rls-cutover-evidence-2026-08-14.md`.

> The flips are no longer untested. Executing them surfaced **five real defects**
> — two probes and the negative-test script were silently *downgrading* FORCE on
> foundation money-path tables (`provider_accounts`, `financial_domain_events`,
> `products`), one probe assertion could never pass, one probe broke on re-run,
> and `wallet-read-probe.mjs` was syntactically invalid so had never run at all.
> All fixed. **Provisioned-staging re-run with the real Prisma CLI remains the
> sign-off** — see §6 of the evidence document.
**Guardrail**: nothing in this document may be marked done without the repo's
certification trio (baseline:check + tsc + eslint + full vitest) green AND —
for any FORCE flip — staging PostgreSQL evidence attached.

## Why adoption precedes FORCE

All 645 tenant-bound tables have RLS **ENABLED, not FORCED**, and the runtime
services hold table-owner-equivalent access paths via the raw base Prisma
client — so policies do not constrain them yet. Enforcement only becomes real
when a write executes inside `withTenantContext(ctx, tx => …)` (which issues
`SET LOCAL app.tenant_id / app_user_id / app_platform_role / app_tenant_role /
app.service_identity` inside the transaction) and the connection role is the
restricted `wmpc_runtime` role. FORCE RLS additionally closes the owner-bypass
hole, so every remaining base-client writer must be migrated **first** or the
flip bricks that code path (denied writes) at deploy time.

## Mechanism (adopted pattern)

```ts
return withTenantContext(getServiceContext('<service.id>'), async (dbtx) => {
  const prisma = dbtx; // shadow: body text unchanged, but tx-scoped + GUC'd
  // ...original function body...
});
```

- `getServiceContext()` returns the request ALS context when present
  (normal API path), else a platform context tagged with the service identity
  (jobs / workers / webhooks — no ambient request context exists there).
- Nesting is safe: inner `withTenantContext` reuses the active tx (no new
  `SET LOCAL`, same transaction) — `verifyPayment → settleSuccessfulPayment →
  fundWallet` compose into ONE transaction.
- Legacy inner `prisma.$transaction(async (tx) => …)` inside adopted
  functions are converted to plain IIFEs on the already-scoped tx; a new
  base-client transaction inside an adopted function is a defect (pinned by
  `tests/tenantIsolationTenantContextAdoption.test.ts`).
- **Network calls (payment providers, etc.) must be hoisted BEFORE
  `withTenantContext`** — a PG transaction never spans provider latency
  (initializePayment / verifyPayment / handleWebhook are the reference).
- Side effects that claim post-commit semantics use `onPostCommit(...)`
  (wallet payout notify is the reference), not "run after an inner tx".

## Phase status

| Phase | Scope | Writers adopted | Status |
|---|---|---|---|
| 1 | Money path: `escrow.service` (5), `wallet.service` (7), `paymentGateway.service` (4) | 16 functions | ✅ 2026-08-12 — tests: `tenantIsolationTenantContextAdoption.test.ts` |
| 2 | Order/checkout core: `order.service` (4), `cartRecovery.service` (2), `refund.service` (6), `paymentIntentEngine.service` (15), `subscription.service` (8), `subscriptionCommerce.service` (2), `giftCardCheckout.service` (3) | 40 functions | ✅ 2026-08-12 — engine create-paths thread `input.tenantId` into the service context (ambient request context still wins); intentional exclusions pinned: `sweepAbandonedCarts` (batch loop — one giant tx would be a regression), `scheduleRenewal` (queue-only), in-tx helpers (`*InTx`) stay caller-scoped, `createPaymentIntentForOrder` is a pure delegator |
| 3 | Product/catalog (product 5, productApproval 2, productBrand 3, productInventory 2, productMedia 6, productPricing 3, productSeo 2, productTag 5), vendor (vendorSettlement 15, vendorSla 1, vendorStore 1, vendorSuccess 1), logistics (deliveryFramework 7, logisticsNetwork 5), commission (4) | 57 functions | ✅ 2026-08-12 — settlement create-paths thread `input.tenantId` overrides; `decrementOrderStock`/`restockOrder` in-tx helpers stay caller-scoped (pinned) |
| 4 | Remainder — all unadopted service writers swept (191 files incl. 8 array-form `$transaction([...])` batches rewritten to sequential in-tx statements, 4 `return prisma.$transaction(` shapes, whatsApp dynamic prisma rebinds removed); **0 base `prisma.$transaction(` sites remain in src/** | 755 net functions | ✅ 2026-08-12 — census pins: 870 wrappers / 212 adopted files; exclusions documented (`sweepAbandonedCarts` batch loop; `*InTx` helpers caller-scoped). **Runtime-role caveats**: jobs/workers/controllers/middleware direct writes remain on base client by explicit-not-yet-migrated design (queue workers + jobs carry no ALS; scheduled enforcement arrives with the `wmpc_runtime` role switch + service-identity rollout), and non-service layers (scripts/jobs) are catalogued for phase 5 |
| 5a | Adopt non-service writers: `escrowRelease.job` (4 spans: platform-scoped discovery read + per-escrow release/freeze txs under the row's tenant GUC, created rows tenant-stamped), `eventReminder.job` (3), `subscriptionRenewal.job` (5), `fraudScan.job` (5 — platform-scoped discovery reads; no direct writes), `notification.worker` (5), `rbac.middleware` (1), `security.controller` (1), `storefront.controller` (2), `animalMarketplace.controller` (1) | 27 spans / 9 files | ✅ 2026-08-12 — two context shapes: out-of-request (jobs/workers) use `getServiceContext('<id>', { platformRole: 'SUPER_ADMIN' })` for cross-tenant discovery reads and `{ tenantId: <row.tenant_id> }` per-row writer scopes (no ALS exists there); request-scoped (middleware/controllers) resolve the ambient ALS context with no overrides. Stray base clients removed from all 5 job/worker files (incl. the per-call `new PrismaClient()` in `animalMarketplace.getMyEligibility`); jobs/queue now hold ZERO module-level Prisma clients and zero unscoped DB calls; the remaining middleware base-client reads (`auth`, `rbac`, `windels.auth` user lookups; `tenant.middleware`/`windels.auth` tenant lookups — `tenants` is platform-global, never RLS-bound) are phase-6-adjacent per the phase 1–4 read posture. Guardrails pinned: cron loops stay per-row txs (never one giant tx), `notify`/`scheduleRenewal`/email/SMS never inside a PG tx. Read-paths of request-scoped code stay base-client — post-FORCE read-scoping rolls out domain-by-domain with staging evidence (must NOT flip `users`/`device_fingerprints` FORCE before auth-path reads are scoped or login breaks) |
| 5b | Switch runtime role to `wmpc_runtime` (non-owner) | — | **Evidence produced 2026-08-12** (real PG 17.10, `docs/ops/embedded-pg-evidence-2026-08-12.md` §4): app role must be a member of `wmpc_runtime` WITH INHERIT + WITH SET (PG 16+ option syntax — without `WITH SET`, `SET LOCAL ROLE` is denied); with membership the policies apply to owner sessions too, and the GUC flow works on the already-FORCE foundation tables. Deployment action on staging: DATABASE_URL connects as a LOGIN role member of `wmpc_runtime`; re-run the evidence scripts. |
| 6 | `ALTER TABLE … FORCE ROW LEVEL SECURITY` per domain, owner-bypass closed | — | **Semantics proven in-sandbox 2026-08-12** (FORCE closes owner bypass: owner w/o GUC reads 0 rows; owner + GUC reads own rows; cross-tenant writes denied — evidence doc §4). Flips stay gated on the provisioned staging instance per the guardrails below, The `homepages` NULL-tenant seed-row prerequisite is **RESOLVED 2026-08-12 (module 10)**: homepages classified platform-global; storefront read/write paths run under `homepagePlatformContext()` (SUPER_ADMIN GUC), so the FORCE flip of `homepages` is safe for both public reads and ADMIN+ management writes (evidence doc §4 finding 2, suite now 20/20). Schema state: 29 foundation tables already carry FORCE; 616 batch tables are ENABLE-only; flip order = backfill-complete domain order |

## Phase-5a context-shape reference (jobs / workers — no ALS exists)

```ts
// Cross-tenant discovery read (sweeps enumerate ALL tenants):
await withTenantContext(
  getServiceContext('job.<id>', { platformRole: 'SUPER_ADMIN' }),
  async (dbtx) => dbtx.<model>.findMany({ … }),
);

// Per-row work under the row's OWN tenant GUC (WITH CHECK-proof):
await withTenantContext(
  getServiceContext('job.<id>', { tenantId: row.tenant_id ?? null }),
  async (dbtx) => { const prisma = dbtx; /* writes — creates MUST stamp tenant_id */ },
);
```

Never run `notify`/queue enqueues/email/SMS/provider calls inside a tenant tx;
never wrap a whole cron loop in one transaction (per-row txs only);
request-scoped code (controllers/middleware) uses bare
`getServiceContext('<id>')` — the ambient request context always wins.

## Per-domain adoption checklist (phases 2–4)

1. Identify the domain's writer functions (`grep prisma.<model>.(create|update|delete|upsert)` + `prisma.$transaction`).
2. Wrap each writer per the pattern above; hoist network calls; convert
   inner `$transaction`s to IIFEs on `dbtx`; route courtesy notifications
   through `onPostCommit` where they claim post-commit semantics.
3. Keep public signatures unchanged; nested calls compose automatically.
4. Extend `tenantIsolationTenantContextAdoption.test.ts` with the domain's
   writer list; lower the burn-down pin by the number of converted
   `prisma.$transaction(` sites.
5. Run the certification trio; update this table; commit with the ON CONFLICT/
   idempotency conventions used for migrations (additive, reversible).

## FORCE flip guardrails (phase 6, per domain)

1. **Prerequisite**: every writer of that domain's tables adopted (phase
   checklist complete) AND staging two-tenant negative tests green for the
   domain.
2. Migration shape (idempotent, additive—matching repo conventions):
   `ALTER TABLE <t> FORCE ROW LEVEL SECURITY;` per table, flip order =
   backfill-complete domain order; rollback = `ALTER TABLE <t> NO FORCE ROW
   LEVEL SECURITY;` in the rollback script.
3. Deploy with the runtime role switched to `wmpc_runtime` FIRST (phase 5)
   and FORCE per-table; owner-role fallback connection (migrations) is
   unaffected.
4. Staging evidence required: two tenants A/B, attempt cross-tenant write via
   each adopted service + each sneaky-vector (body tenant_id spoof, header
   spoof, job path) — expect denial; attach psql transcripts to
   `TEST_REPORT.md` Staging-Only section.
5. Never flip FORCE for a table whose writers are only partially adopted
   (owner-role connections would break silently → surfaced as production
   write outages, exactly what this plan exists to avoid).
6. Same for READS on auth-critical tables: `users`, `device_fingerprints`,
   refresh/session tables etc. are still read via base-client request code
   (phase 1–4 read posture). Their FORCE flip additionally requires the
   request-scoped reader paths to be scoped (or staging proof that the
   runtime role + GUC flow serves them) — an unscoped reader returns zero
   rows under a NULL GUC (login/session outage, not just write denials).
   **SATISFIED 2026-08-12 (module 12 — auth identity read posture)**:
   identity-resolution reads (login by email, register collision check,
   token validation, refresh/reset lookups, auth/rbac/windels.auth
   middleware user resolution) now run under the explicit
   `authIdentityContext()` (SUPER_ADMIN GUC) and session writes under
   `authUserWriteContext(<user.tenant_id>)` — so `users`, `refresh_tokens`,
   `password_reset_tokens`, `vendor_profiles` (own-profile reads) are
   FORCE-flippable. Verified live: the previous ambient wrappers broke
   header-less login for tenant users and allowed cross-tenant duplicate
   emails (evidence: `auth-read-probe.mjs` 9/9 + evidence doc §8).

## Executable cutover artifacts (generated 2026-08-12)

The reviewed, one-command cutover is generated by
`backend/scripts/force-rls-cutover.mjs`:

- `backend/scripts/force-rls-cutover.sql` — phase 5b `GRANT ... WITH INHERIT
  TRUE, SET TRUE` statements for the app connection role (`PHASE_5B_ROLES`,
  edit for staging) + phase 6 `ALTER TABLE ... FORCE ROW LEVEL SECURITY`
  per domain in guardrail order (01-money-path → 02-orders-fulfillment →
  03-auth-identity → 04-catalog-media → 05-chat-notifications →
  06-giftcards-loyalty → 07-search-ai-content → 08-marketplace-social →
  09-long-tail-platform). Each domain block is its own transaction.
- `backend/scripts/force-rls-cutover-rollback.sql` — reverse-order
  `NO FORCE ROW LEVEL SECURITY` statements.
- Census: 647 tenant-bound tables = 29 already-FORCE foundation + **618
  ENABLE-only candidates**. Regenerate with `node scripts/force-rls-cutover.mjs`
  (or verify with `--check`); the coverage/order/regenerability invariants are
  pinned by `tests/forceRlsCutoverScript.test.ts` (7 tests).

Operator sequence on staging: (1) run phase-5b grants, (2) execute the
per-domain blocks in order only after that domain's negative tests + backfill
complete, (3) run `scripts/tenant-rls-verify.sql` (now expects 647 policies)
and attach transcripts.

## Verify commands (offline proxies — staging produces the real evidence)

```bash
npm --prefix backend run db:migrate:baseline:check
npm --prefix backend run typecheck && npm --prefix backend run lint
cd backend && npx vitest run tests/tenantIsolationTenantContextAdoption.test.ts tests/tenantIsolationBatchAuditLog.test.ts tests/tenantRlsMigrationIntegrity.test.ts
psql "$DATABASE_URL" -f backend/scripts/tenant-rls-verify.sql   # on staging
```
