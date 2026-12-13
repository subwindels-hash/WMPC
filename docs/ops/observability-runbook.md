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
5. Add an approved internal Alertmanager receiver in a deployment overlay. The committed default intentionally does not transmit alerts outside WMPC.
6. Restrict exporter ports to the observability network.

## Dashboards

The provisioned WMPC Production Overview contains:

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

A failed collection never fails the scrape. It serves the previous
snapshot and increments `wmpc_business_metrics_collection_errors_total`.

### Why staleness is itself an alert

`wmpc_business_metrics_stale` and `wmpc_business_metrics_age_seconds` are
exported unconditionally, including when collection has never succeeded. If
the exporter went quiet on failure, every commerce panel would flatten to
zero and read as "no failed payments, no stuck settlements" — a false
all-clear during exactly the incident you need to see.

When `WmpcBusinessMetricsStale` fires, treat every green commerce panel as
unverified until it clears. One failed collection does not trip it; a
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

1. Detect — acknowledge the Prometheus alert and record its start time.
2. Alert — confirm routing in Alertmanager; assign incident owner and severity.
3. Investigate — correlate Grafana panels, deploy history, application logs, DB/Redis health and upstream providers.
4. Contain — disable risky workflows, roll back a release, or isolate the dependency. Never weaken RLS or financial verification.
5. Recover — restore service using the relevant service runbook.
6. Verify — require at least three healthy probes and stable metrics through one full alert `for` interval.
7. Record — preserve timeline, impact, root cause, actions, MTTD/MTTR and follow-ups.

## Drill

Run the non-destructive isolated canary drill:

```bash
npm --prefix backend run observability:drill
```

The drill touches no production traffic. It proves Detection → Alert → Investigation → Recovery → Verification → Incident Record and writes evidence to `operations/observability/incident-drill-latest.md`.

## Licensing monitoring overlay

The **WMPC Licensing Operations** dashboard is provisioned from `wmpc-licensing.json`. Its ten panels use the existing `wmpc-prometheus` data source. Without the optional overlay, no licensing series or licensing alerts are expected. The API metrics endpoint and bearer-token policy do not change.

### One aggregate publisher per environment

1. Follow [stateful licensing alerts](../licensing/deployment.md#stateful-licensing-alerts) for the private state directory and one-minute tenant probes. Use the same release for the pollers and publisher. Keep all checkpoints and aggregate output outside the checkout. Never mount the state directory as the textfile source. Use a dedicated host with trusted operators: the standard Node Exporter also has a read-only host root mount.
2. Supply `LICENSE_MONITOR_TENANTS` privately as a comma-separated roster of 1–1,000 distinct positive tenant IDs, no spaces. Set `LICENSE_METRICS_DIR` to an absolute, separate directory writable only by the publisher and readable by the exporter. Neither directory may contain the other. Refresh all checkpoints after upgrading. Compare roster size to the approved inventory; an omitted tenant cannot be detected by the publisher.
3. From `backend/`, after every polling round run `npm run -s license:metrics -- "$LICENSE_ALERT_STATE_DIR" "$LICENSE_METRICS_DIR"`. Process alerts even when probes report incidents. Exit 0 means publication, not tenant health. Exit 2 means publication failed: investigate immediately. Missing or malformed checkpoints preserve the old file and its timestamps. `wmpc-license.prom` is replaced atomically. Only aggregate counts, Unix seconds and fixed signal, severity, queue and reason labels leave the private state. No tenant IDs are exported. The queue and delivery totals are omitted when any reading is unavailable.
4. On an approved isolated host with the existing Compose prerequisites, run from the repository root:

```bash
docker compose -f docker-compose.yml -f docker-compose.licensing.yml --profile observability config --quiet
docker compose -f docker-compose.yml -f docker-compose.licensing.yml --profile observability up -d node-exporter prometheus grafana
```

Keep the monitoring network private. Confirm the `node` scrape, `node_textfile_scrape_error == 0`, monitored/reporting counts and both ages before interpreting other panels. The overlay assumes **one** publishing node per environment. Do not sum replicas. `WmpcLicenseMonitoringStale` fires after 30 seconds of missing or incomplete coverage, timestamps over 30 seconds ahead or age over 180 seconds. An exporter outage can also make a signal disappear: **do not close incidents on disappearance**. Check private checkpoints and independent evidence.

`WmpcLicenseIncident` tracks active counts by signal and severity, including recovery pending. Alertmanager groups alerts; critical alerts inhibit warnings only for the same alert name, service and signal. The default receivers retain notifications internally. Alertmanager timing is independent of CLI reminder timing. Never treat an aggregate severity transition as proof of individual recovery. Use the private tenant reports for investigation.

### Loopback delivery drill

From `backend/`, run `npm run -s license:drill` with Node Exporter 1.9.1, Prometheus 3.5.0 and Alertmanager 0.28.1 on `PATH`. On Linux with those approved Compose images already present, `bash scripts/license-drill-images.sh` extracts their binaries temporarily without pulling or starting containers. Use an isolated host with an executable temporary filesystem. The drill requires no credentials, running application, database or external receiver.

The drill starts fresh loopback processes with temporary storage, uses the licensing rules and actual routing matchers, shortens evaluation and grouping delays, and substitutes a local webhook. It injects a synthetic integrity failure, waits for the critical firing receipt, queries every panel expression, then confirms recovery with backdated clean samples and waits for a resolved receipt. Require exit 0, 11 successful queries and exactly `firing,resolved` in order. Exit 2 or missing receipts are not evidence. This is not a Grafana rendering check, scheduler test, real-time recovery measurement or hosted delivery certification.

### Licensing monitoring CI gate

The `license-monitoring` job in `.github/workflows/ci.yml` runs independently of the other checks. `release-gate` depends on it in addition to the existing jobs. No staging secrets, database, Grafana server or hosted receiver are needed. The job validates Compose configuration and pulls just the three versioned monitoring images. It does not start the application stack.

To reproduce on Linux with Docker, Node 22 and the approved images already cached, run from a clean checkout in `backend/`:

```bash
npm ci --ignore-scripts
npm run observability:check
node_modules/.bin/vitest run tests/license{Alerts,Metrics,Monitoring}.test.ts --maxWorkers=2
bash scripts/license-drill-images.sh
```

The wrapper extracts the binaries, runs `amtool check-config`, `promtool check rules` and `promtool test rules`, then starts the temporary loopback drill. Running `npm run -s license:drill` directly only runs that last step. The generated fixture file is temporary and never loaded into the deployed rules directory. Its 28 alert assertions cover warning, escalation, resolution, missing series, incomplete coverage, age boundaries and clock skew. The 11 dashboard assertions use the provisioned expressions and compare sample labels and values. When changing a panel or query, review its expected results by panel ID and target reference in `backend/scripts/license-rule-cases.ts`. Do not regenerate expected results from query output.

A successful job retains only the drill JSON for 14 days as `licensing-drill-<SHA>-<attempt>`. Inspect the Actions logs for configuration, rule, dashboard or receipt failures. Missing tools, missing samples, incorrect receipt order, incomplete JSON and timeouts must fail the job. A green job is synthetic integration evidence only. It does not prove Grafana rendering, production receiver delivery or deployment approval.

## Validation

```bash
npm --prefix backend run observability:check
curl -fsS http://localhost:9090/-/ready
curl -fsS http://localhost:9093/-/ready
curl -fsS http://localhost:3001/api/health
curl -fsS http://localhost:5000/api/v1/observability/metrics
```

A real deployment is certified only when screenshots/exports from the hosted dashboards, firing/resolved alert evidence and an incident transcript are attached to the production certification record.
