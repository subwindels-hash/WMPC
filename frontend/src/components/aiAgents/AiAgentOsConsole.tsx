'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 181 pure helpers (mirror of backend/src/services/aiAgentOs.service.ts)
function routeToAgent(intent: string, departments: Array<{ slug: string; routing_intents: string[] }>) {
  const lower = intent.toLowerCase();
  let best: { slug: string; hits: number } | null = null;
  for (const d of departments) {
    const hits = (d.routing_intents ?? []).filter(k => lower.includes(k.toLowerCase())).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { slug: d.slug, hits };
  }
  return best ? { departmentSlug: best.slug, confidence: Math.min(95, 50 + best.hits * 15) } : { departmentSlug: null, confidence: 10 };
}
function agentHealthScore(metrics: Array<{ success_rate?: number | null; avg_latency_ms?: number | null }>) {
  if (!metrics.length) return { score: 90, status: 'HEALTHY' };
  let score = 100;
  const avgSuccess = metrics.reduce((a, m) => a + (m.success_rate != null ? Number(m.success_rate) : 90), 0) / metrics.length;
  const avgLatency = metrics.reduce((a, m) => a + (m.avg_latency_ms ?? 500), 0) / metrics.length;
  if (avgSuccess < 90) score -= (90 - avgSuccess) * 2;
  if (avgLatency > 5000) score -= 15;
  else if (avgLatency > 2000) score -= 8;
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, status: score >= 85 ? 'HEALTHY' : score >= 60 ? 'DEGRADED' : 'UNHEALTHY' };
}
function cosineSimilarity(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

const DEPTS = [
  { slug: 'marketplace-support', routing_intents: ['how to sell', 'marketplace', 'listing', 'fee', 'commission'] },
  { slug: 'product-specialists', routing_intents: ['product', 'specs', 'size', 'color', 'warranty'] },
  { slug: 'order-support', routing_intents: ['order status', 'my order', 'tracking', 'cancel order', 'delivery'] },
  { slug: 'payment-support', routing_intents: ['payment', 'card failed', 'refund', 'invoice'] },
  { slug: 'vendor-support', routing_intents: ['vendor', 'seller', 'payout', 'withdrawal'] },
  { slug: 'dispute-escalation', routing_intents: ['dispute', 'complaint', 'escalate'] },
];

export default function AiAgentOsConsole() {
  const [agents, setAgents] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [memories, setMemories] = useState<any[]>([]);
  const [name, setName] = useState('Order Assistant');
  const [agentType, setAgentType] = useState('customer_support');
  const [intent, setIntent] = useState('my order is delayed, where is the tracking?');
  const [memKey, setMemKey] = useState('order_1042_status');
  const [memValue, setMemValue] = useState('Delayed — refund approved, waiting on wallet credit');
  const [agentId, setAgentId] = useState('1');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/ai-agents/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/commerce-os/agents`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAgents(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/ai-agents/departments`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setDepartments(d.data ?? [])).catch(() => {});
  }, []);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/commerce-os/agents`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, agentType, description: 'Dynamic agent via AI Agent OS' }),
    });
    if (res.ok) { const d = await res.json(); setAgents([d.data, ...agents]); setMsg(`Agent "${name}" registered`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const addMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('memories', { agentId: parseInt(agentId), key: memKey, value: memValue, memoryType: 'LONG', importance: 8 });
    if (d) { setMemories([d, ...memories]); setMsg('Memory stored (LONG, importance 8)'); setTimeout(() => setMsg(''), 4000); }
  };

  const registerWorkforce = async () => {
    const d = await post('customer-care-workforce', {});
    if (d) { setMsg(`Workforce registered: ${d.total} AI Customer Care agents across ${d.departments} departments`); setTimeout(() => setMsg(''), 6000); }
  };

  const routed = routeToAgent(intent, departments.length ? departments.map(d => ({ slug: d.slug, routing_intents: d.routing_intents ?? [] })) : DEPTS);
  const health = agentHealthScore([{ success_rate: 96, avg_latency_ms: 800 }, { success_rate: 88, avg_latency_ms: 3200 }]);
  // Visual product discovery demo — 16-dim fake embeddings
  const queryEmbedding = [0.9, 0.4, 0.2, 0.1, 0.8, 0.3, 0.5, 0.2, 0.7, 0.4, 0.3, 0.6, 0.2, 0.9, 0.1, 0.5];
  const candidates = [
    { product_id: 1, name: 'Wireless Headphones Pro', embedding: [0.9, 0.4, 0.2, 0.1, 0.8, 0.3, 0.5, 0.2, 0.7, 0.4, 0.3, 0.6, 0.2, 0.9, 0.1, 0.5], price: 45000, color: 'black' },
    { product_id: 2, name: 'Budget Earbuds', embedding: [0.8, 0.3, 0.2, 0.1, 0.6, 0.3, 0.4, 0.2, 0.5, 0.3, 0.2, 0.5, 0.2, 0.7, 0.1, 0.4], price: 12000, color: 'white' },
    { product_id: 3, name: 'Studio Headphones Gold', embedding: [0.7, 0.5, 0.3, 0.2, 0.7, 0.4, 0.5, 0.3, 0.6, 0.5, 0.3, 0.5, 0.3, 0.8, 0.2, 0.4], price: 85000, color: 'gold' },
    { product_id: 4, name: 'Bluetooth Speaker', embedding: [0.2, 0.8, 0.6, 0.3, 0.2, 0.7, 0.1, 0.5, 0.2, 0.1, 0.8, 0.2, 0.6, 0.1, 0.7, 0.3], price: 25000, color: 'black' },
    { product_id: 5, name: 'Headphones in Black', embedding: [0.9, 0.4, 0.2, 0.1, 0.8, 0.3, 0.5, 0.2, 0.7, 0.4, 0.3, 0.6, 0.2, 0.9, 0.1, 0.5], price: 30000, color: 'black' },
  ];
  const visual = candidates
    .map(c => ({ ...c, sim: cosineSimilarity(queryEmbedding, c.embedding) }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 4)
    .map(c => ({ product_id: c.product_id, name: c.name, score: Math.round(c.sim * 100), matchType: c.price < 45000 * 0.9 ? 'cheaper' : c.price > 45000 * 1.1 ? 'premium' : c.color !== 'black' ? 'different_color' : 'lookalike' }));

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Agent Registry — {agents.length} agents ({agents.filter((a: any) => a.agent_type === 'customer_care').length} customer care)</h3>
          <form onSubmit={register} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={agentType} onChange={e => setAgentType(e.target.value)}>{['customer_support','sales','marketing','inventory','fraud','accounting','procurement','logistics','finance','customer_care'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Register</button>
          </form>
          <button onClick={registerWorkforce} className="mt-2 bg-indigo-600 text-white px-3 rounded text-xs">⚡ Deploy 200 AI Customer Care Agents (v4.8)</button>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {agents.map((a: any) => (
              <div key={a.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{a.name} — {a.agent_type}</span><span className="text-gray-500">{a.status} • v{a.version} • {a.tasks_completed} tasks</span></div>
            ))}
            {agents.length === 0 && <div className="text-gray-500">AiAgent registry via /commerce-os/agents. Each of the 200 Customer Care agents has a fixed name/avatar/personality/languages/escalation in config, always labeled as AI, permission-scoped, auto-routed by intent — identity never changes mid-conversation (v4.8).</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Intent Routing (agent-to-agent handoff)</h3>
          <input className="border rounded p-2 mt-2 w-full text-xs" value={intent} onChange={e => setIntent(e.target.value)} />
          <div className="text-xs mt-2">→ routed to <b>{routed.departmentSlug ?? 'no department'}</b> (confidence {routed.confidence}%) — routeToAgent matches intent keywords across departments; handoff reuses shared AiAgentSession context, one continuous conversation.</div>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-2">Memory (short/long): AiAgentMemory key/value/importance — memoryRecall scores by keyword + importance. Tools: AiAgentTool registry with permissions. Permissions: validateAgentPermission(resource, action). Supervisor: supervisorReview checks output length + banned terms — reassigns but never bypasses authorization.</div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Fleet Health (agentHealthScore)</h4>
          <div className="text-xs mt-2">2 periods: 96%/800ms + 88%/3200ms → <b>{health.score}/100 — {health.status}</b></div>
          <div className="text-gray-500 text-xs mt-1">AiAgentMetric agent_id/period/tasks/avg_latency_ms/success_rate/cost_units; cost tracking via taskCost(units × price).</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Long-Term Memory</h4>
          <form onSubmit={addMemory} className="flex gap-1 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 w-16" value={agentId} onChange={e => setAgentId(e.target.value)} title="agent id" required />
            <input className="border rounded p-2 flex-1" value={memKey} onChange={e => setMemKey(e.target.value)} placeholder="key" required />
          </form>
          <input className="border rounded p-2 mt-1 w-full text-xs" value={memValue} onChange={e => setMemValue(e.target.value)} placeholder="value" />
          <button onClick={addMemory} className="mt-2 bg-black text-white px-3 rounded text-xs">Store Memory</button>
          <div className="mt-1 text-xs space-y-1 max-h-24 overflow-auto">
            {memories.map((m: any) => <div key={m.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">{m.key} (imp {m.importance})</div>)}
            {memories.length === 0 && <div className="text-gray-500">Shared context persists across handoffs — {memKey}</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h4 className="font-semibold text-sm">Visual Product Discovery (v4.8)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div className="text-gray-500 mb-1">Customer uploads an image → agent runs image analysis + similarity search against existing embeddings (Step 171) + product media (Step 129) → ranked alternatives:</div>
            {visual.map((v: any) => (
              <div key={v.product_id} className="flex justify-between p-1 bg-white/70 dark:bg-gray-800 rounded"><span>{v.name}</span><span className="text-gray-500">{v.score}% • {v.matchType}</span></div>
            ))}
          </div>
          <div className="text-xs text-gray-500 mt-1">Natural-language refinement: &quot;show this in black&quot;, &quot;cheaper&quot;, &quot;only in Lagos&quot; → cosineSimilarity + price/color/location filters. Analytics via BI Step 138.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
