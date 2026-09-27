# Disaster recovery runbook

## Evidence status

WMPC has two separate DR evidence levels:

1. **Full-catalog logical restore evidence** runs in CI against real PostgreSQL. It takes one repeatable-read snapshot, copies every application table, restores into a fresh migrated database, and verifies row counts plus SHA-256 content equality for every table. JSON and Markdown evidence are retained for 30 days.
2. **Hosted recovery evidence** is produced only by the protected `Hosted disaster recovery drill` workflow against non-production AWS. It can restore an RDS snapshot or point-in-time recovery point into an isolated private database and run the shipped full-catalog verifier from ECS. It can also inject controlled API, worker, Redis, and RDS failures.

Repository configuration is not evidence that hosted recovery occurred. Until a credentialed workflow run exists, hosted RTO, hosted RPO, provider continuity, and infrastructure recovery remain **unproven**.

## Recovery objectives

| System | Target RPO | Target RTO | Recovery source |
|---|---:|---:|---|
| RDS PostgreSQL | 15 minutes | 60 minutes | RDS PITR, daily AWS Backup, cross-region copy |
| Upload objects | 24 hours | 4 hours | Versioned private S3; application reconstruction is documented separately |
| Redis/BullMQ | No durable business-data objective | 30 minutes | Rebuild service; replay from database audit/outbox sources where available |
| API/frontend/workers | 0 data loss | 30 minutes | Immutable images and Terraform/Helm reconciliation |

Targets are objectives, not measured claims. Every hosted drill records actual recovery duration and the age of the selected recovery point.

## Backup posture

- RDS automated backups retain 14 days by default and support PITR.
- AWS Backup creates daily recovery points, retains primary-region copies for 35 days, and copies them to `dr_backup_region` for 90 days.
- RDS storage, snapshots, SSM parameters, S3 objects, and backup vault recovery points are encrypted by AWS-managed or configured KMS keys.
- RDS is private, snapshots copy resource tags, automated backups survive instance deletion, and production deletion protection is enabled.
- Redis is not the system of record for financial state. Queue loss must be reconciled from durable database rows and audit mechanisms; do not claim Redis restore as database recovery.

## Protected environment configuration

Create a GitHub environment named `disaster-recovery`, require reviewers, restrict it to approved branches, and set:

| Variable | Purpose |
|---|---|
| `DR_AWS_ROLE_ARN` | OIDC role permitted to perform scoped staging DR actions |
| `DR_AWS_REGION` | Primary staging region |
| `DR_SOURCE_DB_IDENTIFIER` | Source non-production RDS identifier |
| `DR_DATABASE_URL_PARAMETER` | SSM parameter name/ARN containing the source database URL |
| `DR_ECS_CLUSTER` | ECS cluster used for private verifier execution |
| `DR_ECS_API_SERVICE` | API ECS service name |
| `DR_ECS_WORKER_SERVICE` | Worker ECS service name and source of verifier network settings |
| `DR_VERIFY_TASK_FAMILY` | Migration/backend task family containing the verifier image |
| `DR_REDIS_CLUSTER_ID` | Non-production ElastiCache cluster ID |
| `DR_EVIDENCE_BUCKET` | Private, versioned S3 bucket for verifier evidence |

The OIDC role needs narrowly scoped RDS restore/delete/snapshot/reboot, ECS task/service, SSM temporary-parameter, S3 evidence-object, IAM `PassRole`, and ElastiCache reboot permissions. No static AWS access keys are accepted.

## Full-catalog CI drill

The CI drill is intentionally independent of AWS and can catch logical restore regressions on every change:

```bash
cd backend
DR_EVIDENCE_DIR=/tmp/wmpc-dr-evidence \
DATABASE_URL=postgresql://wmpc:.../wmpc \
PG_ADMIN_URL=postgresql://postgres:.../postgres \
node scripts/pg-evidence/dr-restore-drill.mjs --all-tables
```

A pass requires every discovered application table to match its restored row count and content checksum. The evidence reports measured backup, restore, and total durations. Its zero-second logical RPO is relative to the repeatable-read snapshot boundary; it is not a hosted PITR claim.

The restore step applies the FORCE-RLS cutover to the restored database before verification. This is deliberate: migrations enable RLS and create the `tenant_isolation` policies, but the FORCE flips live in `backend/scripts/force-rls-cutover.sql`, so a database recovered by migrations alone is structurally perfect and **silently unisolated** for any connection that owns its tables. Recovering the isolation posture is part of recovering the database, not a later act of memory.

## Post-restore business integrity

