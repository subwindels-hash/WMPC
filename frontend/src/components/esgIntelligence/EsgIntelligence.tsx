'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function carbonTrend(entries: Array<{ co2e_kg: number }>) {
  if (entries.length < 2) return { deltaPct: 0, improving: true };
  const first = entries[0].co2e_kg, last = entries[entries.length - 1].co2e_kg;
  const deltaPct = first ? Math.round(((last - first) / first) * 1000) / 10 : 0;
  return { deltaPct, improving: last <= first };
}
function goalStatus(currentTons: number, targetTons: number) {
  if (currentTons <= targetTons) return 'ACHIEVED';
  return ((currentTons - targetTons) / targetTons) * 100 > 20 ? 'BEHIND' : 'ON_TRACK';
}
function esgScore(e: number, s: number, g: number) { return Math.round((e + s + g) / 3); }

export default function EsgIntelligence() {
  const [reports, setReports] = useState<any[]>([]);
  const [carbon, setCarbon] = useState<any[]>([]);
  const [period, setPeriod] = useState('2026-08');
  const [env, setEnv] = useState('72');
  const [social, setSocial] = useState('78');
  const [gov, setGov] = useState('85');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/esg/reports`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setReports(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/esg/carbon`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setCarbon(d.data ?? [])).catch(() => {});
  }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/esg/reports`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ period, environmental: parseFloat(env), social: parseFloat(social), governance: parseFloat(gov) }) });
    if (res.ok) { const d = await res.json(); setReports([d.data, ...reports]); setMsg(`ESG report ${period} — overall ${d.data.overall_score}`); setTimeout(() => setMsg(''), 4000); }
  };
  const ct = carbonTrend([{ co2e_kg: 1200 }, { co2e_kg: 1080 }, { co2e_kg: 950 }]);
  const gs = goalStatus(950, 800);
  const overall = esgScore(parseFloat(env) || 0, parseFloat(social) || 0, parseFloat(gov) || 0);
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">ESG Reports (extends Step 153 sustainability) — {reports.length}</h3>
          <form onSubmit={save} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-24" value={period} onChange={e => setPeriod(e.target.value)} required />
            <input className="border rounded p-2 w-16" value={env} onChange={e => setEnv(e.target.value)} title="environmental" />
            <input className="border rounded p-2 w-16" value={social} onChange={e => setSocial(e.target.value)} title="social" />
            <input className="border rounded p-2 w-16" value={gov} onChange={e => setGov(e.target.value)} title="governance" />
            <button className="bg-black text-white px-3 rounded">Save</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {reports.map((r: any) => <div key={r.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{r.period}</span><span className="text-gray-500">E{r.environmental_score} S{r.social_score} G{r.governance_score} • {r.overall_score}</span></div>)}
            {reports.length === 0 && <div className="text-gray-500">Live: E{env} S{social} G{gov} → overall <b>{overall}</b> (esgScore). Carbon trend 1200→950kg → <b>{ct.deltaPct}%</b> ({ct.improving ? 'improving ✓' : 'increasing'}). Goal 800t vs 950t → <b>{gs}</b> (goalStatus). Reuses CarbonFootprint/SustainabilityMetric models from Session 16.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">ESG Intelligence</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Carbon footprint tracking, energy monitoring, infra efficiency, cloud sustainability, green hosting, vendor sustainability scores, supplier ESG evaluation, dashboards, carbon-reduction goals (CarbonGoal year/target/baseline), regulatory reporting (NDPR/GHG Protocol/CSRD), benchmarking.</div>
            <div className="text-gray-500">API: POST /esg/metrics|carbon|carbon-goals|reports. supplierEsg flags high-risk suppliers (score &lt;50).</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Carbon Goals &amp; Supplier ESG</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Goal: 800t target vs 950t current → <b>{gs}</b> (goalStatus; &gt;20% over → BEHIND)</div>
          <div>Carbon trend 1200→950kg → <b>{ct.deltaPct}%</b> ({ct.improving ? 'improving ✓' : 'increasing'}) (carbonTrend)</div>
          <div className="text-gray-500">supplierEsg: avg score + high-risk count (&lt;50) flags suppliers for review; CarbonGoal year/target/baseline; regulatory reporting (NDPR/GHG Protocol/CSRD); reuses CarbonFootprint/SustainabilityMetric (Session 16). API: POST /esg/carbon-goals.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
