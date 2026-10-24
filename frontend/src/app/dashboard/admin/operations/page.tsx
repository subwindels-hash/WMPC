'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

interface QueueSnapshot { name?: string; counts?: { active?: number; waiting?: number; delayed?: number; failed?: number; completed?: number }; oldestWaitingAgeMs?: number; error?: string }
interface Alert { id: number; severity: string; source: string; title: string; description: string; status: string; createdAt: string }
interface Provider { provider: string; availability: number; failureRate: number; latencyMs: number | null; period: string; recordedAt: string; degraded: boolean }
interface Overview {
  generatedAt: string; status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL'; reasons: string[];
  database: { reachable: boolean; latencyMs: number };
  queues: Record<string, QueueSnapshot>;
  queueSummary: { failedJobs: number; unavailable: number };
  alerts: { active: Alert[]; critical: number; high: number };
  support: { open: number; critical: number };
  providers: Provider[];
}

const statusStyle = { HEALTHY: 'bg-emerald-100 text-emerald-800', DEGRADED: 'bg-amber-100 text-amber-800', CRITICAL: 'bg-red-100 text-red-800' };
const severityStyle: Record<string, string> = { CRITICAL: 'bg-red-100 text-red-800', HIGH: 'bg-orange-100 text-orange-800', MEDIUM: 'bg-amber-100 text-amber-800' };

