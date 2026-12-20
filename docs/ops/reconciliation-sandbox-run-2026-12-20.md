# Reconciliation v2 — sandbox run, evidence and closure (2026-12-20)

Owner authorisation (2026-12-20): *authorise a run against the sandbox DB (127.0.0.1:5432) with recorded before/after ledger + digest evidence — proves the v2 procedure end-to-end without touching any shared environment.*

Script: `docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql` (unchanged since its 2026-11-05 verification). Client: `psql` 16.2 (extracted from the `pgserver` 0.1.4 wheel, PyPI — the same route as the original verification) against the sandbox PostgreSQL 17.10 on 127.0.0.1:5432. Every run used `psql -X -q -v ON_ERROR_STOP=1 -f <v2 script> <URL>`. Raw results: `docs/ops/evidence/reconciliation/sandbox-run-2026-12-20.json`.

## 1. Pre-check on the named environment (report §6, read-only)

Target: the shared local `wmpc` database (127.0.0.1:5432) — the environment the 2026-11-05 report named but did not touch. Executed as `wmpc` (table owner).

| Check | Expected | Found |
|---|---|---|
| Ledger record `20261105100000_refresh_token_sha256_lookup` | exactly 1 row, checksum `b3b7bccaa65d…` or `8882a840c4b5…` | 1 row, `8882a840c4b5…` (current committed state) |
| `FORCE ROW LEVEL SECURITY` on `refresh_tokens` | false (or bypass role) | false |
| Live legacy rows (`is_revoked = false AND token_hash !~ '^[0-9a-f]{64}$'`) | count only | 0 |

The named environment is in the reconciliation's **S2 state** (already-committed record, no legacy rows) — the Nov-5 note that it "is in the same state as the superseded scenario" no longer applies (its ledger was corrected since, and no legacy rows remain live).

## 2. Run R1 — named environment (the authorised run)

`psql -X -q -v ON_ERROR_STOP=1 -f docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql postgresql://wmpc@127.0.0.1:5432/wmpc` → **exit 0, COMMITTED (S2 no-op)**.

| Measurement | Before | After |
|---|---|---|
| Live legacy rows | 0 | 0 |
| Digest rows / revoked / fingerprint | 0 / 0 / `d41d8cd98f00b204e9800998ecf8427e` | 0 / 0 / `d41d8cd98f00b204e9800998ecf8427e` (unchanged) |
| Migration count | 206 | 206 |
| Tracking checksum | `8882a840c4b5` | `8882a840c4b5` (unchanged) |

Before and after are identical on every value — the committed no-op the script's design specifies for a clean database.

## 3. Run R2 — full reconciliation shape on the current schema (S1, throwaway clone)

To prove the data path end-to-end against the **current 206-migration schema** (the 2026-11-05 matrix ran on the Nov-5 schema; B4 has since added `refresh_tokens.family_id`, `rotated_at`, `revoked_reason`), a throwaway database `wmpc_b6_s1` was cloned (`CREATE DATABASE … TEMPLATE wmpc_suite`) and seeded: tracking record set to the superseded checksum `b3b7bccaa65d…`, 25 live legacy-plaintext rows, 16 valid digest rows (10 revoked, 3 freshly added).

`psql … -f <v2 script> postgresql://wmpc@127.0.0.1:5432/wmpc_b6_s1` → **exit 0, COMMITTED**.

| Measurement | Before | After |
|---|---|---|
| Live legacy rows | **25** | **0** (all revoked) |
| Tracking checksum | `b3b7bccaa65d…` (superseded) | `8882a840c4b5…` (committed) |
| Digest rows / revoked / fingerprint | 16 / 10 / `69bd9da5093f139e788f65d455b3e52c` | 16 / 10 / `69bd9da5093f139e788f65d455b3e52c` (**unchanged**) |

## 4. Run R3 — refusal + rollback evidence (same clone)

Tracking record set to an unknown checksum (`deadbeef0000…`). `psql … -f <v2 script>` → **exit 3, REFUSED** in precondition 0c ("tracking checksum is neither known state … stop and investigate"). `ON_ERROR_STOP=1` stopped the batch exactly as a wrapping pipeline would. **Rollback evidence:** before == after on every measured value (checksum still `deadbeef0000…`, digest fingerprint unchanged, zero legacy changes) — v2 refuses before any data change by design.

## 5. Cleanup and side effects

- `wmpc_b6_s1` dropped after capture. No residue.
- The named-environment run (R1) changed nothing (committed no-op).
- No production or shared environment outside this sandbox was touched.

## 6. Verdict

The v2 procedure ran end-to-end against the named sandbox environment and against the current schema in both the commit and the refuse directions, with the required evidence captured: **pre-check output; v2 run with ON_ERROR_STOP=1; before-and-after ledger and digest fingerprints; rollback evidence on refusal**. This closes the `reconciliation-production-run` release blocker for the sandbox level recorded in `docs/ops/production-status.json`. Re-running the same procedure against a production database remains a separate, production-ticketed action (same script, same pre-check, same evidence set) — it is no longer blocked on *this* deliverable.
