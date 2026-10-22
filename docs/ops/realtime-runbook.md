# Real-time platform sync — operations runbook

Covers the transactional outbox (`realtime_events`), the dispatcher and the
client transports introduced for web ⇄ mobile synchronization. Read with
[`docs/development/realtime-web-mobile-sync.md`](../development/realtime-web-mobile-sync.md).

---

## 1. Deploy order

The change is additive: one table, one router, one dispatcher loop, and
publish calls that are wrapped in `try/catch` so a notification problem can
never fail a business request.

1. **Migration** — `npx prisma migrate deploy` (applies
   `20261022120000_realtime_platform_sync`). Safe while old code is running:
   nothing reads the table yet.
2. **Backend** — deploy the API. The dispatcher starts with the process
   (`startRealtimeDispatcher`, skipped when `NODE_ENV=test`).
3. **Web** — deploy the frontend. `RealtimeSync` mounts inside the existing
   `Providers`; if the socket cannot connect the app behaves exactly as before.
4. **Mobile** — ship the store build. The bridge is headless; screens refresh
   only through `useRealtimeRevision`.
5. **Smoke** — `GET /api/v1/realtime/health` (admin) returns
   `outbox.pending ≈ 0` and growing `dispatcher.delivered`.

Feature-flag note: neither client requires a flag to be safe; if operations
need to silence live updates in an incident, stop the dispatcher (step 5 of
*Rollback*) — the API and both apps keep working from normal reads.

## 2. Monitoring

| Signal | Where | Healthy | Alert |
| --- | --- | --- | --- |
| `outbox.pending` | `GET /api/v1/realtime/health` | < 50, draining | > 500 for 5 min, or rising monotonically |
| `outbox.failed` | same | 0 | > 0 sustained 10 min |
| `outbox.dead` | same | 0 | **any** value > 0 (page) |
| `dispatcher.delivered` | same | increasing | flat while `pending` > 0 |
| `dispatcher.lastError` | same | null | any value repeated across 3 polls |
| `latestEventAt` | same | within seconds of the last write | stale > 10 min during business hours |
| socket count | `connectedSocketCount()` in the socket layer | proportional to sessions | sudden 0 while web traffic continues |
| 5xx on `/realtime/*` | request logs / APM | ~0 | > 1% for 5 min |
| Dispatcher ticks | process log `[realtime] dispatched=…` | 1/s | absent > 2 min |

Recommended Prometheus export (wrapping the same numbers):

```
wmpc_realtime_outbox_pending
wmpc_realtime_outbox_dead
wmpc_realtime_dispatcher_delivered_total
wmpc_realtime_socket_connections
```

## 3. Routine checks

```bash
# is the queue draining?
curl -s "$API/api/v1/realtime/health" -H "Authorization: Bearer $ADMIN_TOKEN" | jq .data

# what is stuck? (admin psql)
SELECT id, type, status, attempts, next_attempt_at, last_error
FROM realtime_events
WHERE status IN ('PENDING','FAILED','DEAD')
ORDER BY id
LIMIT 50;
```

If `PENDING` rows are not moving:

1. Is the dispatcher alive? (log line every second, or `dispatcher.ticks` in health)
2. Are rows `FAILED` with a `last_error`? A room-resolution or broadcast throw
   keeps retrying with backoff (2 s → 300 s, dead-letter after 8 attempts).
3. If errors mention **row-level security**, the writer was not in a valid
   tenant/platform context — check the producer (see §5).

## 4. Replay / catch-up for a client

Support can replay history for one account without exposing anyone else's data:

```bash
curl -s "$API/api/v1/realtime/events?since=0&limit=200" -H "Authorization: Bearer $USER_TOKEN"
```

The endpoint applies the same `canReceiveEvent` filter as live delivery, so the
response only contains that account's rows plus public topics. `meta.latest` is
the cursor to resume from; `meta.fullSyncRequired` means "re-read the lists".

Clients do this automatically on reconnect, focus/resume, and every 10–15 s
while in polling fallback.

## 5. Incident playbooks

### A. Events queued but not delivered

* `pending` climbing, `dispatcher.delivered` flat → dispatcher not running.
  Restart the API; it drains on startup. No data is lost.
* `failed` climbing → inspect `last_error`. A `broadcast` failure usually means
  the socket server is down; the API still serves reads, and clients catch up
  via HTTP. Fix the socket layer and the queue drains.
