'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
const CATEGORIES = ['cloud','ai_model','storage','api','database','network','infra','support'];

// Step 176 pure helpers (mirror of backend/src/services/finOps.service.ts)
function costForecast(history: number[], method: 'avg' | 'linear' = 'avg') {
  if (history.length === 0) return { forecast: 0, confidence: 50 };
  if (method === 'avg') {
    const forecast = history.reduce((a, b) => a + b, 0) / history.length;
    const variance = history.reduce((a, b) => a + Math.pow(b - forecast, 2), 0) / history.length;
    return { forecast: Math.round(forecast * 100) / 100, confidence: Math.max(50, Math.round(100 - Math.sqrt(variance) / (forecast || 1) * 100)) };
  }
  const n = history.length;
  const xMean = (n - 1) / 2;
  const yMean = history.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (i - xMean) * (history[i] - yMean); den += Math.pow(i - xMean, 2); }
  const slope = den ? num / den : 0;
  return { forecast: Math.round(Math.max(0, yMean + slope * (n - xMean)) * 100) / 100, confidence: n >= 4 ? 85 : 65 };
}
function budgetStatus(budget: number, spent: number, threshold = 80) {
  const spentPct = budget ? Math.round((spent / budget) * 100) : 0;
  return { spentPct, remaining: Math.round((budget - spent) * 100) / 100, alerted: spentPct >= threshold, overBudget: spent > budget };
}
function cac(cost: number, customers: number) { return customers ? Math.round((cost / customers) * 100) / 100 : 0; }
function roi(inv: number, ret: number) { return inv ? Math.round(((ret - inv) / inv) * 1000) / 10 : 0; }

export default function FinOpsDashboard() {
  const [costs, setCosts] = useState<any[]>([]);
  const [category, setCategory] = useState('ai_model');
  const [service, setService] = useState('gpt-4o-inference');
  const [amount, setAmount] = useState('1250');
  const [period, setPeriod] = useState('2026-08');
  const [budget, setBudget] = useState('10000');
  const [spent, setSpent] = useState('8600');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/finops/costs?period=${period}`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setCosts(d.data ?? [])).catch(() => {});
  }, [period]);

  const record = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/finops/costs`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ category, service, amount: parseFloat(amount), period }),
    });
    if (res.ok) { const d = await res.json(); setCosts([d.data, ...costs]); setMsg(`${service} cost recorded (${period})`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const fc = costForecast([8200, 9100, 10500, 11800, 13200], 'linear');
  const bs = budgetStatus(parseFloat(budget) || 0, parseFloat(spent) || 0, 80);
  const cacV = cac(250000, 40);
  const roiV = roi(500000, 850000);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Cost Items — {costs.length} ({period})</h3>
          <form onSubmit={record} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={category} onChange={e => setCategory(e.target.value)}>{CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}</select>
            <input className="border rounded p-2 flex-1" value={service} onChange={e => setService(e.target.value)} required />
            <input className="border rounded p-2 w-24" value={amount} onChange={e => setAmount(e.target.value)} required />
            <input className="border rounded p-2 w-24" value={period} onChange={e => setPeriod(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Record</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {costs.map((c: any) => (
              <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{c.service} ({c.category})</span><span className="text-gray-500">{c.currency} {Number(c.amount).toLocaleString()}</span></div>
            ))}
            {costs.length === 0 && <div className="text-gray-500">CostItem category cloud|ai_model|storage|api|database|network|infra|support/service/amount/currency/period. Analytics reuses Wallet/Ledger + BI Step 138 + Observability Step 148 — no second cost stack.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Cost Forecast (linear regression)</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>History: ₦8.2k → ₦13.2k over 5 months → next month <b>${fc.forecast.toLocaleString()}</b> (confidence {fc.confidence}%)</div>
            <div className="text-gray-500">CostForecast category/period unique/predicted_cost/confidence; BudgetAlert category/budget_amount/spent_amount/threshold_pct/triggered; FinOpsDashboard period/total_cost/revenue/cost_of_revenue/savings.</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Budget Status (budgetStatus)</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-24" value={budget} onChange={e => setBudget(e.target.value)} title="budget" />
            <input className="border rounded p-2 w-24" value={spent} onChange={e => setSpent(e.target.value)} title="spent" />
          </div>
          <div className="mt-2 h-2 bg-gray-200 rounded overflow-hidden"><div className={`h-full ${bs.overBudget ? 'bg-red-600' : bs.alerted ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${Math.min(100, bs.spentPct)}%` }} /></div>
          <div className="text-xs mt-1"><b>{bs.spentPct}%</b> spent — {bs.overBudget ? '⚠ OVER BUDGET' : bs.alerted ? '⚠ alert threshold' : 'ok'} • remaining {bs.remaining}</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">CAC & ROI</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>₦250k spend / 40 customers → CAC <b>₦{cacV.toLocaleString()}</b></div>
            <div>₦500k invested → ₦850k return → ROI <b>+{roiV}%</b></div>
            <div className="text-gray-500">vendorProfitability(revenue - COGS - ops) → margin% — marketplace revenue/vendor profitability from existing ledger.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Category Spend (categoryTotals)</h4>
          <div className="text-xs mt-2 space-y-1">
            {[{ c: 'ai_model', t: 4200 }, { c: 'cloud', t: 3100 }, { c: 'api', t: 1300 }].map(x => (
              <div key={x.c} className="flex justify-between"><span>{x.c}</span><span>${x.t.toLocaleString()}</span></div>
            ))}
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Budget Alerts</h4>
          <div className="text-xs mt-2">POST /finops/budget-alerts category/budget_amount/spent_amount/threshold_pct → BudgetAlert triggered flag. Alert delivery reuses Notification Center Step 152 (email/Slack/Teams).</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
