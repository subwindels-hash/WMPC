'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';

interface QueueCounts { active?: number; waiting?: number; completed?: number; failed?: number; delayed?: number; note?: string }
interface ReadinessCheck { ok: boolean; detail?: string }

function LaunchReadiness() {
  const [readiness, setReadiness] = useState<{ ready: boolean; checks: Record<string, ReadinessCheck> } | null>(null);
  const [queue, setQueue] = useState<Record<string, QueueCounts> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.get('/admin/launch-readiness').catch(() => null),
      api.get('/admin/queue-status').catch(() => null),
    ]).then(([r, q]) => {
      // Only accept payloads that carry the expected shape; a degraded or
      // partial response must fall back to "unavailable", never crash.
      const rp = r?.data?.data;
      if (rp && typeof rp === 'object' && !Array.isArray(rp) && rp.checks && typeof rp.checks === 'object' && !Array.isArray(rp.checks)) setReadiness(rp);
      const qp = q?.data?.data?.queues;
      if (qp && typeof qp === 'object' && !Array.isArray(qp)) setQueue(qp);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Launch readiness &amp; DR</h1>
          <p className="text-sm text-gray-500">Production-readiness gates + background job queue health.</p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          Re-run Readiness Audit
        </button>
      </div>

      <Card title="Readiness checklist">
        {loading ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" />
        ) : readiness ? (
          <div className="space-y-2 text-sm">
            <p className={`font-semibold ${readiness.ready ? 'text-emerald-600' : 'text-amber-600'}`}>
              {readiness.ready ? '✅ Platform is launch-ready' : '⚠️ Some readiness gates are not satisfied'}
            </p>
            {Object.entries(readiness.checks).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between border-b border-gray-50 py-1.5">
                <span className="capitalize">{k.replace(/([A-Z])/g, ' $1')}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${v.ok ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  {v.ok ? 'OK' : 'Check'} {v.detail ? `· ${v.detail}` : ''}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500">Readiness data unavailable.</p>
        )}
      </Card>

      <Card title="Background job queue status">
        {queue ? (
          <div className="space-y-3 text-sm">
            {Object.entries(queue).map(([name, counts]) => (
              <div key={name} className="rounded-lg border border-gray-100 p-3">
                <p className="font-medium text-gray-900 capitalize">{name}</p>
                {counts.note ? (
                  <p className="text-xs text-gray-500">{counts.note}</p>
                ) : (
                  <div className="mt-1 flex flex-wrap gap-3 text-xs text-gray-500">
                    {(['active', 'waiting', 'completed', 'failed', 'delayed'] as const).map((k) => (
                      <span key={k}>{k}: <strong className="text-gray-900">{counts[k] ?? 0}</strong></span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-gray-500">Queue status unavailable.</p>
        )}
      </Card>
    </div>
  );
}

export default function LaunchReadinessPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <LaunchReadiness />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

