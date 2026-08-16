'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function priceElasticity(priceChangePct: number, demandChangePct: number) {
  const e = priceChangePct !== 0 ? Math.round((demandChangePct / priceChangePct) * 100) / 100 : 0;
  return { elasticity: e, elastic: Math.abs(e) > 1 };
}
function fraudRuleSimulation(current: number, proposed: number, fp: number) {
  const improvementPct = Math.max(0, Math.round((proposed - current) * 100) / 100);
  return { improvementPct, falsePositiveCost: Math.round(fp * 100), adopt: improvementPct >= 5 && fp <= 0.15 };
}
function rollbackPlan(changes: string[], steps: Record<string, string[]>) {
  const missing = changes.filter(c => !steps[c] || steps[c].length === 0);
  return { ready: missing.length === 0, missing };
}

export default function BusinessSimulation() {
  const [scenarios, setScenarios] = useState<any[]>([]);
  const [name, setName] = useState('Price increase 10% — demand elasticity');
  const [domain, setDomain] = useState('pricing');
  const [priceChg, setPriceChg] = useState('10');
  const [demandChg, setDemandChg] = useState('-8');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/simulation/scenarios`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setScenarios(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/simulation/scenarios`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, domain, parameters: { priceChangePct: parseFloat(priceChg), demandChangePct: parseFloat(demandChg) } }),
    });
    if (res.ok) { const d = await res.json(); setScenarios([d.data, ...scenarios]); setMsg(`Scenario "${name}" created`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const el = priceElasticity(parseFloat(priceChg) || 0, parseFloat(demandChg) || 0);
  const fr = fraudRuleSimulation(68, 84, 0.12);
  const rp = rollbackPlan(['promo price', 'tax rate'], { 'promo price': ['revert to old price'], 'tax rate': [] });

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Simulation Scenarios — {scenarios.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={domain} onChange={e => setDomain(e.target.value)}>{['pricing','promotions','tax','inventory','supply_chain','logistics','fraud_rules','security_policy','ai_decisions','marketplace_rules','financial_forecast'].map(d => <option key={d} value={d}>{d}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {scenarios.map((s: any) => <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{s.name}</span><span className="text-gray-500">{s.domain} • {s.status}</span></div>)}
            {scenarios.length === 0 && <div className="text-gray-500">SimulationScenario domain/parameters + SimulationRun outcome — simulate pricing/promotions/tax/inventory/supply chain/logistics/fraud rules/security policy/AI decisions/marketplace rules/financial forecasts before deployment; scenarioCompare best/safest; executive reports.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Live Sim Helpers</h3>
          <div className="flex gap-2 mt-2 flex-wrap items-center text-xs">
            <input className="border rounded p-2 w-20" value={priceChg} onChange={e => setPriceChg(e.target.value)} title="price %" />
            <input className="border rounded p-2 w-20" value={demandChg} onChange={e => setDemandChg(e.target.value)} title="demand %" />
          </div>
          <div className="text-xs mt-2 space-y-1">
            <div>price +{priceChg}% → demand {demandChg}% → elasticity <b>{el.elasticity}</b> — {el.elastic ? 'ELASTIC' : 'inelastic'} (priceElasticity)</div>
            <div>fraud rule 68% → 84% detection, 12% FP → {fr.adopt ? '✓ adopt' : '✗ reject'} (improvement {fr.improvementPct}pp)</div>
            <div>rollbackPlan: promo price ✓, tax rate ✗ → {rp.ready ? 'ready' : `missing rollback: ${rp.missing.join(', ')}`}</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Scenario Comparison &amp; Impact Analysis</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Scenario A: ₦100k revenue / risk 5 • Scenario B: ₦80k / risk 1 → best <b>A</b>, safest <b>B</b> (scenarioCompare)</div>
          <div>Rollback plan: promo price ✓ revert path; tax rate ✗ no steps → <b>{rp.ready ? 'ready' : `missing ${rp.missing.join(', ')}`}</b> (rollbackPlan)</div>
          <div className="text-gray-500">SimulationRun outcomes per scenario; impact analysis + AI recommendations; executive reports. Domains: pricing/promotions/tax/inventory/supply/logistics/fraud/security/AI/marketplace/financial forecast.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
