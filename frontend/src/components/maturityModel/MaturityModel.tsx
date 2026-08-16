'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function levelName(level: number) {
  const names: Record<number, string> = { 1: 'Initial', 2: 'Managed', 3: 'Defined', 4: 'Quantitatively Managed', 5: 'Optimized' };
  return names[level] ?? 'Initial';
}
function overallMaturity(levels: Record<string, number>) {
  const vals = Object.values(levels).filter(l => l >= 1 && l <= 5);
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 1;
}
function gapAnalysis(current: Record<string, number>, target: Record<string, number>) {
  return Object.entries(target).map(([d, t]) => ({ dimension: d, current: current[d] ?? 1, target: t, gap: Math.max(0, t - (current[d] ?? 1)) })).filter(g => g.gap > 0).sort((a, b) => b.gap - a.gap);
}

const DIMS = ['architecture', 'security', 'ai', 'data_governance', 'observability', 'operations', 'dx', 'marketplace_ops', 'customer_experience', 'vendor_success', 'compliance', 'platform_reliability'];

export default function MaturityModel() {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [dimensions, setDimensions] = useState<any[]>([]);
  const [period, setPeriod] = useState('2026-Q3');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/maturity/assessments`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAssessments(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/maturity/dimensions`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setDimensions(d.data ?? [])).catch(() => {});
  }, []);
  const run = async () => {
    const levels: Record<string, number> = { architecture: 4, security: 3, ai: 3, data_governance: 3, observability: 4, operations: 4, dx: 3, marketplace_ops: 4, customer_experience: 4, vendor_success: 3, compliance: 3, platform_reliability: 4 };
    const res = await fetch(`${API}/api/v1/maturity/assessments`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ period, levels }) });
    if (res.ok) { const d = await res.json(); setAssessments([d.data, ...assessments]); setMsg(`Assessment ${period} — overall ${d.data.overall}/5`); setTimeout(() => setMsg(''), 4000); }
  };
  const current = { security: 3, observability: 3, ai: 3 };
  const target = { security: 5, observability: 5, ai: 4 };
  const gaps = gapAnalysis(current, target);
  const overall = overallMaturity(current);
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Platform Maturity Model (Levels 1–5) — {assessments.length} assessments</h3>
        <div className="flex gap-2 mt-2 flex-wrap items-center text-xs">
          <input className="border rounded p-2 w-28" value={period} onChange={e => setPeriod(e.target.value)} />
          <button onClick={run} className="bg-black text-white px-3 rounded text-xs">Run Assessment</button>
        </div>
        <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
          {assessments.map((a: any) => <div key={a.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{a.period}</span><span className="text-gray-500">overall {Number(a.overall)}/5</span></div>)}
          {assessments.length === 0 && <div className="text-gray-500">12 dimensions across architecture/security/AI/data governance/observability/operations/DX/marketplace ops/customer experience/vendor success/compliance/reliability. Current {JSON.stringify(current)} → gaps: {gaps.map(g => `${g.dimension} +${g.gap}`).join(', ')}. Overall now <b>{overall}/5</b> ({levelName(3)}). improvementPlan per dimension + gapAnalysis drive the continuous-improvement roadmap. Registered dimensions: {dimensions.length}.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Dimension Levels &amp; Gap Plan</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Current {JSON.stringify(current)} vs target {JSON.stringify(target)} → gaps: {gaps.map(g => `${g.dimension} +${g.gap}`).join(', ') || 'none'} (gapAnalysis)</div>
          <div>Overall now <b>{overall}/5</b> ({levelName(3)}) — 12 dimensions across the Part XX stack</div>
          <div className="text-gray-500">improvementPlan(dimension, level) returns concrete steps; maturityAssessment period/dimensions/overall; Level 5 = Optimized; continuous-improvement roadmap fed to Step 240 EvolutionReview.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
