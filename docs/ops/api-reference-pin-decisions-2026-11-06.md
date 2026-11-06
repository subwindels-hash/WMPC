# API-reference pin decisions (2026-11-06)

Status: **decisions recorded, NOT written to fingerprints.** Update 2026-11-06 (later): owner chose option (a) for pin #7. The DB-backed refresh-token run for pin #4 is complete and passes. The generator has still NOT been run (see "Gate to run the generator").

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
| 4 | `src/services/auth.service.ts` | `7f64a228…` | `bf0d493c…` | **Pending final acceptance** (conditions below now met) | Open. Awaiting owner's final acceptance. |
| 5 | `src/services/event.service.ts` | `5948b05d…` | `3a1a9c7a…` | **Accept** | Accepted, not yet written. |
| 6 | `src/services/order.service.ts` | `9614dba0…` | `ed673063…` | **Accept** | Accepted, not yet written. |
| 7 | `src/services/product.service.ts` | `c259b050…` | `ca29e967…` | **Accept the current file (option a)** | Decided by owner. Accept only through the full-set generator run. |

## Pin #4 (`src/services/auth.service.ts`): conditions met, final acceptance pending

The owner keeps this pin pending until the following are done. It is a refresh-token security change (intended commit `2eb5f44b`).

1. **DB-backed test run: done, passes.** Owner approved the local DB bootstrap (dev/test only). `backend/scripts/start-local-db.mjs` started a local PostgreSQL 17.10 on `127.0.0.1:55433`, role `wmpc`, database `wmpc_local`. The migrations were applied with `backend/scripts/apply-migrations.mjs` (141 applied, including `20261105100000_refresh_token_sha256_lookup`). The explicit local `DATABASE_URL` was passed, because the script's fallback targets `5432/wmpc`. Result: `WMPC_RUN_DB_TESTS=1 npx vitest run tests/refreshTokenSessionDb.test.ts` gives **13/13 passed**.
2. **Rotation and concurrency verified** by those tests:
   - a rotated (already-used) refresh token cannot be used again;
   - concurrent refreshes of one token: exactly one succeeds;
   - each token digest maps to exactly one session row (unique constraint);
   - logout revokes exactly the presented session, and sibling sessions keep rotating;
   - a large user id cannot make logout revoke a sibling session (truncation regression);
   - legacy bcrypt-hashed rows are never accepted for refresh, even when bcrypt matches;
   - the migration is idempotent, and it fails loudly when `refresh_tokens` is FORCE RLS.
3. **Forced re-login impact: documented below.**

Owner's final acceptance of pin #4 is still required. The conditions are met, but this document does not record the acceptance.

### Forced re-login impact of the migration

- **What it does:** the migration (data-only, no DDL) sets `is_revoked = true` on every live `refresh_tokens` row whose `token_hash` is not a 64-character lowercase SHA-256 digest. These are legacy bcrypt rows.
- **Who is affected:** every user who had a live session at migration time. Each such session is revoked, so each affected user must **sign in once more**. The migration does not upgrade legacy rows, because a bcrypt match cannot prove which token was presented.
- **What is not affected:** digest sessions are not touched. Access tokens are not revoked by this migration (it changes only `refresh_tokens`).
- **Size of the impact in production: not measured.** The local database is empty. Before running the migration in any environment, an operator with an approved role should run this read-only sizing query:

  ```sql
  SELECT count(*) AS legacy_live_sessions,
         count(DISTINCT user_id) AS affected_users
    FROM "refresh_tokens"
   WHERE "is_revoked" = false
     AND "token_hash" !~ '^[0-9a-f]{64}$';
  ```

- **Failure mode:** if the role cannot see the rows (FORCE RLS), the migration raises an error and does not report success. A DBA must then run it under an approved role.

## Pin #7 (`src/services/product.service.ts`): findings and decision required

The owner rejected pin #7 and asked for `animal_extension` to be restored in `executeGetProduct`, with a regression test. Findings:

