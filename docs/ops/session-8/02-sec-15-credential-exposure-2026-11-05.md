# Session 8 — SEC-15: development database credential exposure

**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **Register entry:** `docs/ops/session-7/04-security-findings-register-2026-11-05.md` (SEC-15)
**Status:** OPEN. No rotation performed (requires owner authorisation, D-22). History not rewritten (standing constraint).

This report does not reproduce the credential. Where it is referred to, it is called "the development credential" or "the token". Any reader who needs the value can find it in the Git history, which is the reason rotation matters.

---

## 1. Summary

| Question | Answer | Basis |
|---|---|---|
| Is the credential valid? | **Yes, on at least one server.** It authenticated to the disposable local clone on 127.0.0.1:5433 during Session 8 probes | Probe logs in `docs/ops/evidence/session8/authz/` (connections succeeded). The probe output does not record the value |
| Is it valid on the shared database (5432) or production? | **Not tested.** Testing the shared server was not authorised | — |
| Has it ever been used by anything outside a laptop? | **Unknown.** Repository files direct CI and Docker to use it | `.github/workflows/ci.yml` (`DATABASE_URL` lines, job-level), `docker-compose.yml` (lines 12 and 96) |
| How widely is it present? | At HEAD `25c9d5da`: **22 tracked files** overall, of which **25 lines in 9 files under `docs/`**. After this session's redaction of the Session 7 register: **21 tracked files** and **24 lines in 8 files under `docs/`** | `git grep` run in Session 8 |
| How long has it been in history? | **28 commits**, touching **25 distinct paths** (`git log --all -S`) | Session 8 search |
| Does the scanner flag it? | **detect-secrets** flags it as Basic Auth Credentials in six current repository files. **gitleaks** (CI job `secret-scan`) could **not be run** in this sandbox (release download blocked), so its detection is **UNVERIFIED** | Section 4 |
| Corrected statements | Session 7 said "7 occurrences" in docs and "the Session 7 documents redact it". Both wrong (see section 6) | Register entry correction |

**Severity recommendation:** raise from Low to **High** until the owner confirms the credential is used only on disposable local databases (D-22). A credential that is valid on a server that the Session 8 probes could reach is not low risk by default.

---

## 2. Occurrences

Counts are from `git grep` on the working tree and from `git grep … HEAD`. The literal is not printed here.

