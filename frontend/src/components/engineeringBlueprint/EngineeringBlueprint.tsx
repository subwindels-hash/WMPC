'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Steps 201–240 pure helpers (mirror of engineeringBlueprint.service.ts)
function qualityGateCheck(gates: Array<{ name: string; passed: boolean }>) {
  const failed = gates.filter(g => !g.passed).map(g => g.name);
  return { allPassed: failed.length === 0, failed, pct: gates.length ? Math.round(((gates.length - failed.length) / gates.length) * 100) : 100 };
}
function perfBudgetStatus(actualMs: number, budgetMs: number) {
  if (actualMs <= budgetMs) return 'PASS';
  if (actualMs <= budgetMs * 1.2) return 'WARN';
  return 'FAIL';
}

export default function EngineeringBlueprint() {
  const [standards, setStandards] = useState<any[]>([]);
  const [category, setCategory] = useState('api_spec');
  const [title, setTitle] = useState('REST API Specification — v1 envelope');
  const [step, setStep] = useState('201');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/engineering-blueprint/standards`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setStandards(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/engineering-blueprint/standards`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ step: parseInt(step), category, title }),
    });
    if (res.ok) { const d = await res.json(); setStandards([d.data, ...standards]); setMsg('Standard registered'); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const qg = qualityGateCheck([{ name: 'tsc', passed: true }, { name: 'tests', passed: true }, { name: 'lint', passed: false }]);
  const pb = perfBudgetStatus(950, 1000);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Engineering Standards Registry (Steps 201–240) — {standards.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={step} onChange={e => setStep(e.target.value)} title="step" required />
            <select className="border rounded p-2" value={category} onChange={e => setCategory(e.target.value)}>{['api_spec','event_catalog','db_architecture','microservice','reference_arch','iac','cicd','testing','security','ai_engineering','design_system','docs_portal','runbooks','compliance_mapping','performance','release_governance','dx','quality_gates','support_ops','continuous_improvement'].map(c => <option key={c} value={c}>{c}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={title} onChange={e => setTitle(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Add</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
            {standards.map((s: any) => <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>Step {s.step} — {s.title}</span><span className="text-gray-500">{s.category}</span></div>)}
            {standards.length === 0 && <div className="text-gray-500">API spec repo, event catalog, DB/microservice/reference architecture, IaC, CI/CD &amp; DevSecOps, testing framework, security engineering, AI engineering standards, design system, docs portal, runbooks, compliance mapping, performance engineering, release governance, DX, quality gates, support ops, continuous improvement. Full blueprint in ENGINEERING_STANDARDS.md.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Quality Gates &amp; Perf Budgets</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>tsc ✓ tests ✓ lint ✗ → <b>{qg.pct}%</b> ({qg.allPassed ? 'releasable' : `blocked: ${qg.failed.join(', ')}`}) — qualityGateCheck</div>
            <div>950ms vs 1000ms budget → <b>{pb}</b> (perfBudgetStatus) • complianceCoverage pct • releaseGateStatus blockers.</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
