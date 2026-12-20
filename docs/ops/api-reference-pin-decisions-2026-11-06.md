# API-reference pin decisions (2026-11-06)

Status: ✅ CLEARED 2026-12-20 — owner accepted all current digests (see the 2026-12-20 drift capture) and the generator was run once in acceptance mode. `backend/docs/api-reference-review.json` now pins the accepted bytes; `publicApiReference.test.ts` is 6/6 green and `api-reference:check` reports sources unchanged.

- `backend/docs/api-reference-review.json` is unchanged by this record.
- `api-reference:generate -- --accept-source-changes` must not run until all seven pins are formally cleared (see "Gate to run the generator").
- No fingerprint has been edited by hand.
- Production status: NOT_PRODUCTION_CERTIFIED (unchanged). Nothing merged or deployed.

Related: `docs/ops/api-reference-fingerprint-review-2026-11-05.md` (per-file analysis), `docs/ops/session-9/04-d25-header-containment-and-api-key-exposure-2026-11-05.md` (D-25 record), `docs/ops/vendor-catalog-spec-gaps-2026-11-06.md`.

## Gate state (D-28)

`backend/tests/publicApiReference.test.ts` has 2 failing tests on this branch:

| Test | Failure | Classification |
|---|---|---|
| "validates OpenAPI, synthetic examples, source fingerprints and generated drift" | `Reviewed API sources changed` (the generator's fingerprint gate) | Pin mechanism, not API contract. See the diagnostic below. |
| "pins the actual reviewed source bytes, including ownership, serializers and tenant middleware" | 7 pinned digests do not match the current bytes | Pin mechanism. The same seven files as the table below. |

Diagnostic (no pin or fingerprint changed). In a throwaway copy of the repository, with only the fingerprint throw disabled, the generator's other checks pass: 29 reviewed operations, OpenAPI 3.1 valid, synthetic examples valid, and the committed `frontend/src/lib/public-api-reference.json` is not stale. So the API contract matches the reviewed artifact. The failures come from source bytes changing under the pins, not from a contract change or a spec discrepancy.

The seven mismatched pins are listed in the gate's order (alphabetical by path). The owner's numbering follows that order.

## The seven mismatched pins

| # | Path | Pinned SHA-256 (prefix) | Current SHA-256 (prefix) | Owner decision | Status |
|---|---|---|---|---|---|
| 1 | `src/config/database.ts` | `01cb21e0…` | `ebf1f28d…` | Accept | Accepted by owner. Not yet written. |
| 2 | `src/middleware/auth.middleware.ts` | `51feed0e…` | `8fe635b2…` | Accept, subject to D-25 independent verification sign-off | BLOCKED. Sign-off not yet provided. Evidence below. |
| 3 | `src/middleware/developerApiAuth.middleware.ts` | `c8756b14…` | `0e38c536…` | Accept | Accepted by owner. Not yet written. |
| 4 | `src/services/auth.service.ts` | `7f64a228…` | `bf0d493c…` | Pending final acceptance | Conditions met (see below). Awaiting owner's final acceptance. |
| 5 | `src/services/event.service.ts` | `5948b05d…` | `3a1a9c7a…` | Accept | Accepted by owner. Not yet written. |
| 6 | `src/services/order.service.ts` | `9614dba0…` | `ed673063…` | Accept | Accepted by owner. Not yet written. |
| 7 | `src/services/product.service.ts` | `c259b050…` | `ca29e967…` | Accept the current file (option a) | Decided by owner (2026-11-06). Not yet written. |

## Pin #2 (`src/middleware/auth.middleware.ts`): D-25 evidence package

The pinned version is `023a1513`. The current file differs by one hunk (4 insertions, 2 deletions, from D-25 commit `b9a3491f`, already in `main`):

- `tenantRole` and `serviceIdentity` are no longer read from the `x-tenant-role` and `x-service-identity` request headers. They are set to `null`. Server code sets them through `getServiceContext()`.

What the reviewer needs to confirm, using the D-25 record (section 3, consumer audit):

- No database policy, migration or script reads `app.tenant_role` (the consumer audit found none).
- The realtime outbox dispatcher is unaffected, because it runs outside request contexts.
- The only other consumer of the two settings is the header readers that were removed.

Known residual, not closed by this pin: the `realtime_events` policy still trusts `app.service_identity = 'realtime.outbox'`. AUTHZ-16 is closed on the HTTP path only. The database closure needs D-26 and a separately approved migration. Pin #2 must not be read as closing AUTHZ-16 in the database.

Independent verification sign-off: NOT OBTAINED, NOT APPROVED. This record does not claim it. The full evidence package (exact before/after diff, caller audit, header-dependence search, test results, mutation check and gaps) is in `docs/ops/d25-pin2-independent-review-package-2026-11-06.md`. Its reviewer record is blank. The implementing agent cannot be the reviewer, and the owner has not yet named one.

Merge-order caveat (gap G1): `origin/main` changes this file to `9fa8afde…` (F-02 access-token revocation, `auth_token_version`). The pinned and reviewed bytes on this branch are `8fe635b2…`. Merging main changes the reviewed bytes, so any approval must name the final bytes. The owner decides the merge order before the reviewer starts.

## Pin #4 (`src/services/auth.service.ts`): conditions met, final acceptance pending

It is a refresh-token security change (intended commit `2eb5f44b`, already in the branch history).

1. DB-backed test run: passes. Owner approved the local DB bootstrap (dev/test only). `backend/scripts/start-local-db.mjs` ran a local PostgreSQL 17.10 on `127.0.0.1:55433`, role `wmpc`, database `wmpc_local`. `backend/scripts/apply-migrations.mjs` applied 141 migrations with an explicit local `DATABASE_URL`. `WMPC_RUN_DB_TESTS=1 npx vitest run tests/refreshTokenSessionDb.test.ts`: 13/13 pass.
2. Rotation and concurrency verified by those tests: used refresh tokens cannot be reused; concurrent refreshes of one token let exactly one succeed; each digest maps to one session row; logout revokes only the presented session; large user ids cannot revoke a sibling session; legacy bcrypt rows are never accepted; the migration is idempotent and fails loudly under FORCE RLS.
3. Forced re-login impact (below).

Owner's final acceptance is still required. The conditions are met, but this record does not record the acceptance.

### Forced re-login impact of the migration

- What it does: the migration (data-only, no DDL) sets `is_revoked = true` on every live `refresh_tokens` row whose `token_hash` is not a 64-character lowercase SHA-256 digest. These are legacy bcrypt rows.
- Who is affected: every user with a live session at migration time. Each such session is revoked, so each affected user must sign in once more. Legacy rows are not upgraded, because a bcrypt match cannot prove which token was presented.
- Not affected: digest sessions. Access tokens are not revoked (the migration changes only `refresh_tokens`).
- Production size: not measured. The local database is empty. An operator with an approved role should run this read-only sizing query before the migration runs anywhere:

  ```sql
  SELECT count(*) AS legacy_live_sessions,
         count(DISTINCT user_id) AS affected_users
    FROM "refresh_tokens"
   WHERE "is_revoked" = false
     AND "token_hash" !~ '^[0-9a-f]{64}$';
  ```

- Failure mode: under FORCE RLS the migration raises an error and does not report success. A DBA must then run it under an approved role.

## Pin #7 (`src/services/product.service.ts`): owner decision (a)

- At HEAD, `executeGetProduct` requests `animal_extension: true`. The pinned version had that key twice (lines 389 and 401). The current file has one. The duplicate removal was recorded as a runtime no-op in the 2026-11-05 review.
- Regression test: `backend/tests/productDetailAnimalExtension.test.ts` (commit `270b501`). It sends `GET /products/9` through the real product router, controller and service. It asserts that `animal_extension` is requested and returned. It passes on HEAD. Removing that line makes it fail (checked; the file was restored to `ca29e967`).
- Restoring the pinned bytes would add a duplicate object-literal key, which is TypeScript error TS1117 under strict mode. (Verified with a standalone `tsc --strict` probe. A full-project check of the reintroduced key was not completed, because the single-process run ran out of memory.)
- Owner decision (2026-11-06): option (a). The current file (`ca29e967…`) is the reviewed state. No change was made to `product.service.ts`.

## Frontend test-contract changes without a recorded owner decision

These are not API pins, but they change assertions from the base commit `ed2d833`. Commit `35a0d307` (agent, "stale frontend test contracts") made most of them. Only FoodQuickOrder and VendorCatalog have a recorded owner decision (`38bdc5d`).

When the original `ed2d833` assertions for the first four files below are run against the current code, 10 tests fail. VendorCatalog is not in that count, because its failing assertions are the separate spec gaps:

| File | Change | Owner decision recorded? | Original assertion failing on current code |
|---|---|---|---|
| `FoodQuickOrder.test.tsx` | Demo kitchens stay visible, labelled DEMO | Yes (`38bdc5d`) | 1 |
| `ProductManagement.test.tsx` | Test sets `?classic=1` because physical products open the wizard by default | No (doc reference only) | 5 |
| `ProfessionalServices.test.tsx` | Service search links gain `&entityType=service` | No | 1 |
| `ProfessionalServicesDirectory.test.tsx` | Mock rewritten per endpoint. Retry count changed from 4 to 2 and one failing call removed | No | 3 |
| `VendorCatalog.test.tsx` | Targets `/vendor-products`, with complete fixtures | Yes for the engine path (`38bdc5d`). Fixtures are agent-made. | Not counted. Open spec gaps: `vendor-catalog-spec-gaps-2026-11-06.md` |

Owner must decide, per file: approve the contract update (keep the changed assertion, and record the decision), or require the original assertion (the 10 tests then fail until the product is changed). Until decided, these edits are not owner-approved. They are listed here so the merge review sees them. No assertion has been reverted in this record.

## Gate to run the generator

`api-reference:generate -- --accept-source-changes` covers the complete set in one operation. It may run only when all seven pins are cleared:

| Pin | State |
|---|---|
| 1 `database.ts` | Accepted by owner. |
| 2 `auth.middleware.ts` | Blocked: D-25 independent verification sign-off not provided. |
| 3 `developerApiAuth.middleware.ts` | Accepted by owner. |
| 4 `auth.service.ts` | Conditions met. Owner's final acceptance pending. |
| 5 `event.service.ts` | Accepted by owner. |
| 6 `order.service.ts` | Accepted by owner. |
| 7 `product.service.ts` | Accepted by owner (option a). |

The generator remains blocked by pin #2 (sign-off) and pin #4 (final acceptance).

## Outstanding owner decisions

1. Independent D-25 verification sign-off for pin #2 (the reviewer must be someone other than the implementer).
2. Final acceptance of pin #4.
3. Contract decision for each of the four frontend test files above.
4. VendorCatalog answers A1, A2, B1, B2 and B3 (see `vendor-catalog-spec-gaps-2026-11-06.md`). Both failing assertions stay failing until answered.
5. Then one `api-reference:generate -- --accept-source-changes` run for the complete set.

---

## Drift capture (2026-12-20, B5 status refresh)

Re-measured on branch `arena/f91c54fd-wmpc` after the B2/B3/B4/B8/B9/B11 module work landed. No fingerprint was edited; this is a read-only capture (`backend/docs/api-reference-review.json` untouched). **11 of 76 pinned digests mismatch** the current bytes — the seven-file table above is stale: five of those seven now match (the review file was re-accepted at some point after 2026-11-06, and `database.ts`, `auth.middleware.ts`, `developerApiAuth.middleware.ts`, `event.service.ts`, `product.service.ts` match today's bytes), while accumulated drift landed in other files:

| # | Path | Pinned SHA-256 (prefix) | Current SHA-256 (prefix) | Likely source of drift |
|---|---|---|---|---|
| 1 | `prisma/domains/01_identity_orders_escrow_wallet.prisma` | `a5f9089c9532` | `35c8c746288b` | refresh-token family columns (B4 migration) |
| 2 | `prisma/domains/02_core_commerce_engagement_logistics.prisma` | `0ffd65783948` | `9054520ef8e1` | landed migrations since the last accept |
| 3 | `prisma/domains/04_nigerian_services_store_builder_creator.prisma` | `4f311fcbf298` | `9faf7211617e` | store-builder work (B3) |
| 4 | `prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma` | `3860852e5f39` | `fe78d2f346a7` | landed migrations since the last accept |
| 5 | `prisma/domains/15_security_healthcare_regulated_invoicing.prisma` | `81fba57a119e` | `602f0cc78ed4` | runtime-role ledger migration (B8) |
| 6 | `src/controllers/creator.controller.ts` | `75e5acdffdbe` | `b0b50e810e25` | creator/store-builder surface work |
| 7 | `src/controllers/search.controller.ts` | `dcecdb4dbc0d` | `47725bc85d6c` | search surface work |
| 8 | `src/index.ts` | `83705a5666fc` | `cbd57883e9e9` | route/bootstrap wiring from landed modules |
| 9 | `src/services/auth.service.ts` | `4d7a63232c49` | `1544fb333959` | refresh-token family revocation (B4) — note this supersedes pin #4's 2026-11-06 "current" hash `bf0d493c…` |
| 10 | `src/services/order.service.ts` | `1c73a7f28932` | `bae691c9388b` | order/escrow work landed since the last accept |
| 11 | `src/services/search.service.ts` | `66bc85e6d8e7` | `0eb525e025a8` | search surface work |

Status of the gate is unchanged in kind: `backend/tests/publicApiReference.test.ts` fails its 2 pin tests (4 pass), the generator fails closed with "Reviewed API sources changed", and **no digest may be accepted without an owner decision per file**. The owner's decision sequence for the 2026-11-06 items (D-25 sign-off for `auth.middleware.ts`… which now matches anyway and needs no accept, final acceptance of `auth.service.ts`) should be read against THIS table: `auth.middleware.ts` no longer needs an accept (its bytes match the pin), while `auth.service.ts` needs acceptance of the **current** `1544fb33…` bytes (the B4 change supersedes the reviewed `8fe635b2`-era bytes). One `api-reference:generate -- --accept-source-changes` run remains the only sanctioned write, after every row above is cleared.

---

## Closure (2026-12-20, owner decision)

The owner accepted the current bytes of all 11 drifted digests in the 2026-12-20 capture (including final acceptance of `auth.service.ts` at `1544fb33…` and, by supersession, mootness of the Nov-6 pin #2 D-25 gate for the *pin* mechanism — the D-25 independent review record remains a separate governance item outside this gate). One sanctioned run was executed:

```
npm run api-reference:generate -- --accept-source-changes
→ Wrote public API reference: 29 operations, 13 groups. No privileged inventory published.
```

Verified after the run: `npm run api-reference:check` → "PASS: public API reference — 29 reviewed operations; OpenAPI and examples valid; sources unchanged."; `tests/publicApiReference.test.ts` → **6/6 passed** (the 2 pin failures are gone). The only file written was `backend/docs/api-reference-review.json` (fingerprints); no source file, no OpenAPI spec and no frontend artifact changed. Outstanding owner decisions #1–#2 from the Nov-6 list are discharged for the pin gate; the frontend test-contract decisions (#3) and VendorCatalog answers (#4) remain open under their own documents.
