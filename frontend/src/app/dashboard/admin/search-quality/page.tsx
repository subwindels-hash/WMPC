'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';

interface QueryMetric { query: string; searches: number; zeroResults: number; clicks: number }
interface Summary { periodDays: number; since: string; sampleCapped: boolean; totalSearches: number; zeroResultSearches: number; zeroResultRate: number; clickedSearches: number; clickThroughRate: number; averageDurationMs: number; topQueries: QueryMetric[]; zeroResultQueries: QueryMetric[] }

function SearchQualityDashboard() {
  const [days, setDays] = useState(30);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const response = await api.get('/search/measurement', { params: { days } });
      const payload = response.data?.data as Summary | null;
      // Only accept a payload carrying the measured shape; anything else
      // degrades to the visible error state instead of crashing the tables.
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Array.isArray(payload.topQueries) || !Array.isArray(payload.zeroResultQueries)) {
        setError('Search measurement returned an unexpected payload');
        return;
      }
      setSummary(payload); setError('');
    }
    catch (e: any) { setError(e?.response?.data?.error?.message || 'Search measurement is unavailable'); }
  }, [days]);
  useEffect(() => { void load(); }, [load]);

  return <div className="space-y-6" data-testid="search-quality-dashboard">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Discovery quality</p><h1 className="mt-1 text-3xl font-bold">Search measurement</h1><p className="mt-1 text-sm text-gray-500">Observed queries, zero-result demand, click-through, and server search duration.</p></div><label className="text-sm">Window <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="ml-2 rounded-lg border px-3 py-2"><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
    {summary && <>
      {summary.sampleCapped && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">The 10,000-search analysis cap was reached. Use the warehouse for an uncapped period report.</div>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Metric label="Searches" value={summary.totalSearches} /><Metric label="Zero-result rate" value={`${summary.zeroResultRate}%`} danger={summary.zeroResultRate > 10} /><Metric label="Click-through rate" value={`${summary.clickThroughRate}%`} danger={summary.totalSearches > 20 && summary.clickThroughRate < 20} /><Metric label="Clicked searches" value={summary.clickedSearches} /><Metric label="Average duration" value={`${summary.averageDurationMs} ms`} danger={summary.averageDurationMs > 500} /></div>
      <div className="grid gap-6 xl:grid-cols-2">
        <QueryTable title="Most searched queries" rows={summary.topQueries} empty="No measured searches in this window." />
        <QueryTable title="Zero-result opportunities" rows={summary.zeroResultQueries} empty="No zero-result queries in this window." zero />
      </div>
      <section className="rounded-xl border border-blue-200 bg-blue-50 p-5"><h2 className="font-semibold text-blue-950">How to act</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-blue-900"><li>Investigate repeated zero-result language before adding synonyms or catalog content.</li><li>Compare low click-through queries with result ordering; do not infer relevance from impressions alone.</li><li>Use provider and operations dashboards when duration rises—the metric includes the server search path.</li></ul></section>
    </>}
  </div>;
}
function Metric({ label, value, danger }: { label: string; value: string | number; danger?: boolean }) { return <div className={`rounded-xl border p-4 ${danger ? 'border-red-200 bg-red-50' : 'bg-white'}`}><p className="text-xs text-gray-500">{label}</p><strong className={danger ? 'text-xl text-red-700' : 'text-xl'}>{value}</strong></div>; }
function QueryTable({ title, rows, empty, zero }: { title: string; rows?: QueryMetric[]; empty: string; zero?: boolean }) { const safeRows = rows ?? []; return <section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">{title}</h2>{safeRows.length ? <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-xs text-gray-500"><th className="py-2">Query</th><th>Searches</th><th>{zero ? 'Zero results' : 'Clicks'}</th></tr></thead><tbody>{safeRows.map((row) => <tr key={row.query} className="border-b"><td className="py-2 font-medium">{row.query}</td><td>{row.searches}</td><td>{zero ? row.zeroResults : row.clicks}</td></tr>)}</tbody></table></div> : <p className="mt-3 rounded-lg bg-gray-50 p-4 text-sm text-gray-500">{empty}</p>}</section>; }
export default function SearchQualityPage() { return <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}><DashboardLayout><SearchQualityDashboard /></DashboardLayout></ProtectedRoute>; }
