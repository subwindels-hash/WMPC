'use client';
import { useEffect, useState } from 'react';

export default function ObservabilityDashboard() {
  const [anomalies, setAnomalies] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/observability/anomalies`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setAnomalies(d.data ?? [])).catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold">Anomalies — {anomalies.length} (AIOps)</h4><div className="mt-2 space-y-1">{anomalies.map((a: any) => <div key={a.id} className="text-xs p-2 bg-red-50 rounded">{a.metric_name}: expected {a.expected_value} actual {a.actual_value} dev {a.deviation_pct}% {a.severity} {a.status}</div>)}{anomalies.length===0 && <div className="text-xs text-gray-500">AnomalyDetection metric/expected/actual/deviation/severity LOW/MED/HIGH/CRITICAL/detected/status. Pure detectAnomaly expected vs actual deviation threshold 30% → severity. IncidentCorrelation incident_ids/correlation_score/root_cause/remediation. Pure correlateIncidents same service + close time high correlation.</div>}</div></div>
        <div className="border rounded p-4"><h4 className="font-semibold">Logs + Metrics + Traces + Dependencies + Health + Perf + Errors + RUM + Synthetic</h4><div className="text-xs text-gray-500 mt-2 space-y-1"><div>LogEntry service/level INFO/WARN/ERROR/DEBUG/message/trace_id/span_id. MetricEntry service/metric_name cpu/memory/latency/throughput/error_rate/api_latency/db_latency/queue_depth/value/labels. TraceEntry trace_id/span_id/parent/operation/duration/status OK/ERROR. ServiceDependency from/to/call_count/avg_latency/error_rate. HealthCheck service/endpoint/status UP/DOWN/DEGRADED/latency. PerformanceMetric endpoint/p50/p95/p99/avg/rps/error_rate. ErrorLog service/error_type/message/stack/count. RumEvent session/event_type page_view/click/error/performance. SyntheticCheck name/type ping/http/api/target/status.</div><div>Pure ingestLog, aggregateMetrics avg/min/max/count, traceDuration, buildDependencyMap from/to/call_count/avg_latency/error_rate, healthCheckStatus UP/DEGRADED/DOWN via latency/errorRate, performanceP95, groupErrors, detectAnomaly, correlateIncidents rootCause + remediation.</div></div></div>
      </div>
      <div className="border rounded p-4 bg-purple-50 dark:bg-purple-900/10"><h4 className="font-semibold text-sm">AIOps — anomaly detection + failure prediction + correlation + remediation + alert prioritization</h4><div className="text-xs text-gray-600 mt-1">Centralized logging, metrics, distributed tracing, service dependency maps, health checks, perf monitoring, error tracking, RUM, synthetic monitoring, infra/DB/queue/API monitoring. AIOps: anomaly detection expected vs actual deviation, failure prediction via latency/error trends, incident correlation timeDiff + same service → correlationScore + rootCause + remediation suggestion, alert prioritization via OperationalAlert. Reuses OperationalAlert/ArchitectureDecision.</div></div>
    </div>
  );
}