Structural verification — row counts, content checksums, validated constraints, migration checksums — proves the rows came back. It cannot prove the *business* came back. A restore can satisfy every structural check while wallet balances disagree with their ledgers, orders sit PAID with no payment behind them, settlements are COMPLETED with no disbursement, or row-level security is no longer enforced.

`backend/scripts/dr-invariants.mjs` holds the shared invariant registry. Each invariant carries its SQL, a severity, and a pure `evaluate` function, and both verification paths import the same module — the hosted verifier inside the VPC and the CI step against the embedded restore:

```bash
cd backend
DATABASE_URL=postgresql://wmpc:.../wmpc_drill \
node scripts/pg-evidence/dr-business-invariants.mjs --context embedded-restore
```

| Category | Invariant | Severity |
| --- | --- | --- |
| financial | Wallet balances reconcile with completed ledger entries | CRITICAL |
| financial | No negative available, pending or frozen balance | CRITICAL |
| financial | Ledger `balance_before`/`balance_after` move by exactly the amount | WARNING |
| financial | COMPLETED settlements record a payment timestamp | CRITICAL |
| financial | Settlement net equals gross minus recorded deductions | CRITICAL |
| financial | Refunds never exceed their order total | CRITICAL |
| commerce | Paid and fulfilled orders have a successful payment or wallet debit | CRITICAL |
| commerce | No record is dated after the restore point | WARNING |
| tenancy | RLS is ENABLED **and** FORCED on every `tenant_id` table | CRITICAL |
| tenancy | Every `tenant_id` table still carries an isolation policy | CRITICAL |
| tenancy | Tenant-scoped orders reference a tenant that exists | WARNING |

Rules that the drill depends on:

- **A CRITICAL failure fails the drill.** The verifier exits non-zero and the evidence records `passed: false`. Do not promote the restore.
- **A query that cannot run is a failure, not a skip.** "We could not verify the money" must never be recorded the same way as "the money is intact".
- **Warnings are recorded, not fatal.** They describe conditions that need an owner before the next drill, not conditions that block recovery.

Running the invariants in CI against the embedded restore is what stops invariant SQL from rotting. A renamed column or dropped table would otherwise surface for the first time during a real recovery — the worst possible moment to learn that recovery verification is broken.

## Hosted restore drill

Dispatch **Hosted disaster recovery drill**, select `hosted-restore`, choose `snapshot` or `point-in-time`, and type `DRILL`.

The workflow:

1. verifies encryption, at least seven days of backup retention, and a latest restorable time;
2. creates a manual snapshot or selects an RDS PITR point;
3. restores an isolated, private RDS instance using the source subnet and security groups;
4. creates a short-lived SecureString target URL;
5. runs the exact release image as an ECS verifier task inside the VPC;
6. reads every restored table, computes a deterministic full-catalog manifest, validates migration checksums and confirms database constraints are validated;
7. runs the post-restore business integrity invariants (see above) against the restored database and fails the drill on any CRITICAL breach;
8. records measured RPO/RTO, the per-invariant integrity results, and stores redacted JSON evidence for 90 days;
9. deletes the restored instance, temporary SSM parameter and task definition; snapshots are deleted unless explicitly retained.

If verification or cleanup fails, treat the drill as failed. Confirm cleanup manually before retrying.

## Controlled infrastructure failure drills

The same workflow supports:

- `server-failure`: stops an API task and waits for ECS replacement/stability;
- `worker-failure`: stops a worker task and waits for replacement/stability;
- `redis-failure`: reboots the cache node and waits for Redis plus API/worker stability;
- `database-failure`: reboots RDS and waits for database plus API/worker stability.

Execute only against the protected non-production environment during an approved window. Watch user-facing synthetic checks and backlog age while the workflow runs. A stable ECS service alone does not prove business operations recovered; attach relevant smoke/monitoring evidence to the incident record.

## Corruption and accidental deletion

For suspected logical corruption or deletion:

1. stop or disable the mutating path without destroying evidence;
2. record the incident time and earliest known-good time;
3. choose a PITR target strictly before the bad mutation;
4. restore to an isolated instance—never overwrite the source;
5. run full-catalog verification and business-specific reconciliation;
6. have data and business owners approve the recovery point;
7. either promote through an approved DNS/secret change or export only reviewed rows back to the primary;
8. preserve audit logs and evidence, then rotate any temporary credentials.

## Region failure boundary

The current application topology is single-region. Cross-region database recovery points protect data, but there is no pre-provisioned warm application stack or automated DNS failover in the DR region. Therefore **regional application failover is not claimed**. Recovery requires applying Terraform in the DR region, restoring the off-site recovery point, deploying immutable images, rotating environment endpoints, and validating before DNS cutover. This limitation must remain visible in release certification until a real cross-region drill is executed.
