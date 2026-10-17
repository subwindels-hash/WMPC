'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import api from '@/lib/api';

/**
 * Session 13 — AI-SOC dashboard (Step 127). Renders the live security event
 * stream, incidents, dynamic agents, threat feeds and attack predictions from
 * the /ai-soc API (admin-only).
 */
export default function AiSocDashboardPage() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [agents, setAgents] = useState<any[]>([]);
  const [feeds, setFeeds] = useState<any[]>([]);
  const [predictions, setPredictions] = useState<any[]>([]);
  const [agentName, setAgentName] = useState('');
  const [agentType, setAgentType] = useState('ANOMALY_HUNTER');

  const load = useCallback(() => {
    Promise.all([
      api.get('/ai-soc/dashboard').catch(() => null),
      api.get('/ai-soc/events?limit=12').catch(() => null),
      api.get('/ai-soc/agents').catch(() => null),
      api.get('/ai-soc/feeds').catch(() => null),
      api.get('/ai-soc/predictions').catch(() => null),
    ]).then(([d, e, a, f, p]) => {
      if (d?.data?.data) setDashboard(d.data.data);
      if (e?.data?.data) setEvents(e.data.data);
      if (a?.data?.data) setAgents(a.data.data);
      if (f?.data?.data) setFeeds(f.data.data);
      if (p?.data?.data) setPredictions(p.data.data);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const spawnSecurityAgent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim()) return;
    await api.post('/ai-soc/agents', { name: agentName.trim(), type: agentType }).catch(() => null);
    setAgentName('');
    load();
  };

  const severityColor = (s: string) =>
    s === 'CRITICAL' ? 'bg-rose-100 text-rose-700' : s === 'HIGH' ? 'bg-amber-100 text-amber-700' : s === 'MEDIUM' ? 'bg-yellow-50 text-yellow-700' : 'bg-gray-100 text-gray-600';

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">AI-SOC</h1>
              <p className="text-sm text-gray-500">Enterprise security operations — live events, agents, threat feeds &amp; predictions.</p>
            </div>
            <button type="button" onClick={load} className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50">
              Refresh Telemetry
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Card title="Critical events"><p className="text-2xl font-bold text-rose-600">{dashboard?.criticalEvents ?? 0}</p></Card>
            <Card title="Open incidents"><p className="text-2xl font-bold text-amber-600">{dashboard?.openIncidents ?? 0}</p></Card>
            <Card title="Active agents"><p className="text-2xl font-bold text-gray-900">{dashboard?.activeAgents ?? 0}</p></Card>
            <Card title="Active feeds"><p className="text-2xl font-bold text-gray-900">{dashboard?.activeFeeds ?? 0}</p></Card>
          </div>

          <Card title="Spawn dynamic security agent">
            <form onSubmit={spawnSecurityAgent} className="grid sm:grid-cols-3 gap-2">
              <input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="Agent callsign (e.g. Sentinel-04)" className="rounded border px-3 py-1.5 text-xs" />
              <select value={agentType} onChange={(e) => setAgentType(e.target.value)} className="rounded border px-3 py-1.5 text-xs">
                <option value="ANOMALY_HUNTER">ANOMALY_HUNTER</option>
                <option value="FRAUD_SENTINEL">FRAUD_SENTINEL</option>
                <option value="CREDENTIAL_GUARD">CREDENTIAL_GUARD</option>
              </select>
              <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
                Spawn Agent
              </button>
            </form>
          </Card>

          <Card title="Recent security events">
            {events.length === 0 ? <p className="text-sm text-gray-500">No events yet.</p> : (
              <div className="space-y-2">
                {events.map((e: any) => (
                  <div key={e.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3 text-sm">
                    <div>
                      <p className="font-medium text-gray-900">{e.title}</p>
                      <p className="text-xs text-gray-500">{e.domain} · {e.entity_type} · {new Date(e.created_at).toLocaleString()}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${severityColor(e.severity)}`}>{e.severity}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid lg:grid-cols-3 gap-4">
            <Card title="Dynamic agents">
              {(agents as any[]).length === 0 ? <p className="text-sm text-gray-500">None spawned.</p> : (
                <div className="space-y-1 text-sm">
                  {(agents as any[]).slice(0, 6).map((a) => (
                    <div key={a.id} className="flex justify-between"><span>{a.name}</span><span className="text-gray-500">{a.status}</span></div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="Threat feeds">
              {(feeds as any[]).length === 0 ? <p className="text-sm text-gray-500">No feeds registered.</p> : (
                <div className="space-y-1 text-sm">
                  {(feeds as any[]).slice(0, 6).map((f) => (
                    <div key={f.id} className="flex justify-between"><span>{f.name}</span><span className="text-gray-500">{f.status}</span></div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="Attack predictions">
              {(predictions as any[]).length === 0 ? <p className="text-sm text-gray-500">No predictions.</p> : (
                <div className="space-y-1 text-sm">
                  {(predictions as any[]).slice(0, 6).map((p) => (
                    <div key={p.id} className="flex justify-between">
                      <span>{p.domain} · {p.attack_probability}%</span>
                      <span className="text-gray-500">{p.severity}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

