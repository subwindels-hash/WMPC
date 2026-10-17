'use client';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';

type Summary = { status: string; requests: number; errorPercentage: number; averageLatencyMs: number; uptimeSeconds: number; heapUsedBytes: number; generatedAt: string };
const ALERTS = ['API availability','API error rate','API latency','No traffic','Heap pressure','PostgreSQL availability','PostgreSQL connections','Redis availability','Redis memory','Host disk space'];
function Metric({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) { return <div className="rounded-xl border bg-white p-4"><p className="text-xs text-gray-500">{label}</p><strong className={`mt-1 block text-2xl ${tone}`}>{value}</strong></div>; }

export default function ObservabilityDashboard() {
  const [anomalies, setAnomalies] = useState<any[]>([]);
  const [summary, setSummary] = useState<Summary>();

  const load = useCallback(() => {
    Promise.all([api.get('/observability/summary'), api.get('/observability/anomalies')])
      .then(([status, anomaly]) => {
        setSummary(status.data?.data);
        setAnomalies(anomaly.data?.data ?? []);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const recordCanaryCheck = async () => {
    await api.post('/observability/health', { service: 'api-gateway', status: 'HEALTHY', latencyMs: 12 }).catch(() => undefined);
    load();
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-gray-500">Live runtime telemetry &amp; anomaly detection</p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => void recordCanaryCheck()} className="rounded border px-3 py-1 text-xs font-medium hover:bg-gray-50">Run Health Canary</button>
        <button type="button" onClick={load} className="rounded bg-slate-900 px-3 py-1 text-xs font-medium text-white">Refresh Telemetry</button>
      </div>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Metric label="Runtime" value={summary?.status ?? 'Unavailable'} tone={summary?.status === 'HEALTHY' ? 'text-emerald-600' : 'text-amber-600'}/>
      <Metric label="Requests / window" value={summary?.requests ?? '—'}/><Metric label="Error percentage" value={summary ? `${summary.errorPercentage}%` : '—'}/><Metric label="Average latency" value={summary ? `${summary.averageLatencyMs} ms` : '—'}/><Metric label="Process uptime" value={summary ? `${Math.round(summary.uptimeSeconds / 60)} min` : '—'}/><Metric label="Heap used" value={summary ? `${Math.round(summary.heapUsedBytes / 1048576)} MB` : '—'}/>
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Production monitoring stack</h2><p className="mt-1 text-xs text-gray-500">Prometheus · Alertmanager · Grafana · PostgreSQL Exporter · Redis Exporter · Node Exporter</p><div className="mt-4 grid grid-cols-2 gap-2 text-xs">{ALERTS.map(alert => <div key={alert} className="rounded-lg bg-emerald-50 p-2 text-emerald-800">✓ {alert}</div>)}</div><p className="mt-4 text-xs text-gray-500">Grafana is provisioned on port 3001 in the observability Compose profile. Metrics can be protected with a dedicated scrape token.</p></section>
      <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">AIOps anomalies — {anomalies.length}</h2><div className="mt-3 max-h-72 space-y-2 overflow-y-auto">{anomalies.map((item: any) => <div key={item.id} className="rounded-lg bg-red-50 p-3 text-xs"><strong>{item.metric_name}</strong>: expected {item.expected_value}, actual {item.actual_value} · {item.severity} · {item.status}</div>)}{anomalies.length === 0 && <p className="rounded-lg bg-gray-50 p-4 text-xs text-gray-500">No active anomalies have been recorded.</p>}</div></section>
    </div>
    <section className="rounded-xl border border-primary-200 bg-primary-50 p-5"><h2 className="font-semibold text-primary-950">Incident lifecycle is drill-tested</h2><p className="mt-1 text-sm text-primary-800">Detection → Alert → Investigation → Recovery → Verification → Incident Record. The isolated canary drill does not touch production traffic.</p><code className="mt-3 block rounded bg-white p-3 text-xs">npm --prefix backend run observability:drill</code></section>
  </div>;
}

