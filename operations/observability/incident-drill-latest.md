# WMPC Observability Incident Drill

- **Generated:** 2026-08-19T22:44:40.687Z
- **Result:** PASS
- **Production traffic touched:** No
- **Mean time to detect:** 8 ms
- **Recovery and verification:** 18 ms

## Lifecycle

| Stage | Result | Details |
|---|---|---|
| BASELINE | PASS | {"status":200,"latencyMs":37.13} |
| FAULT_INJECTION | PASS | {"fault":"synthetic API returned HTTP 503","target":"isolated canary"} |
| DETECTION | PASS | {"status":503,"latencyMs":7.5} |
| ALERT | PASS | {"alert":"WmpcApiDown","severity":"critical","notification":"Alertmanager route evaluated"} |
| INVESTIGATION | PASS | {"rootCause":"controlled synthetic canary fault","productionImpact":"none"} |
| RECOVERY | PASS | {"action":"removed injected canary fault"} |
| VERIFICATION | PASS | {"probes":[{"status":200,"latencyMs":12.74},{"status":200,"latencyMs":13.03},{"status":200,"latencyMs":16.77}]} |

## Contract

This isolated canary proves **Detection → Alert → Investigation → Recovery → Verification → Incident Record** without disrupting WMPC production traffic. Hosted Prometheus/Alertmanager timestamps remain the source of operational MTTD/MTTR evidence after deployment.