**Current tracked files (21 after this session's redaction of the Session 7 register; 22 at HEAD):**

| Group | Files | Used for |
|---|---|---|
| Configuration examples | `.env.example`, `backend/.env.example`, `docker-compose.yml` (2 lines) | Local developer defaults |
| CI | `.github/workflows/ci.yml` (8 lines), `docs/ops/ci-workflow.yml` (7 lines; a separate documentation file that is not identical to `ci.yml`) | CI service database, migrations and tests |
| Tests | `backend/tests/setup.ts`, `backend/tests/providerCertificationPriorityMatrix.test.ts` | Test default connection |
| Scripts | `backend/scripts/apply-migrations.mjs`, `backend/scripts/pg-evidence/*.mjs` (4 files), `scripts/audit/workflows.mjs` | Evidence and migration helpers |
| Documentation | `README.md` (2 lines), `docs/archive/SESSION_35_AUDIT.md`, `docs/ops/dashboard-audit-2026-10-19.md`, `docs/ops/dr-full-catalog-drill-2026-08-14.md`, `docs/ops/embedded-pg-evidence-2026-08-12.md`, `docs/ops/force-rls-cutover-evidence-2026-08-14.md` | Historical records (see section 5) |
| Generated portal | `docs/portal/index.html`, `docs/portal/index.json` | Published documentation |

**New guard baseline:** `scripts/audit/dev-credential-baseline.txt` lists these 21 files. Its purpose is ratchet-down (section 4), not approval.

---

## 3. Validity test (what was and was not done)

- Authenticated successfully to the disposable clone `t_s5_head` on 127.0.0.1:5433 as the database owner login, during the Session 8 authorisation probes (`forgery_probe.mjs`, `owner_escape_probe.mjs`, `pooling_probe.mjs`, `param_revoke_probe.mjs`). The probe scripts read the value from `WMPC_DISPOSABLE_DB_PASSWORD` and do not print it.
- Not attempted: the shared database on 5432 (the Session 2 and Session 7 notes say it is "the shared local DB"); any production or hosted database; any provider.
- The value was not stored in the repository. The local scratch copy lives outside the repository in `/tmp`, mode 0600, and is not part of any commit or artifact.

**Exposure note.** The Session 8 transcript contains a search result that printed the literal before redaction was applied. Treat the value as exposed in the session transcript as well as in Git history.

---

## 4. Scanners and CI

| Control | State | Verified? |
|---|---|---|
| gitleaks, full history (`ci.yml` job `secret-scan`, pinned 8.30.1, `.gitleaks.toml`, `.gitleaksignore`) | Present in CI | **UNVERIFIED for this value.** The release binary could not be downloaded (`EOF` from the release-asset host). Whether the default rules plus the repository's allowlists detect a database-URL password is not known |
| detect-secrets 1.5.0 (local, secondary) | Flags six current files as Basic Auth Credentials; also 64-hex digests in Session 7 evidence (not credentials) | Verified locally |
| **SEC-15 ratchet guard** (`scripts/audit/check-dev-credential-literal.mjs`, new this session) | Fails on any tracked file containing the token that is not in `scripts/audit/dev-credential-baseline.txt`. Added as a step in `secret-scan` | **Verified locally:** real repo exit 0 (21 of 21 in baseline); canary with a new file exit 1; clean tree exit 0. **Hosted CI not verified** (CI billing blocked) |

The guard does not scan Git history. History scanning remains with gitleaks, which is unverified in this sandbox.

**Test the owner should require:** a planted canary (synthetic credential, not the real one) in a branch, confirming that the hosted gitleaks job fails. Do not use the real credential as the canary.

---

## 5. What was changed, and what was deliberately left

**Changed in this session (committed in `0c24cbea`, `fbd1bf6d`, `1e15b59e`):**

1. `docs/ops/session-7/04-security-findings-register-2026-11-05.md`: the literal quotation in the SEC-15 evidence line is removed. A dated Session 8 correction and a status update are added below the entry. The original severity and status fields are unchanged. This is a correction to my own quotation, not an alteration of evidence.
2. `scripts/audit/check-dev-credential-literal.mjs` and `scripts/audit/dev-credential-baseline.txt`: new guard and ratchet baseline.
3. `.github/workflows/ci.yml`: one added step in `secret-scan` that runs the guard. YAML parsed locally.

**Deliberately not changed, and why:**

| Location | Why not changed now | Required before change |
|---|---|---|
| Live configuration (`docker-compose.yml`, `.env.example`, `backend/.env.example`, `ci.yml` `DATABASE_URL` lines, `backend/tests/setup.ts`, `README.md` examples) | Changing defaults before rotation breaks local tooling and does not reduce risk while the value is valid | Rotation (D-22) first, then replacement with environment variables and a secret store. Verified by local tests and by hosted CI |
| Scripts (`backend/scripts/*`, `scripts/audit/workflows.mjs`) | Same reason | As above |
| Historical evidence and archives (`docs/ops/*-2026-08-*.md`, `docs/archive/SESSION_35_AUDIT.md`, `docs/ops/dashboard-audit-2026-10-19.md`, `docs/ops/ci-workflow.yml`) | Standing instruction: preserve historical documentation and evidence; do not overwrite | Owner decision (D-22, option b below) |
| Generated portal (`docs/portal/index.{html,json}`) | Regenerated from sources; still republishes the historical documents above | Regenerate only after the historical-document decision. Never hand-edit |
| Git history | Standing instruction: do not rewrite history | Owner decision (D-22, option c) |

---

## 6. Corrections to the Session 7 register

- "7 occurrences in committed documents": **incorrect.** Count at HEAD `25c9d5da`: 25 lines in 9 committed files under `docs/`.
- "The Session 7 documents redact it": **incorrect.** Entry SEC-15 quoted the literal in its own evidence line. That quotation is removed in Session 8.
- Severity Low: **re-rating recommended** (section 1), pending D-22.

---

## 7. Rotation procedure (for the owner to authorise; not executed)

Run only on a server the owner has authorised. Do not run against production or the shared database without a written authorisation that names the server.

1. Inventory: list every database server where the login is valid. The Session 8 probe covers only the disposable clone.
2. Generate a new password from a secret store, not from a file in the repository or from this document.
3. For each authorised server, set the new password with the server's administrative tooling, in one change window. Record the change in a dated note (no value in the note).
4. Update every consumer (CI secret, local `.env` files on developer machines, secret store entries). Hosted CI cannot be verified in this sandbox, so the owner confirms the first hosted run.
5. Confirm the old value fails on each authorised server. Record the result without the value.
6. Only after rotation: remove the live-configuration occurrences listed in section 5 in a separate, tested commit.

---

## 8. Decisions required

| ID | Question | Recommendation |
|---|---|---|
| **D-22a** | Authorise rotation on the disposable clone (5433) only? | Yes, if the clone is used only for probes. Rotation there does not affect the shared database |
| **D-22b** | Historical documents and portal: keep the literal (preserve evidence), or redact with a dated note in each file? | Keep and document. Redacting dated evidence changes what was recorded. Decide explicitly |
| **D-22c** | Git history: rewrite (not permitted by the standing constraint without a new approval), or keep history and treat the value as public? | Keep history, rotate wherever valid, and treat the value as public. Any rewrite requires separate written approval |
| **D-22d** | Severity: accept Low, or re-rate to High until the owner confirms no shared or production use? | Re-rate to High now |
| **D-22e** | Confirm the hosted gitleaks job detects a planted canary (synthetic value, owner-run) | Required before stating that CI secret scanning works |

No decision above has been approved. None has been applied.
