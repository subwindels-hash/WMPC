# SEC-15 — Owner inventory and rotation runbook (D-22, "owner inventory first")

**Status: OPEN. Treated as compromised. No rotation, test, or connection has been made in this step.**
**Authorisation recorded:** D-22 answered "Owner inventory first, no action" (Session 9 decision request, 2026-11-05).
**Companion:** `02-sec-15-credential-exposure-2026-11-05.md`. The credential value is not recorded here, and must not be pasted into this document, tickets, or chat.

---

## 1. Working assumption

The development credential is **compromised** for planning purposes:

- It appears in 29 commits across all refs (28 before the Session 8 redaction commit), 25 distinct paths in history, and 22 tracked files at the Session 7 base (21 now).
- It authenticates to the disposable clone (127.0.0.1:5433). Other servers are **unknown**: no test was made against shared (5432) or any production system, by instruction.
- Repository history cannot be rewritten (standing constraint). Anyone with a copy of the repository can read the value.

Therefore the goal is not only "rotate where we know", but "make sure old copies cannot authenticate anywhere they are accepted".

## 2. Inventory to be completed by the owner

Record one row per place the credential could be accepted. Do **not** include the value. Where you do not know, write "unknown" — an unknown row is a finding, not a gap to hide.

| # | System (name, host, port) | Environment | Login / role name used | Who has administrative access | Known consumers (CI job, compose service, developer machines, scripts) | Accepts the credential today? (yes / no / unknown) | Test method used to answer | Date checked | Rotation owner |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Disposable clone | Local sandbox 127.0.0.1:5433 | owner login (from repo docs) | owner | probe scripts (Session 8) | **yes** (Session 8 probes) | probe connection | 2026-11-05 | owner |
| 2 | Shared local database | 127.0.0.1:5432 | | | | unknown | | | |
| 3 | Docker compose service | developer machines | | | `docker-compose.yml` | unknown | | | |
| 4 | CI service container | GitHub Actions (hosted) | | | `.github/workflows/ci.yml` | unknown | | | |
| 5 | Staging database | | | | | unknown | | | |
| 6 | Production database | | | | | unknown | | | |
| 7 | Backup or restore drill targets | | | | `backend/scripts/*`, drill records | unknown | | | |
| 8 | Developer `.env` files | each developer machine | | | `.env.example` copies | unknown | | | |
| 9 | Any hosted DB provider or preview environment | | | | | unknown | | | |
| 10 | Other | | | | | unknown | | | |

**Questions the owner must answer for each row:**

1. Is this server reachable from outside the developer's machine?
2. Does any other person, service or automated tool know the password?
3. Was the password ever stored in a secret manager, a CI secret, or a shared password vault?
4. Is there any logging, monitoring or backup that would contain the connection string?

## 3. Test rule (for the inventory)

- Test a credential only on a system you own or are authorised to test, and only with a login that does not change data (for example a connection that runs `SELECT 1` and closes).
- Do not use a test that could lock accounts, trigger alerts that page others, or change state.
- Record the method and the result, never the value.

## 4. Rotation runbook (run only after the inventory is complete and each row is authorised)

For each row marked "yes" or "unknown" that is reachable:

1. **Freeze.** Note the current date and the affected system. Notify consumers listed in the inventory.
2. **Generate a new secret** from the secret manager or a password generator outside this repository. Do not put it in a file, a commit, a ticket, or a chat message.
3. **Set the new secret** on the server with the server's administrative tooling. Use one change window per environment. Keep the old value working only as long as the change window requires, and record the time.
4. **Update every consumer:** CI secret store, developer `.env` files (instruct developers; do not copy values across chat), secret manager entries, deployment configuration.
5. **Verify.** Confirm the new secret works for each consumer (for example one `SELECT 1`). Confirm the old secret **fails** on that server. Record both results without values.
6. **Clean up references.** Remove the value from live configuration in a separate, tested commit (`docker-compose.yml`, `.env.example`, `backend/.env.example`, `.github/workflows/ci.yml`, `backend/tests/setup.ts`, scripts). Each of these changes must be proven by a test or a CI run before it is merged.
7. **Record.** Add a dated note to the register (SEC-15) with: system, environment, date, operator, verification result. No value.

## 5. What this runbook does not do

- It does not rewrite Git history (standing constraint). Old commits keep the value. The rotation makes those copies inert only where it is applied.
- It does not cover the Session 8 historical evidence files, which still contain the literal (D-22c). Owner decision.
- It does not cover the generated portal output until the historical documents decision (D-22c) is taken and the portal is regenerated.

## 6. Acceptance for closing SEC-15

SEC-15 can be closed only when all of these are true and evidenced:

- Every "yes" or "unknown" row is either rotated and verified, or shown to be a system that no longer exists.
- The old credential fails on every reachable server.
- No live configuration file (section 4, step 6) contains the literal.
- The CI guard (`scripts/audit/check-dev-credential-literal.mjs`) passes with an empty baseline.
- A canary test shows that the hosted gitleaks job fails when a synthetic credential is committed (owner-run; D-22e).
- The owner records the history decision (D-22c). Whatever the decision, the value is treated as public.

Until then SEC-15 remains **OPEN** and the release status is unchanged.
