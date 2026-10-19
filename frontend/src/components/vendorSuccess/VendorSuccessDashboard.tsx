'use client';
import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';

interface HealthScore {
  overall_score: number;
  level: string;
  factors?: Record<string, unknown>;
}

interface PerformancePeriod {
  id?: number;
  period?: string;
  revenue?: number | string;
  orders?: number;
  rating?: number;
  score?: number;
  benchmarking?: { rank?: string };
}

interface CoachTip {
  area: string;
  suggestion: string;
  impact?: string;
}

export default function VendorSuccessDashboard() {
  const [health, setHealth] = useState<HealthScore | null>(null);
  const [perf, setPerf] = useState<PerformancePeriod[]>([]);
  const [coach, setCoach] = useState<CoachTip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const [healthRes, perfRes, coachRes] = await Promise.allSettled([
      api.get('/vendor-success/health-score'),
      api.get('/vendor-success/performance'),
      api.get('/vendor-success/coach'),
    ]);
    if (healthRes.status === 'fulfilled') setHealth(healthRes.value.data?.data ?? null);
    if (perfRes.status === 'fulfilled') {
      const data = perfRes.value.data?.data;
      setPerf(data ? (Array.isArray(data) ? data : [data]) : []);
    }
    if (coachRes.status === 'fulfilled') setCoach(Array.isArray(coachRes.value.data?.data) ? coachRes.value.data.data : []);
    if (healthRes.status === 'rejected' && perfRes.status === 'rejected' && coachRes.status === 'rejected') {
      setError('Your success metrics could not be loaded. Please retry.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button type="button" onClick={() => void loadAll()} disabled={loading} className="border rounded px-3 py-1 text-xs font-semibold hover:bg-gray-50 disabled:opacity-50">
          {loading ? 'Refreshing…' : 'Refresh Health & Coach'}
        </button>
      </div>
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}{' '}
          <button type="button" onClick={() => void loadAll()} className="font-semibold underline">Retry</button>
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4 bg-white">
          <h4 className="font-semibold">Health Score — {health ? `${health.overall_score} (${health.level})` : loading ? 'Loading…' : 'No data'}</h4>
          <div className="mt-2 text-xs space-y-1">
            {health?.factors && Object.entries(health.factors).map(([k, v]) => (
              <div key={k} className="flex justify-between"><span>{k}</span><span>{String(v)}</span></div>
            ))}
            <div className="text-gray-500 mt-2">Weighted from on-time delivery, fulfillment, response time, buyer satisfaction and revenue trend. Above 75 is healthy; 50–75 needs attention; below 50 is critical.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-white">
          <h4 className="font-semibold">Performance — {perf.length} periods</h4>
          <div className="mt-2 space-y-1">
            {perf.map((p, i) => (
              <div key={p.period || p.id || i} className="text-xs p-2 bg-gray-50 rounded flex justify-between">
                <span>{p.period} — revenue {p.revenue} · orders {p.orders} · rating {p.rating}</span>
                <span>score {p.score}{p.benchmarking?.rank ? ` · ${p.benchmarking.rank}` : ''}</span>
              </div>
            ))}
            {!loading && perf.length === 0 && <div className="text-xs text-gray-500">No performance periods recorded yet. Scores appear here as your orders and reviews accumulate.</div>}
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-white">
        <h4 className="font-semibold">AI Business Coach — suggestions</h4>
        <div className="mt-2 space-y-2">
          {coach.map((c, i) => (
            <div key={i} className="text-sm p-2 bg-blue-50 rounded">
              <span className="font-medium">{c.area}</span> — {c.suggestion}
              {c.impact && <span className="text-xs bg-gray-200 px-1 rounded ml-1">{c.impact}</span>}
            </div>
          ))}
          {!loading && coach.length === 0 && <div className="text-xs text-gray-500">No coaching suggestions right now — check back after more sales activity.</div>}
        </div>
      </div>
    </div>
  );
}
