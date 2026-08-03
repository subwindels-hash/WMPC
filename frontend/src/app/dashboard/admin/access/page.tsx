'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';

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

  useEffect(() => {
    Promise.all([
      api.get('/admin/permissions').catch(() => null),
      api.get('/admin/api-usage').catch(() => null),
    ]).then(([p, u]) => {
      if (p?.data?.data) setRoles(p.data.data);
      if (u?.data?.data) {
        setUsage(u.data.data.rollup);
        setTopRoutes(u.data.data.topRoutes ?? []);
      }
    });
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Access governance</h1>
        <p className="text-sm text-gray-500">Role/permission matrix + API usage monitoring.</p>
      </div>

      {usage && (
        <div className="grid grid-cols-3 gap-3">
          <Card title="Requests (1m window)"><p className="text-2xl font-bold text-gray-900">{usage.totalRequests}</p></Card>
          <Card title="Error rate"><p className="text-2xl font-bold text-gray-900">{usage.errorRate}%</p></Card>
          <Card title="Avg latency"><p className="text-2xl font-bold text-gray-900">{usage.avgLatencyMs}ms</p></Card>
        </div>
      )}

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
        {roles.length === 0 ? (
          <p className="text-sm text-gray-500">No roles.</p>
        ) : (
          <div className="space-y-4">
            {roles.map((r) => (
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
