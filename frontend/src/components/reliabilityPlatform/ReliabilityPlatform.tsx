'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function errorBudgetStatus(budgetPct: number) {
  if (budgetPct <= 0) return 'EXHAUSTED';
  if (budgetPct < 30) return 'DEPLETING';
  return 'HEALTHY';
}
function budgetConsumption(sloTarget: number, observed: number) {
  const allowedErrors = 100 - sloTarget;
  const observedErrors = 100 - observed;
  const consumedPct = allowedErrors > 0 ? Math.round((observedErrors / allowedErrors) * 100) : 100;
  return { consumedPct: Math.min(200, consumedPct), remainingPct: Math.max(0, 100 - consumedPct) };
}
function predictiveFailure(series: number[], threshold: number) {
  if (series.length < 2) return { predicted: false, nextValue: series[0] ?? 0, trend: 'flat' };
  const last = series[series.length - 1], prev = series[series.length - 2];
  const delta = last - prev;
  return { predicted: last + delta > threshold, nextValue: Math.round((last + delta) * 100) / 100, trend: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat' };
}

export default function ReliabilityPlatform() {
  const [budgets, setBudgets] = useState<any[]>([]);
  const [rcas, setRcas] = useState<any[]>([]);
  const [service, setService] = useState('order-service');
  const [sloTarget, setSloTarget] = useState('99.9');
  const [observed, setObserved] = useState('99.85');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/reliability/error-budgets`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setBudgets(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/reliability/rcas`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setRcas(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const bc = budgetConsumption(parseFloat(sloTarget) || 0, parseFloat(observed) || 0);
    const res = await fetch(`${API}/api/v1/reliability/error-budgets`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ service, period: '2026-08', sloTarget: parseFloat(sloTarget), errorBudgetPct: bc.remainingPct }) });
    if (res.ok) { const d = await res.json(); setBudgets([d.data, ...budgets]); setMsg(`Error budget recorded (${d.data.status})`); setTimeout(() => setMsg(''), 4000); }
  };
  const bc = budgetConsumption(parseFloat(sloTarget) || 0, parseFloat(observed) || 0);
  const pf = predictiveFailure([42, 48, 55, 61, 70], 75);
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Error Budgets (extends Step 148/170) — {budgets.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={service} onChange={e => setService(e.target.value)} required />
            <input className="border rounded p-2 w-20" value={sloTarget} onChange={e => setSloTarget(e.target.value)} title="SLO %" />
            <input className="border rounded p-2 w-20" value={observed} onChange={e => setObserved(e.target.value)} title="observed %" />
            <button className="bg-black text-white px-3 rounded">Record</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {budgets.map((b: any) => <div key={b.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{b.service} — SLO {Number(b.slo_target)}%</span><span className="text-gray-500">{b.status} • {Number(b.error_budget_pct)}% budget left</span></div>)}
            {budgets.length === 0 && <div className="text-gray-500">SLO {sloTarget}% vs observed {observed}% → consumed <b>{bc.consumedPct}%</b>, remaining <b>{bc.remainingPct}%</b> — <b>{errorBudgetStatus(bc.remainingPct)}</b>. RCAs: {rcas.length} (root cause analysis with symptoms/fix/status). predictiveFailure([42,48,55,61,70], 75) → next {pf.nextValue} {pf.predicted ? '⚠ predicted breach' : '(ok)'}.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Reliability Tooling</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Centralized logging, distributed tracing, metrics, business-KPI monitoring, AI model/agent observability, RUM, synthetic monitoring, dependency mapping, SLO dashboards, error-budget tracking, RCA, alert correlation, predictive failure detection, exec ops dashboard — reuses Step 148 telemetry + Step 170 SloSliSla; no second stack.</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — RCA Table &amp; Budget Consumption</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>SLO {sloTarget}% vs observed {observed}% → consumed <b>{bc.consumedPct}%</b>, remaining <b>{bc.remainingPct}%</b> — <b>{errorBudgetStatus(bc.remainingPct)}</b> (budgetConsumption)</div>
          <div>Predictive failure: series [42,48,55,61,70] → next <b>{pf.nextValue}</b> {pf.predicted ? '⚠ breach predicted' : '(ok)'} (predictiveFailure)</div>
          <div className="text-gray-500">RCAs: {rcas.length} — RootCauseAnalysis incident_id/service/symptoms/root_cause/fix/status OPEN→IDENTIFIED→FIXED→VERIFIED; rcaHypothesis ranks dependency likelihood; alert correlation via Step 148.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
