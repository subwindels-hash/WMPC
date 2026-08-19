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

## Alerts

| Alert | Trigger | First response |
|---|---|---|
| `WmpcApiDown` | API unavailable for 2m | Check deploy, task/pod status and `/health` |
| `WmpcHighErrorRate` | Error percentage >5 for 5m | Group 5xx by route, inspect recent changes |
| `WmpcHighLatency` | Average latency >750ms for 10m | Inspect DB, Redis, provider latency |
| `WmpcNoTraffic` | No API traffic for 15m | Check ingress/DNS and scrape freshness |
| `WmpcHeapPressure` | Heap >1.5GB for 10m | Capture heap trend, restart only after evidence |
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
