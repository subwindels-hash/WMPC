# Cross-client real-time synchronization: operations and rollout

## Status and scope

This implementation adds a database-backed transactional outbox and authenticated replay endpoint. Events carry invalidation metadata only; clients must reread the existing authoritative API and must never execute a payment, order, or inventory mutation because of an event.

Currently wired mutation families include products, inventory decrement/restock/adjustment, order and payment lifecycle, wallet balance updates, persisted in-app notifications, announcements, selected profile/account/role changes, feature-flag status, and persisted chat messages/read/moderation changes. Web and mobile reconnect/replay clients refresh these areas and mounted API-backed views. This is not yet a complete hook inventory for every settings/admin subsystem, vendor configuration, or every specialized real-time feature. Typing, call signaling, live-stream signaling, and auctions continue to use their existing ephemeral/feature-specific Socket.IO paths and do not have generic outbox replay guarantees.

No staging or production verification is represented by this document. Do not announce full acceptance until the staged scenarios below have been exercised against two authenticated clients with different role/tenant identities.

## Deployment

1. Back up the target database and confirm the release migration is included:
   `backend/prisma/migrations/20261022080000_realtime_event_outbox/migration.sql`.
2. Confirm production `REDIS_URL` is configured and reachable. The backend uses the existing Redis connection for the Socket.IO Redis adapter; production already requires Redis for background processing. With no Redis URL, local single-process Socket.IO still works, but cross-process socket fanout is not established.
3. Apply the additive database migration before rolling out code that writes to `realtime_events`:
   `cd backend && npm run db:migrate:deploy`.
4. Deploy the backend, then web and mobile. Web uses the existing API/socket origin configuration. Native mobile deployments must set the existing `EXPO_PUBLIC_API_URL` / `EXPO_PUBLIC_WS_URL` values to the same WMPC backend. Do not change business API origins or introduce platform-specific databases.
5. Check that `GET /api/v1/realtime/events` returns 401 without a valid session and returns a cursor response for a valid session. Verify socket authentication and Redis adapter logs on every API node.

The migration is additive. The old backend can be rolled back without dropping the table. Keep the table and event records during rollback; do not delete financial/business rows or replay a write command as part of recovery.

## Monitoring and recovery

The outbox dispatcher logs errors with the `[realtime]` prefix. Inspect these database signals (using a privileged read-only connection):

```sql
SELECT count(*) AS unpublished,
       min(now() - created_at) AS oldest_unpublished_age
FROM realtime_events
WHERE published_at IS NULL;

SELECT id, event_type, entity_type, attempts, locked_until, last_error, created_at
FROM realtime_events
WHERE published_at IS NULL
ORDER BY id
LIMIT 100;

SELECT date_trunc('hour', created_at) AS hour,
       count(*) AS appended,
       count(*) FILTER (WHERE published_at IS NOT NULL) AS published
FROM realtime_events
WHERE created_at > now() - interval '48 hours'
GROUP BY 1 ORDER BY 1 DESC;
```

The dispatcher retries failed delivery with bounded exponential delay. The oldest unpublished row blocks later cursor publication so a client cursor cannot skip an event that is still waiting for retry. If the queue is blocked, inspect `last_error`, DB connectivity, Socket.IO adapter/Redis connectivity, and the event's audience metadata. Restore Redis/API connectivity first; do not manually set `published_at` unless the event has been reconciled and the change is approved. Replay always rereads business data and does not rerun commands.

If a client cursor is corrupt, remove the browser key `wmpc:realtime:cursor:v1:<userId>` or the corresponding AsyncStorage key and reopen the application. This causes invalidations to replay; authoritative reads remain safe. Do not clear tokens or checkout idempotency keys as a realtime recovery action.

No automatic outbox retention job is enabled. `purgeRealtimeEvents` is not scheduled; retain records until cursor-retention policy and operational deletion are separately designed and reviewed.

## Staging verification checklist

Use a customer, vendor, tenant administrator, and platform administrator across two web/mobile sessions. Confirm all reads use the same tenant-aware `/api/v1` backend.

- [ ] Product create/edit/publish and inventory adjustment appear on the other platform without manual page reload; clients reread the catalog.
- [ ] Paying an order changes inventory, order status, and wallet/ledger views on the other platform; event replay itself never issues a mutation.
- [ ] Repeat the same checkout idempotency key through reconnect/retry and verify only one order/payment/debit exists.
- [ ] Persisted notifications and active announcements update, while draft announcements/private feature settings stay private to the permitted roles.
- [ ] A private message is delivered only to conversation participants; an unauthorized user cannot join the conversation or receive its invalidation.
- [ ] Disconnect network, make an authorized mutation from the other client, reconnect after more than one poll interval, and verify replay refreshes the relevant screens without a second transaction.
- [ ] Terminate/restart the mobile app and verify the authenticated account, server-backed orders, wallet, messages, and notifications remain authoritative after startup/replay.
- [ ] Attempt tenant/role changes while a socket is connected and confirm the old socket is disconnected/rejected on revalidation and the new identity is used after reconnect.
- [ ] Stop Redis in a non-production staging drill: writes should remain committed with outbox rows, live fanout should recover after Redis returns, and no business mutation should be repeated.

Record test data identifiers, outbox cursor IDs, API responses, timestamps, Redis/backend logs, and screenshots in the deployment change record. Test payment gateways in provider sandbox mode only.

## Rollback

1. Roll back web/mobile bundles first if their invalidation refresh causes client regressions; existing REST behavior remains unchanged.
2. Roll back the backend application to the previous build if needed. The migration is additive, so leave the table, grants, and policies in place. Do not run a down migration during incident response.
3. If realtime fanout is unavailable, continue using the authoritative REST APIs and manual screen refresh while recovering Redis/backend connectivity. Do not disable payment/order APIs to recover the outbox.
4. After the fix, verify unpublished event backlog drains in order and rerun the reconnect/idempotency/security staging checks before re-enabling the new clients.
