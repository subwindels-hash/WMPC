# Production Database Recovery Requirements (Task 4) — 2026-11-05

**Status: BLOCKED.** A disposable, production-*equivalent* rehearsal has been
executed locally (separate embedded PostgreSQL instance, see
`backend/scripts/pg-evidence/global-logistics-restore-rehearsal.mjs`), but no
authorized production or production-equivalent managed environment has been
restored. Production recovery readiness must not be claimed until §5 is done.

## 1. Backup requirements (production)
- Managed PostgreSQL with **point-in-time recovery** (WAL archiving) or, at
  minimum, automated daily base backups plus WAL retention ≥ 7 days.
- Backups encrypted at rest, stored in a separate account/region from the
  primary, with access limited to a named recovery role (not the application
  role `wmpc`, never `wmpc_runtime`).
- Backup success/failure alerting; a backup that has never been restored is
  treated as nonexistent.
- Pre-change snapshots before every production migration, retained until the
  change window closes.

## 2. Retention policy
| Class | Retention |
|---|---|
| Daily backups | 14 days |
| Weekly backups | 8 weeks |
| Monthly backups | 12 months |
| Pre-migration snapshots | Until change verified + 7 days |
| Audit-relevant restores (legal hold) | Per counsel instruction; audit tables are append-only and restores must not rewrite them |

## 3. Recovery objectives (targets, not yet evidenced in production)
- **RPO:** ≤ 15 minutes (PITR) — aspirational until WAL archiving is proven.
- **RTO:** ≤ 4 hours for full platform restore; ≤ 1 hour for read-only
  forensic restore of audit tables.
- Objectives are **NOT TESTED** against production infrastructure.

## 4. Restore procedure (rehearsed locally; adapt tooling in production)
1. Provision a **separate** instance (never restore over the primary).
2. Restore base backup + WAL to the target time (or load the checksummed
   COPY backup used by the rehearsal script).
3. Run all migrations with `scripts/pg-evidence/apply-migrations.mjs`
   (145 migrations at the time of writing, incl. F-02/F-04) and confirm the
   runner's least-privilege exceptions are re-applied.
4. If loading data manually: load with FK triggers deferred
   (`session_replication_role=replica`), then **realign every identity
   sequence** (`setval` to MAX(id)) — the rehearsal proved inserts collide
   without this step.
5. Verify before cutover: migration count, RLS enabled/FORCE on registry
   tables, trigger inventory, runtime-role privileges (no DELETE on
   registry audit, no UPDATE/DELETE on `audit_logs`), FK orphan checks,
   sequence values, and application smoke tests.
6. Cut over by connection-string change only after verification; keep the
   pre-restore instance untouched for forensics.

## 5. Production gate (all required, none currently evidenced)
- [ ] Authorized restore rehearsal in a production-equivalent managed
      environment, timed against RTO/RPO targets.
- [ ] Documented rollback decision tree (migrations are forward-only; the
      `LOGISTICS_COUNTRY_ADMIN` enum value cannot be dropped safely —
      rollback means restore, not down-migration).
- [ ] Named recovery owner + on-call runbook sign-off.
- [ ] Backup alerting demonstrated end-to-end.

Until every box is checked: **production recovery readiness = BLOCKED.**
