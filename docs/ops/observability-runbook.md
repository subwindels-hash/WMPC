# WMPC Production Observability Runbook

## Scope

WMPC deploys Prometheus, Alertmanager, Grafana, PostgreSQL Exporter, Redis Exporter and Node Exporter. The stack monitors the API, infrastructure, database, Redis/queues, process health and alert state without sending telemetry to an external observability SaaS.

## Start locally

```bash
export GRAFANA_ADMIN_PASSWORD='use-a-secret-manager-value'
docker compose --profile observability up -d
```

| Service | Local URL |
|---|---|
| Grafana | http://localhost:3001 |
| Prometheus | http://localhost:9090 |
| Alertmanager | http://localhost:9093 |
| WMPC metrics | http://localhost:5000/api/v1/observability/metrics |

The API must run on host port 5000 for the local Compose profile. Production should replace the Prometheus target with Kubernetes/ECS service discovery.

## Production security

1. Generate at least 32 random bytes for `OBSERVABILITY_METRICS_TOKEN` and store it in the approved secret manager.
2. Mount the token into Prometheus and enable `authorization.credentials_file` in `prometheus.yml` through the deployment overlay.
3. Keep Grafana and Prometheus private behind SSO/VPN or an authenticated ingress.
4. Set `GRAFANA_ADMIN_PASSWORD` from a secret; never put it in Git.
5. Add an approved **internal** Alertmanager receiver in a deployment overlay. The committed default intentionally does not transmit alerts outside WMPC.
6. Restrict exporter ports to the observability network.

## Dashboards

The provisioned **WMPC Production Overview** contains:

- API target availability
- Requests per rolling window
- Error percentage
- Average latency
- Node heap consumption
- Traffic by normalized route
- Responses by status class
- PostgreSQL availability
- Redis availability
- Backend uptime
- Firing alert count

Provisioning files are in `infra/observability/grafana/`.

## Commercial health metrics

Every technical metric above can be green while the business is broken: the
API can serve fast 200s while no payment succeeds and no vendor is paid.
`backend/src/services/businessMetrics.service.ts` closes that gap.

| Metric | Meaning |
|---|---|
| `wmpc_payment_failure_rate` | Failure percentage over the recent payment window |
| `wmpc_payments_total{outcome=...}` | Succeeded / failed / pending payments in the window |
| `wmpc_settlements_stuck` | Settlements unpaid past the stuck threshold — vendors waiting on money |
| `wmpc_settlements_by_state{state=...}` | Failed/reversed and held-for-review settlements |
| `wmpc_settlement_oldest_unpaid_age_seconds` | Age of the oldest unpaid settlement |
| `wmpc_refunds_pending` / `wmpc_refunds_aged` | Refund backlog, and the part past the customer promise |
| `wmpc_orders_awaiting_fulfilment` / `wmpc_orders_fulfilment_aged` | Fulfilment backlog and breaches |
| `wmpc_provider_success_rate` / `wmpc_provider_availability` | Latest provider health feed reading, per provider |
| `wmpc_operational_alerts_active{severity=...}` | Unresolved operational alerts |
| `wmpc_support_tickets_open` | Open or in-progress support tickets |

These are served from the same `/api/v1/observability/metrics` scrape, so
there is no second pipeline to operate.

### Collection safety

Business gauges read financial tables, so collection is cached for 30
seconds, bounded by a 5-second timeout, and runs under an explicit
platform-observability service identity (cross-tenant totals must not be
hidden by RLS — a platform-wide outage would otherwise look like zero
problems).

A failed collection **never fails the scrape**. It serves the previous
snapshot and increments `wmpc_business_metrics_collection_errors_total`.

### Why staleness is itself an alert

`wmpc_business_metrics_stale` and `wmpc_business_metrics_age_seconds` are
exported unconditionally, including when collection has never succeeded. If
the exporter went quiet on failure, every commerce panel would flatten to
zero and read as "no failed payments, no stuck settlements" — a false
all-clear during exactly the incident you need to see.

When `WmpcBusinessMetricsStale` fires, treat **every green commerce panel as
unverified** until it clears. One failed collection does not trip it; a
sustained blind spot does.

