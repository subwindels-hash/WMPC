'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 179 pure helpers (mirror of backend/src/services/experimentation.service.ts)
function assignVariant(userHash: number, variants: Array<{ name: string; weight: number }>) {
  const total = variants.reduce((a, v) => a + v.weight, 0);
  if (!total) return variants[0]?.name ?? 'control';
  const bucket = userHash % 100;
  let acc = 0;
  for (const v of variants) {
    acc += Math.round((v.weight / total) * 100);
    if (bucket < acc) return v.name;
  }
  return variants[variants.length - 1].name;
}
function conversionRate(conversions: number, impressions: number) { return impressions ? Math.round((conversions / impressions) * 10000) / 100 : 0; }
function liftPercent(controlRate: number, variantRate: number) { return controlRate ? Math.round(((variantRate - controlRate) / controlRate) * 10000) / 100 : 0; }
function significant(pValue: number, alpha = 0.05) { return pValue < alpha; }
function recommendRollback(metrics: Array<{ metric: string; control_value?: number | null; variant_value?: number | null; p_value?: number | null; significant: boolean }>) {
  const reasons: string[] = [];
  for (const m of metrics) {
    if (!m.significant) continue;
    if (m.variant_value != null && m.control_value != null && m.variant_value < m.control_value) reasons.push(`${m.metric} significantly worse (${m.variant_value} vs ${m.control_value}, p=${m.p_value})`);
  }
  return { rollback: reasons.length > 0, reasons };
}

export default function ExperimentationCenter() {
  const [experiments, setExperiments] = useState<any[]>([]);
  const [name, setName] = useState('Checkout button color A/B');
  const [hypothesis, setHypothesis] = useState('Black CTA converts higher than indigo on checkout');
  const [trafficPct, setTrafficPct] = useState('100');
  const [userHash, setUserHash] = useState('42');
  const [controlConv, setControlConv] = useState('320');
  const [variantConv, setVariantConv] = useState('371');
  const [impressions, setImpressions] = useState('5000');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/experiments/experiments`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setExperiments(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/experiments/experiments`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, hypothesis, trafficPct: parseInt(trafficPct) }),
    });
    if (res.ok) { const d = await res.json(); setExperiments([d.data, ...experiments]); setMsg(`Experiment "${name}" created (DRAFT)`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const variants = [{ name: 'control', weight: 50 }, { name: 'variant_a', weight: 50 }];
  const assigned = assignVariant(parseInt(userHash) || 0, variants);
  const cRate = conversionRate(parseInt(controlConv) || 0, parseInt(impressions) || 0);
  const vRate = conversionRate(parseInt(variantConv) || 0, parseInt(impressions) || 0);
  const lift = liftPercent(cRate, vRate);
  const sig = significant(0.031);
  const rb = recommendRollback([
    { metric: 'conversion_rate', control_value: cRate, variant_value: vRate, p_value: 0.031, significant: sig },
  ]);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Experiments (A/B + multivariate) — {experiments.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <input className="border rounded p-2 w-24" value={trafficPct} onChange={e => setTrafficPct(e.target.value)} title="traffic %" />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {experiments.map((x: any) => (
              <div key={x.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{x.name}</span><span className="text-gray-500">{x.status} • {x.traffic_pct}% traffic</span></div>
            ))}
            {experiments.length === 0 && <div className="text-gray-500">Experiment name unique/status DRAFT→RUNNING→PAUSED→COMPLETED→ROLLED_BACK/traffic_pct/hypothesis. Variants control|variant_a weight% config JSON; metrics conversion_rate|ctr|revenue|retention|lift with p_value + significant. Reuses Feature Flags Step 153 canary/percentage + CMS A/B Step 142 — no second traffic-split stack.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Live Analysis</h3>
          <div className="text-xs mt-2 space-y-2">
            <div className="flex gap-2 flex-wrap items-center">
              <input className="border rounded p-2 w-20" value={userHash} onChange={e => setUserHash(e.target.value)} title="user hash" />
              <span>user {userHash} → <b>{assigned}</b> (assignVariant)</span>
            </div>
            <div className="flex gap-2 flex-wrap items-center">
              <input className="border rounded p-2 w-24" value={controlConv} onChange={e => setControlConv(e.target.value)} title="control conversions" />
              <input className="border rounded p-2 w-24" value={variantConv} onChange={e => setVariantConv(e.target.value)} title="variant conversions" />
              <input className="border rounded p-2 w-24" value={impressions} onChange={e => setImpressions(e.target.value)} title="impressions" />
            </div>
            <div className="space-y-1 pt-1">
              <div>Control: <b>{cRate}%</b> • Variant: <b>{vRate}%</b> • Lift: <b>{lift > 0 ? '+' : ''}{lift}%</b></div>
              <div>p=0.031 → <span className={sig ? 'text-green-600' : 'text-amber-600'}>{sig ? '✓ statistically significant (p < 0.05)' : 'not significant'}</span></div>
              <div className={rb.rollback ? 'text-red-600 font-medium' : 'text-green-600'}>Auto-rollback recommendation: {rb.rollback ? `YES — ${rb.reasons.join('; ')}` : 'no — keep variant'}</div>
            </div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Experimentation Governance</h4>
        <div className="text-xs text-gray-600 dark:text-gray-400 mt-1 space-y-1">
          <div>experimentHealth(days, samples, minSamples=1000) gates conclusions; trafficEligible(userHash, trafficPct) deterministic bucketing — same discipline as Session 6 feature-flag hashing; ExperimentDashboard period/active/running/won/rolled_back/total_lift aggregates; AI experiment recommendations via Copilot Step 137. Automatic rollback on significant negative lift (recommendRollback).</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
