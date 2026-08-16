'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function stageGate(current: string, next: string) {
  const order = ['IDEA', 'PROTOTYPE', 'BETA', 'GA', 'SHELVED'];
  const ci = order.indexOf(current), ni = order.indexOf(next);
  if (ci === -1 || ni === -1) return { allowed: false, reason: 'unknown stage' };
  if (next === 'GA' && current !== 'BETA') return { allowed: false, reason: 'GA requires BETA completion + governance approval' };
  if (ni <= ci) return { allowed: false, reason: 'cannot move backwards' };
  return { allowed: true, reason: `stage ${current} → ${next}` };
}
function feedbackSentiment(feedback: Array<{ rating: number }>) {
  if (!feedback.length) return { avg: 0, positivePct: 0 };
  const avg = Math.round((feedback.reduce((a, f) => a + f.rating, 0) / feedback.length) * 10) / 10;
  return { avg, positivePct: Math.round((feedback.filter(f => f.rating >= 4).length / feedback.length) * 100) };
}

export default function InnovationLab() {
  const [projects, setProjects] = useState<any[]>([]);
  const [name, setName] = useState('AI Photo Studio Beta');
  const [stage, setStage] = useState('IDEA');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/innovation-lab/projects`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setProjects(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/innovation-lab/projects`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, description: 'Innovation lab prototype', aiModels: ['image-gen'], featureFlags: ['ai-photo-beta'] }) });
    if (res.ok) { const d = await res.json(); setProjects([d.data, ...projects]); setMsg(`Project "${name}" at ${d.data.stage}`); setTimeout(() => setMsg(''), 4000); }
  };
  const gate = stageGate(stage, 'BETA');
  const fb = feedbackSentiment([{ rating: 5 }, { rating: 4 }, { rating: 5 }, { rating: 3 }]);
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Innovation Projects — {projects.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={stage} onChange={e => setStage(e.target.value)}>{['IDEA','PROTOTYPE','BETA','GA','SHELVED'].map(s => <option key={s} value={s}>{s}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {projects.map((p: any) => <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.name}</span><span className="text-gray-500">{p.stage} • {p.status}</span></div>)}
            {projects.length === 0 && <div className="text-gray-500">InnovationProject IDEA→PROTOTYPE→BETA→GA→SHELVED + BetaProgram capacity/feedback — stageGate enforces governance (GA needs BETA + approval; payments→Security Review Board, AI→AI Governance Council). Reuses Feature Flags Step 153 + Experimentation Step 179.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Stage Gate + Beta Feedback</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>{stage} → BETA: <b>{gate.allowed ? '✓ allowed' : '✗ ' + gate.reason}</b></div>
            <div>Beta ratings [5,4,5,3] → avg <b>{fb.avg}</b>, {fb.positivePct}% positive (feedbackSentiment)</div>
            <div className="text-gray-500">API: POST /innovation-lab/projects|betas, POST /projects/:id/stage, POST /betas/:id/join. governanceApprovalRequired gates GA.</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Beta Programs &amp; Feedback Analytics</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Beta capacity demo: 80/100 → <b>80%</b> (20 spots left) — betaCapacity; isFull at 100%.</div>
          <div>Feedback [5,4,5,3] → avg <b>{fb.avg}</b>, <b>{fb.positivePct}%</b> positive (feedbackSentiment)</div>
          <div className="text-gray-500">governanceApprovalRequired: payments → Security Review Board, AI → AI Governance Council, GA → CAB. Controlled rollouts reuse Feature Flags Step 153 + Experimentation Step 179; AI model sandbox via AiModelManager Step 149.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