function OperationsDashboard() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [acknowledging, setAcknowledging] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api.get('/admin/operations-overview');
      const payload = response.data?.data as Overview | null;
      // The telemetry panel dereferences nested snapshots; accept only a
      // payload that carries them so a degraded response shows the visible
      // error state instead of crashing the page.
      const usable = payload && typeof payload === 'object' && !Array.isArray(payload)
        && Array.isArray(payload.reasons) && payload.database && payload.queueSummary
        && payload.alerts && payload.support && Array.isArray(payload.providers);
      if (!usable) {
        setError('Operations telemetry returned an unexpected payload');
        return;
      }
      setOverview(payload); setError('');
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'Operations telemetry is unavailable');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const stale = useMemo(() => overview ? Date.now() - new Date(overview.generatedAt).getTime() > 90_000 : false, [overview]);
  async function acknowledge(id: number) {
    setAcknowledging(id);
    try { await api.put(`/commerce-os/alerts/${id}/acknowledge`); await load(); }
    catch (e: any) { setError(e?.response?.data?.error?.message || 'Could not acknowledge alert'); }
    finally { setAcknowledging(null); }
  }

  if (loading) return <div className="h-48 animate-pulse rounded-xl bg-gray-100" />;
  return <div className="space-y-6" data-testid="operations-dashboard">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Live control plane</p><h1 className="mt-1 text-3xl font-bold text-gray-900">Operations overview</h1><p className="mt-1 text-sm text-gray-500">Database, queues, provider health, active alerts, and support pressure from authoritative runtime records.</p></div>
      <div className="flex items-center gap-3"><span className="text-xs text-gray-500">30s refresh</span><Button onClick={() => void load()}>Refresh now</Button></div>
    </div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}
    {stale && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Telemetry is stale. Verify API connectivity before acting on this dashboard.</div>}
    {overview && <>
      <section className="rounded-xl border bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><span className={`rounded-full px-3 py-1 text-sm font-bold ${statusStyle[overview.status]}`}>{overview.status}</span><span className="text-xs text-gray-500">Generated {new Date(overview.generatedAt).toLocaleString()}</span></div>
        {overview.reasons.length ? <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">{overview.reasons.map((reason) => <li key={reason} className="rounded-lg bg-gray-50 p-3">⚠ {reason}</li>)}</ul> : <p className="mt-4 text-sm text-emerald-700">No operational degradation detected by this snapshot.</p>}
      </section>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metric label="Database" value={overview.database.reachable ? `${overview.database.latencyMs} ms` : 'Unreachable'} danger={!overview.database.reachable} />
        <Metric label="Failed jobs" value={overview.queueSummary.failedJobs} danger={overview.queueSummary.failedJobs > 0} />
        <Metric label="Critical alerts" value={overview.alerts.critical} danger={overview.alerts.critical > 0} />
        <Metric label="Open support" value={overview.support.open} danger={overview.support.critical > 0} />
        <Metric label="Degraded providers" value={overview.providers.filter((p) => p.degraded).length} danger={overview.providers.some((p) => p.degraded)} />
      </div>

      <section className="rounded-xl border bg-white p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">Queue workloads</h2><Link href="/dashboard/admin/launch-readiness" className="text-xs font-semibold text-primary-600">Readiness & DR →</Link></div><div className="mt-4 grid gap-3 lg:grid-cols-2 xl:grid-cols-3">{Object.entries(overview.queues).map(([key, queue]) => <div key={key} className="rounded-lg border p-3"><div className="flex justify-between"><strong className="text-sm">{queue.name || key}</strong>{(queue.counts?.failed ?? 0) > 0 && <span className="text-xs font-bold text-red-600">{queue.counts?.failed} failed</span>}</div>{queue.error ? <p className="mt-2 text-xs text-red-600">{queue.error}</p> : <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-gray-500"><span>Waiting <b className="text-gray-900">{queue.counts?.waiting ?? 0}</b></span><span>Active <b className="text-gray-900">{queue.counts?.active ?? 0}</b></span><span>Delayed <b className="text-gray-900">{queue.counts?.delayed ?? 0}</b></span><span className="col-span-3">Oldest waiting: <b className="text-gray-900">{Math.round((queue.oldestWaitingAgeMs ?? 0) / 1000)}s</b></span></div>}</div>)}</div></section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Active operational alerts</h2><div className="mt-3 space-y-3">{overview.alerts.active.map((alert) => <article key={alert.id} className="rounded-lg border p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className={`rounded px-2 py-0.5 text-xs font-bold ${severityStyle[alert.severity] || 'bg-gray-100'}`}>{alert.severity}</span><span className="text-xs text-gray-400">{new Date(alert.createdAt).toLocaleString()}</span></div><h3 className="mt-2 text-sm font-semibold">{alert.title}</h3><p className="mt-1 text-xs text-gray-600">{alert.description}</p>{alert.status === 'ACTIVE' && <button disabled={acknowledging === alert.id} onClick={() => void acknowledge(alert.id)} className="mt-3 text-xs font-semibold text-primary-600 disabled:opacity-50">Acknowledge</button>}</article>)}{overview.alerts.active.length === 0 && <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">No active alerts.</p>}</div></section>
        <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Latest provider health</h2><div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-gray-500"><th className="py-2">Provider</th><th>Availability</th><th>Failure</th><th>Latency</th></tr></thead><tbody>{overview.providers.map((provider) => <tr key={provider.provider} className={provider.degraded ? 'bg-red-50' : 'border-b'}><td className="py-2 font-medium">{provider.provider}</td><td>{provider.availability}%</td><td>{provider.failureRate}%</td><td>{provider.latencyMs == null ? '—' : `${provider.latencyMs} ms`}</td></tr>)}</tbody></table>{overview.providers.length === 0 && <p className="p-4 text-sm text-gray-500">No provider health rollups recorded.</p>}</div></section>
      </div>
    </>}
  </div>;
}

function Metric({ label, value, danger }: { label: string; value: string | number; danger?: boolean }) { return <div className={`rounded-xl border p-4 ${danger ? 'border-red-200 bg-red-50' : 'bg-white'}`}><p className="text-xs text-gray-500">{label}</p><strong className={`mt-1 block text-xl ${danger ? 'text-red-700' : 'text-gray-900'}`}>{value}</strong></div>; }
export default function OperationsPage() { return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><OperationsDashboard /></DashboardLayout></ProtectedRoute>; }
