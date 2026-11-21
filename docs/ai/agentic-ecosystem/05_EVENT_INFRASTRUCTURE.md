# 05 — Event and Execution Infrastructure Assessment (Phase 0 Task 5)

**Verified:** 2026-11-21 at commit `ab59bff`. Method: read-through of `backend/src/queue/*`, `backend/src/jobs/*`, financial event machinery, and idempotency patterns.

## 1. Queues (BullMQ over Redis)

`backend/src/queue/queueNames.ts` defines **7 queues**:

| Queue key | Name | Producer | Consumer |
|---|---|---|---|
| notifications | `wmpc-notifications` | `backend/src/queue/queueProducers.ts` | `backend/src/queue/notification.worker.ts` |
| subscriptions | `wmpc-subscriptions` | `queueProducers.ts` | subscription renewal job chain |
| events | `wmpc-events` | `queueProducers.ts` | generic event consumers |
| windelsEvents | `wmpc-windels-events` | `queueProducers.ts` | `backend/src/queue/windels.events.worker.ts` |
| financialEvents | `wmpc-financial-events` | `queueProducers.ts` | `backend/src/queue/financialEvents.worker.ts` |
| aiWorkforce | `wmpc-ai-workforce` | `queueProducers.ts` | `backend/src/queue/aiWorkforce.worker.ts` |
| knowledgeSync | `wmpc-knowledge-sync` | `queueProducers.ts` | knowledge sync worker (`docs/AI_KNOWLEDGE_SYSTEM.md` §9) |

Safety properties verified in `queueNames.ts`: namespace isolation via `WMPC_QUEUE_NAMESPACE` prefix; BullMQ v6 naming constraint enforced; `assertTestQueueNamespace()` makes destructive operations (drain/obliterate) **impossible outside a `test*` namespace** — a strong existing control against accidental queue wipes.

## 2. Workers and retry / dead-letter behaviour

- `financialEvents.worker.ts`: 3 BullMQ attempts with exponential backoff cover transient errors; **terminal failures stay `DEAD` on the event row with ADMIN replay** — a real dead-letter pattern with a human-gated recovery path.
- `aiWorkforce.worker.ts`: opt-in (`AI_WORKFORCE_ASYNC !== 'true'` disables); job carries only `taskId`; `runQueuedTask` re-reads the row, re-plans, re-applies policy and claims with an atomic `updateMany` — **duplicate delivery cannot execute the same task twice**; retry accounting lives on the task row (`attempt_count`/`max_attempts`); worker never calls the LLM.
- `notification.worker.ts`, `windels.events.worker.ts`: domain consumers.

## 3. Scheduled jobs

`backend/src/jobs/`: `auctionLifecycle.job.ts`, `barcodeStudioBulk.job.ts`, `campaignDispatcher.job.ts`, `escrowRelease.job.ts`, `eventReminder.job.ts`, `eventTicketCleanup.job.ts`, `fraudScan.job.ts`, `fxSync.job.ts`, `instantWithdrawal.job.ts`, `knowledgeSync.job.ts`, `productSchedule.job.ts`, `smsDispatch.job.ts`, `subscriptionRenewal.job.ts`, `sweeps.job.ts`, `vendorPayout.job.ts` — 15 jobs, an existing cron/worker harness the roadmap can extend rather than replace.

## 4. Durable events and idempotency controls

- **Financial domain events:** durable `financial_domain_events` table, `event_key` deduplication, `deliveries[]` audit trail, registry `financialEventConsumers`; dispatch happens **only after the triggering transaction commits** (`onPostCommit` in `backend/src/config/database.ts`) — prevents phantom events.
- **Idempotency:** per-domain `windelsIdempotency` middleware; `content_applause.last_client_ref`; and on the AI path, `ai_agent_tasks.idempotency_key` (unique, SHA-256 of tenant+actor+client key) enforced by the database, checked at submit and claim.
- **Webhooks:** app-marketplace extensibility models in `backend/prisma/domains/09_platform_ecosystem_extensibility.prisma`; external payment webhooks via gateway adapters (`backend/src/services/gateways/`).

## 5. Observability infrastructure

- `infra/observability/` + `operations/observability/`; Grafana/Prometheus compose profile (`docker-compose.yml`, `OBSERVABILITY_METRICS_TOKEN`, `infra/bootstrap`).
- Worker/job failure logging present (`worker.on('failed')` in financial-events and ai-workforce workers); release gate writes evidence logs to `operations/evidence/`.
- **Status:** ✅ foundations; ⚠️ AI-specific dashboards (spend, task latency, approval queues) are Command Center scope (Milestone 8).

## 6. Assessment vs directive requirements

| Directive requirement (Milestone 4 / §19) | Existing control | Gap |
|---|---|---|
| Reliable event ingestion | durable financial events + BullMQ queues | ✅ reuse |
| Duplicate-event protection | `event_key` dedup; `idempotency_key`; atomic task claim | ✅ reuse |
| Retry + dead-letter handling | 3-attempt exponential + `DEAD` rows + admin replay (financial); task-row retry accounting (AI) | ⚠️ unify DLQ semantics for non-financial queues (G-09) |
| Authorized event-triggered tasks | queue consumers exist; **no event→agent-task binding registry** | ❌ build in Phase 4 with explicit authorization (G-07) |
| Uncontrolled retries (R14) | bounded `max_attempts` (3) on tasks; exponential backoff on events | ✅ reuse; keep bounded |
| Performance isolation (R18) | queue namespaces; AI worker concurrency 3 | ⚠️ per-agent concurrency caps to add (Phase 3) |
| Observability | metrics infra + worker logs | ⚠️ AI spend/health dashboards (Milestone 8) |

## 7. Conclusion

The event/execution substrate (durable events, deduped keys, bounded retries, dead-letter with human replay, test-namespace guards) is production-grade and directly reusable. Phase 4's "event-driven intelligence" is therefore an **authorization layer** (which events may wake which agents, under which policy) — not new plumbing.
