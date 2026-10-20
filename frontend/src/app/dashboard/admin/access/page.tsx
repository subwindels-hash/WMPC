'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface RolePerm {
  role: string;
  description?: string | null;
  isSuperAdmin: boolean;
  permissions: Array<{ resource: string; action: string; note?: string }>;
}
interface ApiRollup { totalRequests: number; errorRate: number; avgLatencyMs: number }

function Access() {
  const [roles, setRoles] = useState<RolePerm[]>([]);
  const [usage, setUsage] = useState<ApiRollup | null>(null);
  const [topRoutes, setTopRoutes] = useState<Array<{ method: string; route: string; statusClass: string; count: number; totalLatencyMs: number }>>([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [elevationRole, setElevationRole] = useState('SUPER_ADMIN');
  const [elevationReason, setElevationReason] = useState('');
  const [loadError, setLoadError] = useState('');
  const [elevating, setElevating] = useState(false);

  const load = useCallback(() => {
    Promise.allSettled([
      api.get('/admin/permissions'),
      api.get('/admin/api-usage'),
    ]).then(([p, u]) => {
      if (p.status === 'fulfilled' && p.value?.data?.data) setRoles(p.value.data.data);
      if (u.status === 'fulfilled' && u.value?.data?.data) {
        setUsage(u.value.data.data.rollup);
        setTopRoutes(u.value.data.data.topRoutes ?? []);
      }
      setLoadError(
        p.status === 'rejected' || u.status === 'rejected'
          ? 'Some access data could not be loaded. Figures below may be incomplete.'
          : '',
      );
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const requestJitElevation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!elevationReason.trim()) {
      toast.error('An audit justification is required');
      return;
    }
    setElevating(true);
    try {
      // Previously failures were swallowed and the form cleared exactly as
      // on success, so admins believed an elevation had been requested when
      // the request never reached the server.
      await api.post('/enterprise/elevations', {
        requestedRole: elevationRole,
        reason: elevationReason.trim(),
        durationMinutes: 60,
      });
      toast.success(`Elevation to ${elevationRole} requested for review`);
      setElevationReason('');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Elevation request failed');
    } finally {
      setElevating(false);
    }
  };

  const filteredRoles = roles.filter(
    (r) =>
      !roleFilter.trim() ||
      r.role.toLowerCase().includes(roleFilter.toLowerCase()) ||
      r.permissions.some((p) => `${p.resource}:${p.action}`.toLowerCase().includes(roleFilter.toLowerCase())),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Access governance</h1>
          <p className="text-sm text-gray-500">Role/permission matrix + API usage monitoring.</p>
        </div>
        <button type="button" onClick={load} className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50">
          Refresh Matrix &amp; Usage
        </button>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          {loadError}{' '}
          <button type="button" onClick={load} className="font-semibold underline">Retry</button>
        </div>
      )}

      {usage && (
        <div className="grid grid-cols-3 gap-3">
          <Card title="Requests (1m window)"><p className="text-2xl font-bold text-gray-900">{usage.totalRequests}</p></Card>
          <Card title="Error rate"><p className="text-2xl font-bold text-gray-900">{usage.errorRate}%</p></Card>
          <Card title="Avg latency"><p className="text-2xl font-bold text-gray-900">{usage.avgLatencyMs}ms</p></Card>
        </div>
      )}

      <Card title="Request JIT role elevation">
        <form onSubmit={requestJitElevation} className="grid sm:grid-cols-3 gap-2">
          <select value={elevationRole} onChange={(e) => setElevationRole(e.target.value)} className="rounded border px-3 py-1.5 text-xs">
            <option value="SUPER_ADMIN">SUPER_ADMIN (60m)</option>
            <option value="FINANCE_ADMIN">FINANCE_ADMIN (60m)</option>
            <option value="SECURITY_AUDITOR">SECURITY_AUDITOR (60m)</option>
          </select>
          <input value={elevationReason} onChange={(e) => setElevationReason(e.target.value)} placeholder="Audit justification for temporary elevation" className="rounded border px-3 py-1.5 text-xs" />
          <button type="submit" disabled={elevating} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {elevating ? 'Submitting…' : 'Submit Elevation Request'}
          </button>
        </form>
      </Card>

      <Card title="Top API routes (last minute)">
        {topRoutes.length === 0 ? (
          <p className="text-sm text-gray-500">No traffic recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-200 text-left text-gray-500">
                <th className="py-2 pr-3">Method</th><th className="py-2 pr-3">Route</th><th className="py-2 pr-3">Class</th><th className="py-2 pr-3">Count</th><th className="py-2">Avg ms</th>
              </tr></thead>
              <tbody>
                {topRoutes.map((r, i) => (
                  <tr key={i} className="border-b border-gray-100">
                    <td className="py-1.5 pr-3 font-mono">{r.method}</td>
                    <td className="py-1.5 pr-3 font-mono">{r.route}</td>
                    <td className="py-1.5 pr-3">{r.statusClass}</td>
                    <td className="py-1.5 pr-3">{r.count}</td>
                    <td className="py-1.5">{r.count > 0 ? Math.round(r.totalLatencyMs / r.count) : 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Role / permission matrix">
        <div className="mb-3">
          <input
            type="search"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            placeholder="Filter roles or resource:action permissions..."
            className="w-full sm:w-80 rounded border px-3 py-1.5 text-xs"
          />
        </div>
        {filteredRoles.length === 0 ? (
          <p className="text-sm text-gray-500">No roles.</p>
        ) : (
          <div className="space-y-4">
            {filteredRoles.map((r) => (
              <div key={r.role} className="rounded-lg border border-gray-100 p-3">
                <p className="font-semibold text-gray-900">{r.role} {r.isSuperAdmin && <span className="text-xs text-amber-600">★ wildcard</span>}</p>
                {r.description && <p className="text-xs text-gray-500">{r.description}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {r.permissions.map((p, i) => (
                    <span key={i} className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-mono">
                      {p.resource}:{p.action}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function AccessPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Access />
      </DashboardLayout>
    </ProtectedRoute>
  );
}