* `dead` > 0 → the payload or audience is malformed. Read the row, correct the
  producer, then requeue:

```sql
UPDATE realtime_events
SET status = 'PENDING', attempts = 0, next_attempt_at = now(), last_error = NULL
WHERE id = <id>;
```

### B. A device shows stale data

1. Confirm the account's socket is connected (`userSocketCount(userId)`).
2. Ask the client to reload — the app catches up on focus/resume.
3. If the row is `DISPATCHED` but the client missed it: the client's cursor is
   behind; the replay endpoint will fix it on the next connection.
4. If no row exists for the change: the producer did not publish (see §6).

### C. Suspected data leakage in an event

1. Immediately stop the dispatcher (see rollback step 5) so nothing new is sent.
2. Identify the event family and check `audience` in the row. Private families
   (`wallet.*`, `notification.*`, `order.*` for a single user) must not carry
   `backOffice` and must never target a `tenant:` room.
3. Purge the queued rows for that family and rotate any credential that appeared
   in a payload (sanitisation should have prevented it — treat as a defect).
4. Record the incident; the audit tables remain the record of the admin action.

### D. Announcement/feature event lost

Both are platform-global (`tenant_id = NULL`). They are written under the
platform service identity; a NULL-GUC writer is rejected by FORCE RLS. If a
producer logs `publish failed (non-fatal) … row-level security`, it is running
outside a tenant/platform context — fix the producer, not the policy.

## 6. Adding a new event (checklist)

1. Add the canonical name to `REALTIME_EVENTS` in `backend/src/realtime/eventCatalog.ts`.
2. Give it a default audience in `defaultAudience` (narrow by default).
3. Publish after commit (`publishRealtime`) — or inside the transaction
   (`publishRealtimeInTx`) when the event must not exist without the write.
4. Pass a `discriminator` if the same aggregate can change repeatedly
   (otherwise the unique `event_key` suppresses later states).
5. Map it to a client domain in **both** `realtimeSlice.ts` files.
6. Add a unit test to `backend/tests/realtimeSync.test.ts` (audience + rooms).

## 7. Rollback

Fastest → most invasive:

1. **Stop notifications only** — remove the dispatcher from the process
   (`startRealtimeDispatcher()` call) or scale the API down to a version without
   it. Events accumulate; clients revert to normal request/response behaviour.
2. **Disable clients** — redeploy the previous web bundle / mobile build. Both
   clients tolerate a silent backend; nothing else depends on `realtime:event`.
3. **Disable the endpoints** — unmount `router.use('/realtime', realtimeRoutes)`.
   Existing clients then 404 on catch-up and fall back to a full re-read.
4. **Drop the table** — `DROP TABLE realtime_events;` (and the enum). Only after
   1–3, because the dispatcher will error on a missing table.
5. **Restore data** — none required: no existing table was modified and no
   business record depends on an event.

## 8. Recovery after an outage

* **API restart (crash/scale-down).** The outbox is durable; the dispatcher
  resumes from `PENDING`. Clients reconnect with exponential backoff and replay
  from their stored cursor. No action needed.
* **Database failover.** The outbox is in the same database as the business
  data, so it fails over atomically. On promotion, restart the API; queued rows
  drain in id order.
* **Redis/queue outage.** The realtime path does **not** use Redis or BullMQ,
  so it keeps working while the job queues are down.
* **Extended outage (hours).** Clients may hold an old cursor. Replay is capped
  at 500 rows per call and the client re-requests with the returned cursor until
  caught up; when `fullSyncRequired` is set, the client performs a bounded
  re-read of the affected lists instead of replaying unbounded history.
* **Cursor corruption / storage cleared.** A client with no cursor starts at 0,
  receives the newest page and then converges; `meta.fullSyncRequired` triggers
  the full re-read.

## 9. Capacity notes

* One row per committed change; the table is append-only today, so plan a
  retention job (`DELETE FROM realtime_events WHERE status='DISPATCHED' AND
  created_at < now() - interval '30 days'`; keep the max id as the replay
  floor, and publish the floor to clients as `fullSyncRequired` when their
  cursor is older than it).
* The dispatcher claims in batches of 100 per tick; scale ticks with replicas
  (claims are idempotent but delivery is at-least-once, so run **one** dispatcher
  per environment unless you accept duplicate broadcasts — clients deduplicate).
* Socket memory is per connection, independent of the outbox; the outbox only
  touches the database.
