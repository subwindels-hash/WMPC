# Real-time sync — operations runbook

## 1. What runs where

| Component | Where | Health signal |
| --- | --- | --- |
| Outbox table `realtime_events` | PostgreSQL | rows with `dispatched_at IS NULL` |
| Dispatcher | backend process (interval 1 s, post-commit wake-up) | log line `[realtime] dispatcher started` |
| Socket.IO namespace | same HTTP server, path `/socket.io` | `GET /api/v1/realtime/health` |
| Replay API | `GET /api/v1/realtime/events?since=&limit=` | 200 + envelopes |
| Web client | browser (`socket` → SSE → polling) | `realtime.status` in Redux |
| Mobile client | app (`socket`, AppState aware) | `RealtimeSnapshot.status` |

## 2. Dashboards and alerts to watch

- `realtime_outbox_pending` — should hover near zero; sustained > 100 for 5 min means
  the dispatcher is not keeping up.
- `realtime_outbox_dead` — any non-zero value is an incident (events exhausted 8
  attempts).
- `realtime_dispatch_seconds` — p95 should stay < 2 s (the poll interval).
- `realtime_socket_connections` — sudden drop = deploy or proxy problem.
- Client-side `realtime.reconnects` / `lastError` (web store, mobile snapshot).

## 3. Triage queries (read-only)

```sql
-- backlog
SELECT count(*) FILTER (WHERE dispatched_at IS NULL) AS pending,
       count(*) FILTER (WHERE dead_at IS NOT NULL)   AS dead,
       max(id)                                        AS latest
FROM realtime_events;

-- oldest undispatched events
SELECT id, type, tenant_id, attempts, created_at
FROM realtime_events
WHERE dispatched_at IS NULL
ORDER BY id
LIMIT 20;

-- dead letters with their last error
SELECT id, type, tenant_id, attempts, last_error
FROM realtime_events
WHERE dead_at IS NOT NULL
ORDER BY id DESC
LIMIT 20;
```

Run them as a super-admin (platform) identity; a tenant-scoped session sees only that
tenant's rows.

## 4. Recovering a stuck dispatcher

1. Confirm the process is alive (`[realtime] dispatcher started`, no restart loop).
2. If `attempts` is climbing with the same `last_error`, fix the cause (usually a bad
   payload shape or a broadcast failure) before re-driving.
3. Wake the dispatcher for a specific event:

```sql
UPDATE realtime_events
SET dispatched_at = NULL, dead_at = NULL, attempts = 0, last_error = NULL,
    next_attempt_at = now()
WHERE id = <event_id>;
```

   The next tick (≤ 1 s) claims and re-broadcasts it. Re-delivery is safe: clients
   de-duplicate on `id`.

4. If the whole backlog needs replay, reset `dispatched_at` for the affected range and
   watch `realtime_outbox_pending` fall to zero. Clients that missed the burst will
   also recover on their next reconnect via `?since=`.

## 5. Client not receiving updates

1. Check `GET /api/v1/realtime/health` → `{ outbox: { pending, latestEventId } }`.
2. Confirm the client's `since` cursor advances: a client stuck at the same cursor is
   not acking (a socket that never connects will fall back to polling after ~10 s).
3. Verify the room the client joined matches the event audience (see the table in the
   development doc). A customer is never in `role:ADMIN`, and a plain user is never in
   `tenant:<id>` for private events.
4. `realtime:subscribe` rejections are logged with the room list — those are expected
   when a client asks for a room it is not entitled to.

## 6. Deployment / rollback

- **Deploy**: run the migration, then roll the API. New API + old clients is safe
  (events are additive); old API + new clients is safe (clients poll and get 404 →
  keep request/response behaviour).
- **Rollback**: stop the dispatcher (process env flag) and redeploy the previous
  backend. Clients fall back to normal REST reads. The outbox table can stay in place;
  dropping it is only necessary to fully remove the feature.
- **Data**: no business table is touched by a rollback. Wallet, orders and bookings
  were never sourced from events.

## 7. Retention

`realtime_events` is operational data. A nightly job should delete dispatches older
than the longest client recovery window (default: keep 14 days):

```sql
DELETE FROM realtime_events
WHERE dispatched_at IS NOT NULL
  AND dispatched_at < now() - interval '14 days';
```

Never delete undispatched or dead-lettered rows as part of retention.

## 8. Escalation

| Symptom | First action | Owner |
| --- | --- | --- |
| pending > 100 for 5 min | check dispatcher process + last_error | backend on-call |
| dead letters | inspect payload, fix producer, re-drive | backend on-call |
| clients reconnecting in a loop | check proxy/websocket upgrade and JWT expiry | platform on-call |
| private event seen by wrong user | treat as a security incident: capture envelope id, revoke room policy, notify security | security on-call |
