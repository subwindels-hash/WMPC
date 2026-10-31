# Test Results — Omnichannel POS

How the retail layer is tested and what the last full run produced.

## Suites

| Suite | Scope | DB required |
|-------|-------|-------------|
| `backend/tests/retailInventoryEngine.test.ts` | reserve/commit/release/restock/reconcile primitives, split & race | no |
| `backend/tests/retailPos.test.ts` | checkout, tenders, offline rules, returns, voids, capability gates | no |
| `backend/tests/retailIntegrationWiring.test.ts` | order→inventory hooks, realtime, route wiring | no |
| `backend/tests/retailOmnichannelDb.test.ts` | the 12 acceptance scenarios end-to-end | **yes** |

## The 12 acceptance scenarios

`backend/tests/retailOmnichannelDb.test.ts` runs each scenario against a real
PostgreSQL database with FORCE-RLS tenant contexts (not mocks):

1. **Physical sale** — POS checkout deducts branch stock with a full audit
   ledger; `product.stock` stays equal to Σ available across branches.
2. **Online sale** — `createOrder` reserves branch stock; payment converts the
   hold to a committed sale.
3. **Simultaneous last-unit** — two concurrent online checkouts for the last
   unit: exactly one wins, the loser is rolled back, no oversell.
4. **Multi-branch** — per-location availability and a split reservation across
   two branches.
5. **Receiving** — supplier → purchase order → approve → goods receipt credits
   stock through the ledger (`PURCHASE_RECEIVED` chain).
6. **Payment failure** — cancelling a never-paid order releases the reservation.
7. **Offline queue** — offline sale, sync, and replay: exactly one deduction,
   ever (idempotency).
8. **Refund restock policy** — resalable returns restock; damaged returns go to
   damaged and never become available.
9. **Cashier permissions** — scoped voids, capability gates, vendor bypass.
10. **Realtime** — every flow appended transactional events for the right
    audience.
11. **Audit history** — every ledger row chains before/after with actor, reason
    and audit reference.
12. **Reconciliation** — detects aggregate drift and expires stale
    reservations (tenant-stamped release).

## Latest run

Backend, against the live local database (embedded Postgres, port 55433):

```
cd backend
set -a && source .env.local && set +a
WMPC_RUN_DB_TESTS=1 npx vitest run tests/retailOmnichannelDb.test.ts
```

Result:

```
✓ tests/retailOmnichannelDb.test.ts (12 tests) 2722ms
  ✓ omnichannel POS — 12 real integration scenarios (FORCE RLS) (12)
Test Files  1 passed (1)
     Tests  12 passed (12)
```

Unit suites (no DB), same session:

```
npx vitest run tests/retailInventoryEngine.test.ts tests/retailPos.test.ts tests/retailIntegrationWiring.test.ts
```

Result: `Test Files 3 passed (3)`, `Tests 45 passed (45)`.

## Production build verification

- **Frontend (`next build`)**: **PASSES** (exit 0). All POS/Omnichannel routes
  are in the production bundle: `/pos`, `/pos/hardware`, `/admin/retail`, and
  all 11 `/vendor/retail/*` pages. Type-checking during the build caught and
  fixed two contract errors in new code (admin movement `branch.store` typing;
  hardware-test client type — the server resolves `vendorId` from the cashier
  profile) and one pre-existing drift (`vendorProductsApi.analytics` product
  row typing, aligned without behavior change).
- **Backend (`npm run build`, full `tsc`)**: cannot execute in this sandbox —
  the generated Prisma type graph (844 models) needs >3.5 GiB and the container
  OOM-kills the compiler (SIGKILL), identically at the base commit. Evidence
  used instead: every retail service/controller/route file imports and executes
  cleanly under tsx, the full vitest suite (5,400+ tests) runs the code paths,
  and ESLint reports 0 errors across the entire retail module.
- **Demo lifecycle**: seed → purge-by-batch → re-seed verified live
  (2026-10-31). Purge removed exactly the requested batch (16 movements,
  16 inventory balances, 2 terminals, 2 cashiers, 2 branches, 1 store,
  8 products); the live dataset is batch `demo-2026-10-31-7a2b7a75`.
- **SDK/OpenAPI sync**: `generate-sdk.mjs --check` passes (2331 operations ×
  5 languages).

## Notes on reproducibility

- DB suites self-skip unless `WMPC_RUN_DB_TESTS=1` is set, so they never break a
  default `npm test` on a machine without a database.
- The 12-scenario suite creates its own tagged fixtures (tagged users, store,
  branches, products) and cleans them up afterwards, so it is safe to run
  repeatedly against a shared dev database.
- These are real integration tests against backend + database. No scenario is
  satisfied by screenshots, mocked responses, or client-side assertions.
