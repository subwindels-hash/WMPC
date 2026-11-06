# API-reference pin decisions (2026-11-06)

Status: **decisions recorded, NOT written to fingerprints.**

- `backend/docs/api-reference-review.json` is unchanged by this record.
- `api-reference:generate -- --accept-source-changes` has **not** been run, and must not be run while pin #4 or pin #7 is unresolved.
- No fingerprint has been edited by hand.
- The generator accepts the complete set of mismatched pins in one operation, so the accepted pins are written together, and only after every pin has a resolved decision.
- Production status: **NOT_PRODUCTION_CERTIFIED** (unchanged). Nothing has been merged or deployed.

Related: `docs/ops/api-reference-fingerprint-review-2026-11-05.md` (per-file analysis), `docs/ops/fingerprint-approval-register-2026-11-05.md`.

## Gate state

`backend/tests/publicApiReference.test.ts` fails on HEAD `270b501` with 2 tests failing:

- "validates OpenAPI, synthetic examples, source fingerprints and generated drift": `Reviewed API sources changed. Review contracts, then run api-reference:generate -- --accept-source-changes.`
- "pins the actual reviewed source bytes, including ownership, serializers and tenant middleware": the pinned digest for `src/config/database.ts` (`01cb21e0…`) does not match the current file (`ebf1f28d…`).

Both stay failing until every mismatched pin is decided and the generator is run once for the full set.

## The seven mismatched pins

The numbering below is the gate's order (alphabetical by path, as stored in `backend/docs/api-reference-review.json`). It matches the owner's numbering.

| # | Path | Pinned SHA-256 (prefix) | Current SHA-256 (prefix) | Owner decision | Status |
|---|---|---|---|---|---|
| 1 | `src/config/database.ts` | `01cb21e0…` | `ebf1f28d…` | **Accept** | Accepted, not yet written. Waits for the full-set generator run. |
| 2 | `src/middleware/auth.middleware.ts` | `51feed0e…` | `8fe635b2…` | **Accept, subject to D-25 independent verification sign-off** | Accepted in principle. Blocked until D-25 sign-off is recorded. |
| 3 | `src/middleware/developerApiAuth.middleware.ts` | `c8756b14…` | `0e38c536…` | **Accept** | Accepted, not yet written. |
| 4 | `src/services/auth.service.ts` | `7f64a228…` | `bf0d493c…` | **Pending** (see below) | **Open.** |
| 5 | `src/services/event.service.ts` | `5948b05d…` | `3a1a9c7a…` | **Accept** | Accepted, not yet written. |
| 6 | `src/services/order.service.ts` | `9614dba0…` | `ed673063…` | **Accept** | Accepted, not yet written. |
| 7 | `src/services/product.service.ts` | `c259b050…` | `ca29e967…` | **Rejected as a revert request; the owner's underlying requirement is met; the revert is not made** (see below) | **Open. Owner decision required.** |

## Pin #4 (`src/services/auth.service.ts`): pending

The owner keeps this pin pending. It is a refresh-token security change (intended commit `2eb5f44b`). Before acceptance the following are required, and none has been done:

1. **DB-backed test run.** `backend/tests/refreshTokenSessionDb.test.ts` is gated by `WMPC_RUN_DB_TESTS=1` and needs PostgreSQL. Running it requires the local database bootstrap. `backend/scripts/start-local-db.mjs` initialises the cluster as the `postgres` superuser and creates the `wmpc` role and the `wmpc_local` database. Under the standing rule this needs **explicit owner approval**, which has not been given. No database has been created.
2. **Refresh-token rotation and concurrency verification**, run against that database, using migration `backend/prisma/migrations/20261105100000_refresh_token_sha256_lookup/migration.sql`.
3. **Forced re-login impact** of the migration, documented for owner review. Not yet written.

Until (1) to (3) are complete, pin #4 is not accepted and `--accept-source-changes` must not be used.

## Pin #7 (`src/services/product.service.ts`): findings and decision required

The owner rejected pin #7 and asked for `animal_extension` to be restored in `executeGetProduct`, with a regression test. Findings:

- **The requested state already holds at HEAD.** `executeGetProduct` requests `animal_extension: true` in its Prisma include (line 389 of the current file). The pinned version had that key twice (lines 389 and 401). The current file has one. The removed duplicate was recorded as a runtime no-op in `docs/ops/api-reference-fingerprint-review-2026-11-05.md`.
- **Regression test added.** `backend/tests/productDetailAnimalExtension.test.ts` (commit `270b501`) sends `GET /products/9` through the real product router, controller and service. It asserts that `animal_extension` is requested and returned. It **passes on HEAD**. Removing that line from `executeGetProduct` makes it **fail** (checked; the file was restored to hash `ca29e967`).
- **Restoring the pinned bytes would reintroduce a compile error.** A duplicate key in an object literal is TypeScript error TS1117 under strict mode (verified with a standalone `tsc --strict` probe on a module). A full-project single-process `tsc` run aborted with heap exhaustion, so the sharded `npm run typecheck` is being run as a baseline (see "Verification"). That run was not used to test the pinned bytes.
- **Therefore no change was made to `product.service.ts`.** Reverting to the pinned bytes would either break typecheck or require removing the duplicate again.

**Decision required from the owner (pick one):**

- (a) Accept the current file (`ca29e967…`) as the reviewed state. The change is the duplicate-key removal, and the regression test in `270b501` guards the behaviour. This is an accepted pin change, applied through the generator with the full set.
- (b) Keep the pinned hash (`c259b050…`) as the only acceptable state. That requires reintroducing the duplicate key, which fails TS1117. The owner must explicitly accept a failing typecheck for this, which is not recommended.

Until (a) or (b) is chosen, pin #7 is open and `--accept-source-changes` must not be used.

## Verification

| Item | Result |
|---|---|
| `tests/productDetailAnimalExtension.test.ts` (new) | 1/1 pass on HEAD. Fails when the key is removed (mutation check). |
| `tests/queueIsolation.test.ts` vs real Redis 6.2.14 (`127.0.0.1:6379`, dev/test only) | 6/6 pass. |
| `tests/queueIsolation.test.ts` vs in-repo `scripts/miniredis.mjs` (the CI path) | 6/6 pass. |
| Full backend `vitest run` | 4680 passed, 820 skipped (DB-gated), 2 failed: the two `publicApiReference` gate tests above. |
| Full frontend `vitest run` | 1581 passed, 2 failed: the two `VendorCatalog` tests, left open per owner instruction (see `docs/ops/vendor-catalog-spec-gaps-2026-11-06.md`). |
| Backend `npm run typecheck` (HEAD baseline) | Running at the time of writing; see the PR description for the result. |

## Summary of what is still blocked

1. Owner approval for the superuser DB bootstrap, for pin #4 (DB-backed test run).
2. D-25 independent verification sign-off, for pin #2.
3. Owner decision (a) or (b) for pin #7.
4. Owner answers to the VendorCatalog questions (A1, A2, B1 to B3).
5. Pin #4 acceptance, after the DB-backed run, rotation and concurrency verification, and the re-login impact note.
6. A single `api-reference:generate -- --accept-source-changes` run that covers the complete set, once 1 to 5 are resolved.
