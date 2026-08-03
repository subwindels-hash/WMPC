'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { formatDate } from '@/lib/constants';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, LineChart, Line } from 'recharts';

export default function FraudDashboard() {
  const [trend, setTrend] = useState<any[]>([]);
  const [breakdown, setBreakdown] = useState<any>(null);
  const [atRisk, setAtRisk] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);

  useEffect(() => {
    api.get('/fraud/dashboard/trend', { params: { days: 14 } }).then((res) => setTrend(res.data.data.trend)).catch(() => null);
    api.get('/fraud/dashboard/breakdown').then((res) => setBreakdown(res.data.data)).catch(() => null);
    api.get('/fraud/dashboard/at-risk').then((res) => setAtRisk(res.data.data)).catch(() => null);
    api.get('/fraud', { params: { limit: 10 } }).then((res) => setAlerts(res.data.data)).catch(() => null);
  }, []);

  return (
    <div className="space-y-6">
      {/* Trend chart */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Alert trend (14 days)</h3>
        {trend.length === 0 ? (
          <p className="text-sm text-gray-500">No fraud alert data yet.</p>
        ) : (
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={trend}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Line type="monotone" dataKey="total" stroke="#ef4444" name="Total" />
              <Line type="monotone" dataKey="highRisk" stroke="#f97316" name="High risk" />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Breakdown */}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-3">By type</h3>
          <div className="space-y-2">
            {(breakdown?.byType ?? []).map((t: any) => (
              <div key={t.alert_type} className="flex justify-between text-sm">
                <span className="text-gray-600">{t.alert_type.replace(/_/g, ' ')}</span>
                <span className="font-medium">{t._count}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-3">By severity</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={(breakdown?.bySeverity ?? []).map((s: any) => ({ name: s.band, count: s.count }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="name" tick={{ fontSize: 9 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="count" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* At-risk users */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">🚨 At-risk users</h3>
        {atRisk.length === 0 ? (
          <p className="text-sm text-gray-500">No at-risk users right now.</p>
        ) : (
          <div className="space-y-2">
            {atRisk.map((u: any, i: number) => (
              <div key={i} className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
                <div>
                  <span className="font-medium">{u.user?.email}</span>
                  <span className="text-gray-500"> · {u.openAlerts} open alert(s)</span>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${u.maxSeverity >= 70 ? 'bg-rose-100 text-rose-700' : u.maxSeverity >= 40 ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>
                  risk {u.maxSeverity}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recent alerts */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Recent alerts</h3>
        {alerts.length === 0 ? (
          <p className="text-sm text-gray-500">No alerts yet.</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((a: any) => (
              <div key={a.id} className="flex items-center justify-between text-sm border-b border-gray-50 pb-2">
                <div className="min-w-0">
                  <span className="font-medium">{a.title}</span>
                  <span className="text-gray-500 text-xs"> · {a.alert_type.replace(/_/g, ' ')}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded-full text-xs ${a.status === 'PENDING_REVIEW' ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>{a.status.replace(/_/g, ' ')}</span>
                  <span className="text-xs text-gray-400">{formatDate(a.created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
