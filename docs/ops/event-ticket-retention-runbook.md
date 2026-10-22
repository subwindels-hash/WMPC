# Event ticket retention and cleanup runbook

## Policy

WMPC uses a durable PostgreSQL cleanup schedule for each event ticket type. The worker starts with the normal hosted workers, runs immediately, and then sweeps every 15 minutes. Redis is not the source of truth for this work.

- **Ended events:** 30 local calendar days after the official `end_time`, using the event's IANA `time_zone`.
- **Cancelled events:** 90 local calendar days after `cancelled_at`. Cancellation is never treated as event completion.
- **Rescheduled events:** the existing schedule is recalculated from the updated official end time and zone. A claimed worker re-reads that schedule before doing destructive work.
- **Draft/reverted events:** cleanup is deferred as `EVENT_NOT_OFFICIAL`.

Timestamps are UTC instants. The configured zone controls local calendar-day arithmetic. DST gaps and repeated wall times resolve to the later safe instant, preventing early deletion.

Example: an event ending at 18:00 in `Africa/Lagos` on 10 October 2026 has a cleanup boundary of 18:00 on 9 November 2026 (`2026-11-09T17:00:00Z`).

## What the worker changes

1. At the due boundary, it sets the ticket type to `DELISTED` and archives linked ticket products. Public event reads and both purchase paths only accept `ACTIVE` ticket types.
2. It checks active retention policies, disputes, refunds, payment state, escrow, and vendor settlements. A hold defers destructive work but does not make the listing public again.
3. **No purchases and `quantity_sold = 0`:** the delisted ticket-type/inventory row is permanently deleted. A quantity/purchase mismatch instead defers for reconciliation.
4. **Any sold, refunded, cancelled, or checked-in purchase:** the ticket type remains as an internal tombstone. QR data is removed and access is revoked, but the purchase row, order reference, ticket code, amount, status, check-in timestamps, orders, payments, wallet entries, refunds, disputes, and settlements are retained.
5. Completion/deferral/failure and the cleanup job update share a transaction with an `audit_logs` entry. There is no cascade from the cleanup table to any business record.

The cleanup does not anonymize buyer data. Existing data-subject-rights and legal-retention processes remain authoritative for that decision.

## Durable states and retries

- `SCHEDULED`: waiting for `scheduled_for`.
- `PROCESSING`: claimed with a unique token and five-minute lease. An expired lease can be reclaimed after a crash.
- `DEFERRED`: safety or administrator hold. Operational holds are rechecked; a retention-only hold wakes at its deadline. A null retry date is an indefinite legal/admin hold.
- `FAILED`: the last error, attempt count, and `next_retry_at` are stored. Retries use exponential backoff capped at 24 hours.
- `COMPLETED`: terminal and never processed again. `outcome` is `DELETED`, `ARCHIVED`, or `ALREADY_ABSENT`.

Each run discovers/synchronizes at most 100 events and claims at most 100 tickets (default 50). Financial ID queries are chunked at 500 IDs. Cross-replica claims are conditional updates, so only one worker owns an attempt.

## Administrator controls

All endpoints are under `/api/v1/events` and require a bearer token.

- `GET /admin/ticket-cleanup`: paginated schedules and outcomes. Filters: `status`, `eventId`, `dueBefore`, `page`, `limit`. Available to `ADMIN`, `SUPER_ADMIN`, and `CONTROL_ADMIN`.
- `GET /admin/ticket-cleanup/summary`: counts by state, currently due count, oldest due boundary, and last successful processing time.
- `POST /admin/ticket-cleanup/:id/override`: `SUPER_ADMIN` only. A reason is mandatory and is written to the audit log.

Override body for a timed or indefinite hold:

```json
{
  "action": "DEFER",
  "reason": "Legal hold WMPC-2026-123 pending counsel review",
  "deferUntil": "2027-01-15T00:00:00.000Z"
}
```

Omit `deferUntil` for an indefinite hold. Use the following body to make a failed/deferred row eligible again; the normal retention and safety checks still apply, and this cannot force early deletion:

```json
{
  "action": "RETRY",
  "reason": "Dispute resolved and settlement reconciliation verified"
}
```

There is intentionally no force-delete override. Completed jobs cannot be overridden.

## Staging acceptance procedure

Run the locked backend checks and apply migrations to a disposable staging database:

```bash
npm --prefix backend ci
npm --prefix backend run db:generate:offline
npm --prefix backend run db:migrate:baseline:check
npm --prefix backend run typecheck
npm --prefix backend run lint
npm --prefix backend test
npm --prefix backend run db:migrate:deploy
```

Use staging fixtures to verify all of the following against database rows, not only API responses:

1. One second before `scheduled_for`, listings, QR data, and purchases are unchanged.
2. At the boundary, an unsold listing is removed; its cleanup and audit rows remain.
3. A sold listing is delisted and its QR/access is revoked, while its purchase, order, payment, check-in, and transaction references remain unchanged.
4. Pending disputes, refunds, payments, escrow/settlements, and a longer active `RetentionPolicy` each produce `DEFERRED` and no destructive access change.
5. Completed refunds/cancellations follow the same safe archive path without changing refund history.
6. Rescheduling moves the boundary; cancellation uses the separate 90-day anchor; DST fixtures match `eventTicketRetention.test.ts`.
7. Stop and restart the worker. Due rows resume without administrator action. Expire a processing lease to prove recovery.
8. Inject a failure, verify `FAILED` plus `next_retry_at`, then retry and confirm no duplicate deletion, access update, or completion audit.
9. Run two workers against the same staging database and confirm only one claim owns a ticket attempt.
10. Confirm tenant isolation under the normal FORCE-RLS staging posture and verify only authorized roles can read or override schedules.

Production deployment requires this staging evidence, a verified backup/restore point, migration review, and normal release approval. This runbook does not itself certify those steps.

## Production monitoring and incident response

Alert on sustained growth in `dueNow`, any oldest due boundary materially older than the sweep interval, repeated `FAILED` attempts, and lack of `lastSuccessfulAt` when eligible work exists. Worker logs use the `[EventTicketCleanup]` prefix.

For a suspected safety issue, pause the affected rows with a reasoned `DEFER` override. Do not manually delete ticket types, purchases, or related products. Preserve the cleanup/audit rows for investigation.

The rollback script is `backend/scripts/event-ticket-cleanup-rollback.sql`. It removes the feature schema but **cannot restore permanently deleted unsold inventory or revoked QR artefacts**. Use only after the cleanup is paused and a backup/recovery plan has been approved.