- **The requested state already holds at HEAD.** `executeGetProduct` requests `animal_extension: true` in its Prisma include (line 389 of the current file). The pinned version had that key twice (lines 389 and 401). The current file has one. The removed duplicate was recorded as a runtime no-op in `docs/ops/api-reference-fingerprint-review-2026-11-05.md`.
- **Regression test added.** `backend/tests/productDetailAnimalExtension.test.ts` (commit `270b501`) sends `GET /products/9` through the real product router, controller and service. It asserts that `animal_extension` is requested and returned. It **passes on HEAD**. Removing that line from `executeGetProduct` makes it **fail** (checked; the file was restored to hash `ca29e967`).
- **Restoring the pinned bytes would reintroduce a compile error.** A duplicate key in an object literal is TypeScript error TS1117 under strict mode (verified with a standalone `tsc --strict` probe on a module). A full-project single-process `tsc` run aborted with heap exhaustion, so the sharded `npm run typecheck` is being run as a baseline (see "Verification"). That run was not used to test the pinned bytes.
- **Therefore no change was made to `product.service.ts`.** Reverting to the pinned bytes would either break typecheck or require removing the duplicate again.

**Owner decision (2026-11-06): option (a).** The current file (`ca29e967…`) is the reviewed state. The change is the duplicate-key removal, and the regression test in `270b501` guards the behaviour. Pin #7 is accepted only through the full-set generator run. No change was made to `product.service.ts`.

## Verification

| Item | Result |
|---|---|
| `tests/productDetailAnimalExtension.test.ts` (new) | 1/1 pass on HEAD. Fails when the key is removed (mutation check). |
| `tests/queueIsolation.test.ts` vs real Redis 6.2.14 (`127.0.0.1:6379`, dev/test only) | 6/6 pass. |
| `tests/queueIsolation.test.ts` vs in-repo `scripts/miniredis.mjs` (the CI path) | 6/6 pass. |
| Full backend `vitest run` | 4680 passed, 820 skipped (DB-gated), 2 failed: the two `publicApiReference` gate tests above. |
| Full frontend `vitest run` | 1581 passed, 2 failed: the two `VendorCatalog` tests, left open per owner instruction (see `docs/ops/vendor-catalog-spec-gaps-2026-11-06.md`). |
| `tests/refreshTokenSessionDb.test.ts` vs local PostgreSQL 17.10 (`wmpc_local`, dev/test, owner-approved bootstrap) | 13/13 pass (rotation, concurrency, re-login, migration idempotence and FORCE RLS). |
| Backend `npm run typecheck` (HEAD baseline) | Still running at the time of writing (252 shards). Result is recorded in `/tmp/be_typecheck_head.log` and the PR when it finishes. |

## Gate to run the generator

`api-reference:generate -- --accept-source-changes` covers the complete set in one operation. It must not run until all seven pins are decided:

| Pin | State |
|---|---|
| 1 `database.ts` | Accepted by owner. |
| 2 `auth.middleware.ts` | Accepted by owner, **subject to D-25 independent verification sign-off. Not yet provided.** |
| 3 `developerApiAuth.middleware.ts` | Accepted by owner. |
| 4 `auth.service.ts` | Conditions met (DB run, rotation, concurrency, re-login note). **Owner's final acceptance pending.** |
| 5 `event.service.ts` | Accepted by owner. |
| 6 `order.service.ts` | Accepted by owner. |
| 7 `product.service.ts` | Accepted by owner (option a). |

**The generator is therefore still blocked by pin #2 (D-25 sign-off) and by pin #4 final acceptance.** Once both are provided, the single full-set run can proceed. Fingerprints must not be edited by hand.

## Summary of what is still blocked

1. D-25 independent verification sign-off, for pin #2.
2. Owner's final acceptance of pin #4 (conditions met).
3. The single full-set `api-reference:generate -- --accept-source-changes` run, after 1 and 2.
4. Owner answers to the VendorCatalog questions (A1, A2, B1 to B3). Both assertions stay failing.
5. Backend typecheck baseline (running).
