'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

const DIMENSIONS = ['data_mesh', 'reliability', 'accessibility', 'i18n', 'esg', 'decision_mgmt', 'documentation', 'certification', 'maturity', 'governance'];

// Session 24 pure helpers (mirror of globalReadiness.service.ts)
function globalReadinessScore(scores: Record<string, number>) {
  const vals = Object.values(scores).filter(v => typeof v === 'number');
  if (!vals.length) return { overall: 0, status: 'NOT_READY', weakest: null, strongest: null };
  const overall = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  const entries = Object.entries(scores) as Array<[string, number]>;
  return { overall, status: overall >= 90 ? 'READY' : overall >= 70 ? 'PARTIAL' : 'NOT_READY', weakest: [...entries].sort((a, b) => a[1] - b[1])[0]?.[0] ?? null, strongest: [...entries].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null };
}
function globalCoverage(total: number, supported: number) {
  return { pct: total ? Math.round((supported / total) * 100) : 100, supported, missing: Math.max(0, total - supported) };
}
function weakestLinkGate(scores: Record<string, number>, min = 70) {
  const failing = Object.entries(scores).filter(([, v]) => v < min).map(([d]) => d);
  return { pass: failing.length === 0, failing };
}

export default function GlobalReadinessCenter() {
  const [saved, setSaved] = useState<any[]>([]);
  const [period, setPeriod] = useState('2026-Q3');
  const [scores, setScores] = useState<Record<string, number>>({ data_mesh: 88, reliability: 92, accessibility: 85, i18n: 90, esg: 76, decision_mgmt: 89, documentation: 94, certification: 82, maturity: 84, governance: 91 });
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/global-readiness/scores`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setSaved(d.data ?? [])).catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/global-readiness/scores`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ period, scores }) });
    if (res.ok) { const d = await res.json(); setSaved([d.data, ...saved]); setMsg(`Global readiness ${period} — ${d.data.overall}/100 (${d.data.status})`); setTimeout(() => setMsg(''), 5000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const g = globalReadinessScore(scores);
  const gate = weakestLinkGate(scores, 70);
  const languages = globalCoverage(12, 9);
  const countries = globalCoverage(54, 51);
  const gateways = globalCoverage(5, 5); // total=5 supported=5

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Global Readiness Score ({period})</h3>
          <div className="mt-2 text-4xl font-bold">{g.overall}<span className="text-sm text-gray-500">/100</span></div>
          <div className={`text-xs font-medium ${g.status === 'READY' ? 'text-green-600' : g.status === 'PARTIAL' ? 'text-amber-600' : 'text-red-600'}`}>{g.status} — strongest: {g.strongest} • weakest: {g.weakest}</div>
          <form onSubmit={save} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-28 text-xs" value={period} onChange={e => setPeriod(e.target.value)} />
            <button className="bg-black text-white px-3 rounded text-xs">Record Score</button>
          </form>
          <div className={`text-xs mt-2 ${gate.pass ? 'text-green-600' : 'text-red-600'}`}>{gate.pass ? '✓ all dimensions ≥70' : `✗ below 70: ${gate.failing.join(', ')}`} (weakestLinkGate)</div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Global Coverage (cross-cutting)</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Languages: <b>{languages.supported}/12</b> ({languages.pct}%) — RTL + translation workflow (Step 264)</div>
            <div>Countries: <b>{countries.supported}/54</b> ({countries.pct}%) — tax/shipping/payment jurisdiction coverage</div>
            <div>Payment gateways: <b>{gateways.supported}/5</b> ({gateways.pct}%)</div>
            <div className="text-gray-500">globalCoverage(total, supported) — the "Global Readiness" cross-cutting view across i18n/l10n, localization (Step 153), gateways (Section 3), tax jurisdictions (Step 161).</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Production Gate</h3>
          <div className="text-xs mt-2">Production-ready only when ALL Part XX dimensions ≥ 90 (READY): accessibility WCAG 2.2 AA verified (263), compliance evidence (268/186/180), DR validation (268/148), observability coverage (262), docs updated (267), runbooks approved (170), exec readiness review (270).</div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Ten Part XX Dimensions (Steps 261–270) — editable</h3>
        <div className="mt-2 grid md:grid-cols-5 gap-2">
          {DIMENSIONS.map(d => (
            <div key={d} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
              <div className="text-xs font-medium">{d.replace(/_/g, ' ')}</div>
              <input className="border rounded p-1 w-full text-xs mt-1" type="number" min={0} max={100} value={scores[d]} onChange={e => setScores({ ...scores, [d]: Math.max(0, Math.min(100, parseInt(e.target.value) || 0)) })} />
              <div className="mt-1 h-1.5 bg-gray-200 rounded overflow-hidden"><div className={`h-full ${scores[d] >= 90 ? 'bg-green-500' : scores[d] >= 70 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${scores[d]}%` }} /></div>
            </div>
          ))}
        </div>
        <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
          {saved.map((s: any) => <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{s.period}</span><span className="text-gray-500">{Number(s.overall)}/100 • {s.status} • computed {new Date(s.computed_at).toLocaleString()}</span></div>)}
          {saved.length === 0 && <div className="text-gray-500">No saved scores yet — edit dimensions above and Record Score. Map: data_mesh→261, reliability→262, accessibility→263, i18n→264, esg→265, decision_mgmt→266, documentation→267, certification→268, maturity→269, governance→270.</div>}
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
