'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function networkHealth(nodes: Array<{ status: string }>) {
  const healthy = nodes.filter(n => n.status === 'HEALTHY' || n.status === 'ACTIVE').length;
  const pct = nodes.length ? Math.round((healthy / nodes.length) * 100) : 100;
  return { healthy, degraded: nodes.length - healthy, pct, status: pct >= 90 ? 'HEALTHY' : pct >= 60 ? 'DEGRADED' : 'CRITICAL' };
}
function aiTwinRecommendation(health: number, trend: string, util: number) {
  if (health < 60 || trend === 'down') return { recommendation: 'Investigate twin degradation — consider capacity expansion', priority: 'HIGH' };
  if (util > 90) return { recommendation: 'Capacity at risk — scale before saturation', priority: 'MEDIUM' };
  return { recommendation: 'Twin healthy — continue monitoring', priority: 'LOW' };
}

export default function DigitalTwinPlatform() {
  const [networks, setNetworks] = useState<any[]>([]);
  const [replays, setReplays] = useState<any[]>([]);
  const [name, setName] = useState('Marketplace Twin');
  const [networkType, setNetworkType] = useState('marketplace');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/digital-twin-platform/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    fetch(`${API}/api/v1/digital-twin-platform/networks`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setNetworks(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/digital-twin-platform/replays`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setReplays(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('networks', { name, networkType, nodes: [{ id: 'orders', status: 'HEALTHY' }, { id: 'payments', status: 'HEALTHY' }, { id: 'logistics', status: 'DEGRADED' }] });
    if (d) { setNetworks([d, ...networks]); setMsg(`Twin network "${name}" created`); setTimeout(() => setMsg(''), 4000); }
  };

  const h = networkHealth([{ status: 'HEALTHY' }, { status: 'HEALTHY' }, { status: 'DEGRADED' }]);
  const rec = aiTwinRecommendation(h.pct, 'flat', 95);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Twin Networks (extends Step 160) — {networks.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={networkType} onChange={e => setNetworkType(e.target.value)}>{['marketplace','warehouse','logistics','infrastructure','financial','customer_journey','vendor_ops','security_ops','ai_ops','network'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {networks.map((n: any) => <div key={n.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{n.name} — {n.network_type}</span><span className="text-gray-500">health {n.health_score} • {(n.nodes ?? []).length} nodes</span></div>)}
            {networks.length === 0 && <div className="text-gray-500">DigitalTwinNetwork nodes/edges JSON per domain (marketplace/warehouse/logistics/infra/financial/customer-journey/vendor-ops/security-ops/ai-ops/network) + TwinReplay HISTORICAL|SCENARIO|INCIDENT windows. Reuses Step 160 twinHealthScore/predictFailure/forecastCapacity.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Network Health + AI Recommendation</h3>
          <div className="text-xs mt-2">3 nodes (2 healthy, 1 degraded) → <b>{h.pct}% — {h.status}</b> (networkHealth)</div>
          <div className={`text-xs mt-1 font-medium ${rec.priority === 'HIGH' ? 'text-red-600' : rec.priority === 'MEDIUM' ? 'text-amber-600' : 'text-green-600'}`}>→ {rec.recommendation} [{rec.priority}]</div>
          <div className="text-gray-500 text-xs mt-1">Replays: {replays.length} — replayWindow validates ≤90-day windows; failureProbability thresholds; historical replay + operational dashboards feed Step 190 Command Center.</div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Node Status Grid &amp; Failure Probability</h4>
        <div className="mt-2 grid grid-cols-3 gap-1 text-xs">
          {[{ n: 'orders', s: 'HEALTHY' }, { n: 'payments', s: 'HEALTHY' }, { n: 'logistics', s: 'DEGRADED' }].map(x => (
            <div key={x.n} className={`p-2 rounded ${x.s === 'HEALTHY' ? 'bg-green-100 dark:bg-green-900/30' : 'bg-amber-100 dark:bg-amber-900/30'}`}>{x.n}<div className="text-gray-500">{x.s}</div></div>
          ))}
        </div>
        <div className="text-xs mt-2">failureProbability: 1 of 3 metrics over threshold → <b>{Math.min(95, Math.round((1 / 3) * 80 + 1 * 5))}%</b> (atRisk) — aiTwinRecommendation escalates. TwinReplay supports HISTORICAL|SCENARIO|INCIDENT windows ≤90 days; predictive analytics feed Step 190 Command Center.</div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
