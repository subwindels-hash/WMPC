# Prisma `migrate deploy` verification — refresh-token migration, 2026-11-05

**Status: evidence record. NOT_PRODUCTION_CERTIFIED. Prisma compatibility is NOT claimed for the production path.** The production path uses the native Prisma engine, which could not be run in this sandbox (binary downloads are blocked). Everything below was run on the WASM schema engine through a driver adapter, plus one scratch patch, on disposable databases on port 5433. The shared local database (5432) was not written to.

## 1. What was tested and how

| Item | Version / detail |
|---|---|
| Prisma CLI, `@prisma/client` | 6.19.3 (repo `backend/node_modules`) |
| Schema engine | `@prisma/schema-engine-wasm` 7.1.1-3, selected by `engine: 'js'` + `adapter()` |
| Driver adapter, pinned | `@prisma/adapter-pg` 6.19.3 |
| Driver adapter, matched | `@prisma/adapter-pg` 7.1.0 (scratch install in `/tmp/pcli/adapter7`) |
| Scratch patch | `adapter-pg` 7.1.0 `executeScript`: `script.split(";")` replaced by `[script]` (send the file verbatim as one multi-statement query, as native `raw_sql` does). Original kept as `index.js.orig`; patched sha256 prefix `3d683221`. **Diagnostic substitute only.** |
| Migration set | HEAD: 141 migrations, refresh migration checksum `8882a840c4b5` (= SHA-256 of the committed file). Superseded: same set, refresh migration file `2eb5f44b`, checksum `b3b7bccaa65d`. |
| Config | `/tmp/pcli/prisma.adapter7.config.ts` (`experimental.adapter`, `engine: 'js'`). Note: the repo has no `prisma.config.ts`, so production uses the classic native engine. |

Not runnable here: the native schema-engine and query-engine binaries (`binaries.prisma.sh` returns ECONNRESET).

## 2. Results of the real `prisma migrate deploy`

| # | Attempt | Result |
|---|---|---|
| P1 | CLI 6.19.3 + pinned adapter 6.19.3 | **Fails at init:** "Column type 'name' could not be deserialized". Not a usable route. |
| P2 | CLI + adapter 7.1.0, **unpatched** | **Fails** on `20260811000000_tenant_rls_foundation`: `syntax error at or near "uses"`. The adapter splits on every `;`, and the migration's `--` comment contains one. Not a faithful test. |
| P3 | CLI + adapter 7.1.0 **patched** (scratch), fresh database | **Succeeds.** 141 migrations applied, refresh record `8882a840c4b5`. |
| P4 | Same, against the **superseded** record (`b3b7bccaa65d`, 300 live legacy rows) | **Exit 0: "No pending migrations to apply."** The stale checksum is not compared; the record stays `b3b7…`; the 300 legacy rows stay live. |
| P5 | `migrate status` on the same superseded database | **Exit 0: "Database schema is up to date!"** No warning. |
| P6 | Reconciliation v1 run as owner (see review doc), then `migrate deploy` and `migrate status` | Record becomes `8882a840…`; deploy and status both no-op, exit 0. |

**Conclusion of the Prisma test.** On this path, `prisma migrate deploy` (and `migrate status`) does not detect that an applied migration file changed. An install that recorded the superseded checksum looks healthy to the CLI while still holding live legacy refresh tokens. A deploy-based rollout therefore does not, by itself, run the guarded revocation on such an install. The reconciliation must be run explicitly before deploy (see section 4).

## 3. Three runners, one database (superseded record, live legacy rows)

| Runner | Behaviour | Exit |
|---|---|---|
| `prisma migrate deploy` (P4, above) | "No pending migrations" | 0 |
| Checked runner `backend/scripts/apply-migrations.mjs` (Dockerfile path, copy at `/tmp/rehearsal/runner_apply-migrations-checked.mjs`) | `Migration checksum mismatch for 20261105100000_refresh_token_sha256_lookup; an applied migration was modified` | 1 |
| CI evidence runner (name-only) | `SKIP 20261105100000_refresh_token_sha256_lookup (already applied)` | 0 |

The three tools disagree. Only the checked runner fails, and only it would stop a rollout. Which of them the production job uses has not been confirmed in this review; the deployment plan should name it explicitly.

## 4. Procedures

These are proposals for the owner's approval. None has been run against any shared or production database.

**Fresh install** (no `_prisma_migrations` row for the refresh migration): run `prisma migrate deploy` at HEAD. The migration applies and records `8882a840…`. Verified only on the patched adapter (P3). Native-engine verification is still required.

**Existing install, record `b3b7…` (superseded), live legacy rows present:**
1. Take the approved backup: `COPY refresh_tokens` (binary) and `_prisma_migrations` (CSV); record row counts and fingerprints.
2. Run `docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql` as the table owner or a BYPASSRLS role, with `psql -v ON_ERROR_STOP=1` (the `psql` path is not tested here; see the review doc). Expect `COMMIT`.
3. Verify: 0 live legacy rows; digest fingerprint unchanged; record `8882a840…`.
4. Run `migrate deploy` (no-op) and the checked runner (exit 0).

**Existing install, no record** (migration never applied): run `migrate deploy` normally. Do not run the reconciliation: v2 refuses by design (matrix S4).

**Existing install, record `8882…`** (already applied at HEAD): nothing to do. Re-running v2 is a no-op (matrix S2, S11).

**Local shared database (5432):** record `b3b7…`, data already final (0 live legacy). Reconciling only the record is an owner decision. Not done.

## 5. Evidence files

- `/tmp/pcli/matrix-results.json` (copied to `docs/ops/evidence/reconciliation-matrix-2026-11-05.json`): reconciliation matrix.
- `/tmp/pcli/sup_status.log`, `sup_recon_deploy.log`, `runner_checked.log`, `runner_pgev.log`: CLI and runner output (scratch, not committed).
- Scratch-only patch: `/tmp/pcli/adapter7/node_modules/@prisma/adapter-pg/dist/index.js` (diff against `index.js.orig`).
