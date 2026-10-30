# Worker and queue operations runbook

## Architecture and evidence boundary

Hosted WMPC runs `dist/worker.js` as an ECS service separate from the API. Redis/BullMQ carries five isolated queues:

| Operational key | Redis queue | Purpose |
| --- | --- | --- |
| `notifications` | `wmpc-notifications` | In-app, email and SMS dispatch |
| `subscriptions` | `wmpc-subscriptions` | Subscription renewals |
| `events` | `wmpc-events` | Customer event reminders |
| `windelsEvents` | `wmpc-windels-events` | WMPC-to-WINDELS integration delivery |
| `financialEvents` | `wmpc-financial-events` | Financial event consumer dispatch |

The integration and reminder queues are intentionally separate. BullMQ sends each job to one worker for a queue; processors cannot safely route by returning early for an unfamiliar job name.

Code and CI prove configuration, lifecycle behavior, queue isolation, authorization boundaries, and deterministic helpers. They do not prove production throughput or Redis/ECS availability until a hosted environment is deployed and observed under load.

## Health and metrics

The worker listens on `WORKER_HEALTH_PORT` (default `5001`):

- `GET /live` reports process liveness and turns unhealthy during shutdown.
- `GET /ready` requires completed processor startup and a bounded Redis `PING`.
- `GET /metrics` exposes queue counts by state and oldest waiting-job age in Prometheus format.

The endpoint is for private task-network and monitoring access; it must not be routed through the public ALB. ECS uses `/ready` for container health. Shutdown marks the process unavailable, stops accepting health traffic, drains BullMQ workers, closes queue clients, then closes Redis.

Alert when:

- `WmpcWorkerDown` fires for two minutes;
- `WmpcQueueDeadLetters` reports terminal failures;
- `WmpcQueueBacklogOld` reports a waiting job older than five minutes;
- the CloudWatch `worker-no-running-tasks` alarm fires.

CPU target tracking can increase workers from `worker_desired_count` to `worker_max_capacity`. Queue age remains the primary saturation signal: CPU can stay low during provider outages.

## Triage

1. Check ECS desired/running task counts and recent deployment events.
2. Call the private worker `/ready`; distinguish Redis failure from incomplete startup.
3. Inspect `/metrics` and identify the queue and state accumulating work.
4. Inspect worker logs using the job ID. Never paste payloads or credentials into tickets.
5. Check Redis reachability, memory and eviction metrics.
6. For provider work, verify provider status and timeouts before replaying.
7. Scale out only when processors are healthy. Scaling against a broken dependency amplifies retries.

## Dead-letter inspection and replay

Jobs exhausted after bounded exponential retries remain in BullMQ's `failed` state and are treated as dead letters. The API deliberately omits job payload data from responses.

An ADMIN or SUPER_ADMIN can list up to 100 records:

```text
GET /api/v1/admin/queues/{queueKey}/dead-letter?limit=50
```

Only a SUPER_ADMIN can replay a failed job:

```text
POST /api/v1/admin/queues/{queueKey}/dead-letter/{jobId}/replay
```

Before replay:

- identify and remediate the original cause;
- establish that the processor or downstream operation is idempotent;
- confirm the job belongs to the expected environment and queue;
- start with one job and verify its business-side outcome;
- retain the administrator, queue key, job ID, reason and outcome in the incident timeline.

The endpoint refuses missing jobs and jobs not currently failed. Never bulk-replay by directly manipulating Redis. For a large backlog, create an approved script with rate limits, dry-run output and a stop condition.

## Deploy and rollback

A deployment is healthy only when the ECS worker task passes `/ready` and backlog age trends down. During rollback, ECS sends SIGTERM and allows 60 seconds for draining. Do not terminate old tasks before replacement workers are ready.

If a release introduces poison jobs:

1. stop producers or disable the affected feature;
2. roll the worker task definition back;
3. allow active work to drain;
4. inspect dead letters and determine whether payload migration is needed;
5. replay only after the compatible processor is running.

Redis persistence is operational infrastructure, not the source of truth for financial events or WINDELS delivery audit rows. Use the relevant database audit/replay mechanisms if Redis data is lost.

## Website content indexing & scheduled promotion sweep

In addition to the five BullMQ queues, `startSweepSchedulers()` (`backend/src/jobs/sweeps.job.ts`, started by `startWorkers()` in `backend/src/worker.ts` when `PROCESS_ROLE=worker` or `PROCESS_ROLE=all`) runs `runWebsiteContentSyncSweep()` every **2 minutes** (with a non-blocking 5-second startup kick):

- **Scheduled content promotion**: Promotes due `BlogPost` and `BuilderDocument` (`kind = 'PAGE'`) items whose `published_at <= now` into active `SearchIndex` rows, and deactivates items rescheduled into the future. Note that customer-facing discovery (`backend/src/services/websiteContentDiscovery.service.ts`) also evaluates `published_at <= now` directly against PostgreSQL at query time, so accuracy never depends on a background timer tick.
- **Durable retry & restart recovery**: Failed `SearchIndex` writes are persisted in PostgreSQL (`entity_type = 'WEBSITE_SYNC_STATE', entity_id = 0, is_active = false`) alongside `lastFullReindexAt` and `lastSweepAt`, and retried with bounded attempts (`MAX_RETRY_ATTEMPTS = 4`) across server restarts without creating duplicate records (guarded by per-entity `pg_advisory_xact_lock`).
- **6-hour full reconciliation & runtime overlay sync**: Runs `reindexAllWebsiteContent()` on cold boot (`lastFullReindexAt === null`) or every 6 hours, and incrementally indexes newly discovered static routes/Help Center articles in between.
- **Multi-replica & API-only coordination**: `pg_try_advisory_xact_lock` plus a 90-second durable lease prevents duplicate sweeps across autoscaled worker replicas (`replicaCount: 1..4`) and allows `backend/src/index.ts` (`PROCESS_ROLE=api`) to act as an automatic zero-Redis fallback if no separate worker task is running.
