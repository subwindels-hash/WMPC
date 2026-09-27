# Operations dashboard runbook

## Purpose

`/dashboard/admin/operations` is the first-response console for authenticated administrators. It consolidates live database reachability, BullMQ workload, active operational alerts, critical support demand, and the latest recorded provider health without presenting configured infrastructure as runtime evidence.

The dashboard refreshes every 30 seconds and warns when its snapshot is older than 90 seconds. The API endpoint is `GET /api/v1/admin/operations-overview` and is restricted to `ADMIN` and `SUPER_ADMIN`.

## Status rules

- **CRITICAL**: database unreachable, at least one active/acknowledged critical operational alert, or an open/in-progress critical support ticket.
- **DEGRADED**: high-severity alert, failed queue work, unavailable queue telemetry, or a provider below 99% availability / above 5% failures.
- **HEALTHY**: none of those conditions appears in the current snapshot.

This is a deterministic triage classification, not an SLA calculation. Provider values are the latest persisted rollups and may lag the provider itself; their period and recorded timestamp remain available in the API response.

## Triage sequence

1. Confirm snapshot freshness and database reachability.
2. Read every status reason; do not infer that unlisted dependencies are healthy.
3. For failed queue work, open Launch Readiness and inspect the named queue/dead-letter records before replaying.
4. For provider degradation, compare the stored period with credentialed provider certification and provider status information.
5. For operational alerts, acknowledge only after assigning an owner. Acknowledgement is not resolution.
6. For critical support demand, enter the customer-care workflow and preserve incident/customer context.
7. Escalate through the incident runbook when impact is confirmed.

## Failure semantics

- Queue telemetry failure is shown as unavailable and degrades the platform status; it is never converted to an empty healthy queue.
- Database loss returns a critical partial snapshot rather than fabricating database-backed counts.
- A stale or unreachable dashboard must be treated as loss of observability. Use Prometheus/Grafana/Alertmanager and cloud-native service consoles as the secondary path.

## Evidence boundaries

The console proves what the application could read when the snapshot was generated. It does not prove external provider correctness, end-user transaction success, disaster recovery, or regional failover. Use provider certification, browser smoke, and DR evidence for those claims.