## Alerts

| Alert | Trigger | First response |
|---|---|---|
| `WmpcApiDown` | API unavailable for 2m | Check deploy, task/pod status and `/health` |
| `WmpcHighErrorRate` | Error percentage >5 for 5m | Group 5xx by route, inspect recent changes |
| `WmpcHighLatency` | Average latency >750ms for 10m | Inspect DB, Redis, provider latency |
| `WmpcNoTraffic` | No API traffic for 15m | Check ingress/DNS and scrape freshness |
| `WmpcHeapPressure` | Heap >1.5GB for 10m | Capture heap trend, restart only after evidence |
| `WmpcPaymentFailureRateHigh` | >20% payment failures for 10m (volume-guarded at 10 settled) | Check gateway status, provider gauges, recent deploys |
| `WmpcPaymentsAllFailing` | No success while failures continue for 5m | Treat as a revenue outage: credentials, webhooks, provider availability |
| `WmpcSettlementsStuck` | Settlements unpaid past threshold for 30m | Inspect settlement engine, transfer instructions, provider transfer state |
| `WmpcSettlementFailures` | Settlements entered FAILED/REVERSED in the last hour | Reconcile before retrying; never double-pay |
| `WmpcSettlementsOnHold` | Held for review for 2h | Human decision required |
| `WmpcRefundBacklogAging` | Refunds past the customer promise for 1h | Each one is a customer waiting on their own money |
| `WmpcFulfilmentBacklogAging` | Paid orders unshipped past promise for 2h | Vendor chase or cancel/refund |
| `WmpcProviderDegraded` | Availability <99% or success <90% for 15m | Consider routing away before impact widens |
| `WmpcProviderOutage` | Availability <90% for 5m | Route away and notify integrations |
| `WmpcCriticalOperationalAlerts` | Unresolved CRITICAL alerts for 5m | Work the support/incident queue |
| `WmpcBusinessMetricsStale` | Commercial monitoring blind for 10m | Commerce alerting cannot be trusted until resolved |
| `WmpcBusinessMetricsCollectionFailing` | >3 collection errors in 15m | Check DB reachability and query latency |
| `WmpcPostgresDown` | PostgreSQL exporter reports down for 2m | Verify RDS/PG health and connectivity |
| `WmpcPostgresConnectionsHigh` | Connections >150 for 10m | Inspect pool saturation and long queries |
| `WmpcRedisDown` | Redis exporter reports down for 2m | Verify Redis and pause non-critical producers |
| `WmpcRedisMemoryHigh` | Redis memory >85% for 10m | Inspect queues, eviction policy, stuck jobs |
| `WmpcDiskSpaceLow` | Host free disk <15% for 15m | Identify growth, preserve logs, expand storage |

## Incident lifecycle

1. **Detect** — acknowledge the Prometheus alert and record its start time.
2. **Alert** — confirm routing in Alertmanager; assign incident owner and severity.
3. **Investigate** — correlate Grafana panels, deploy history, application logs, DB/Redis health and upstream providers.
4. **Contain** — disable risky workflows, roll back a release, or isolate the dependency. Never weaken RLS or financial verification.
5. **Recover** — restore service using the relevant service runbook.
6. **Verify** — require at least three healthy probes and stable metrics through one full alert `for` interval.
7. **Record** — preserve timeline, impact, root cause, actions, MTTD/MTTR and follow-ups.

## Drill

Run the non-destructive isolated canary drill:

```bash
npm --prefix backend run observability:drill
```

The drill touches no production traffic. It proves Detection → Alert → Investigation → Recovery → Verification → Incident Record and writes evidence to `operations/observability/incident-drill-latest.md`.

## Validation

```bash
npm --prefix backend run observability:check
curl -fsS http://localhost:9090/-/ready
curl -fsS http://localhost:9093/-/ready
curl -fsS http://localhost:3001/api/health
curl -fsS http://localhost:5000/api/v1/observability/metrics
```

A real deployment is certified only when screenshots/exports from the hosted dashboards, firing/resolved alert evidence and an incident transcript are attached to the production certification record.
