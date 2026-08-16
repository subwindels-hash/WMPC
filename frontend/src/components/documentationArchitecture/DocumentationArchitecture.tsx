'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

const VOLUMES = [
  { volume: 1, title: 'Core Platform' }, { volume: 2, title: 'Marketplace & Commerce' }, { volume: 3, title: 'Product Catalog & Inventory' },
  { volume: 4, title: 'Fintech, Wallet & Payments' }, { volume: 5, title: 'AI Platform & AI Agent OS' }, { volume: 6, title: 'Cybersecurity & SOC' },
  { volume: 7, title: 'Search / Analytics / BI' }, { volume: 8, title: 'Developer Platform & SDKs' }, { volume: 9, title: 'API & Integration Specs' },
  { volume: 10, title: 'Database & Data Architecture' }, { volume: 11, title: 'Infrastructure & DevOps' }, { volume: 12, title: 'UI/UX Design System' },
  { volume: 13, title: 'Operations & Support' }, { volume: 14, title: 'Governance, Risk & Compliance' }, { volume: 15, title: 'Deployment / DR / BC' },
  { volume: 16, title: 'Administrator / Vendor / Customer Guides' },
];
function volumeForTopic(topic: string) {
  const t = topic.toLowerCase();
  const map: Array<[string, number]> = [['payment', 4], ['wallet', 4], ['ai agent', 5], ['ai', 5], ['security', 6], ['search', 7], ['analytics', 7], ['sdk', 8], ['developer', 8], ['api', 9], ['database', 10], ['infra', 11], ['devops', 11], ['design', 12], ['operations', 13], ['governance', 14], ['compliance', 14], ['dr', 15], ['admin', 16], ['vendor', 2], ['marketplace', 2], ['catalog', 3], ['product', 3]];
  for (const [key, vol] of map) if (t.includes(key)) return vol;
  return null;
}

export default function DocumentationArchitecture() {
  const [created, setCreated] = useState<any[]>([]);
  const [topic, setTopic] = useState('AI agent security');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/documentation/volumes`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setCreated(d.data ?? [])).catch(() => {});
  }, []);
  const seed = async () => {
    const vol = volumeForTopic(topic) ?? 1;
    const res = await fetch(`${API}/api/v1/documentation/volumes`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ volume: vol, title: VOLUMES[vol - 1].title }) });
    if (res.ok) { const d = await res.json(); setCreated([d.data, ...created]); setMsg(`Volume ${vol} seeded — "${topic}" routed there`); setTimeout(() => setMsg(''), 4000); }
  };
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">16-Volume Documentation Library (replaces the single spec)</h3>
        <div className="flex gap-2 mt-2 flex-wrap text-xs">
          <input className="border rounded p-2 flex-1" value={topic} onChange={e => setTopic(e.target.value)} placeholder="topic → volume router" />
          <button onClick={seed} className="bg-black text-white px-3 rounded text-xs">Seed Volume</button>
        </div>
        <div className="mt-2 text-xs">"{topic}" → <b>Volume {volumeForTopic(topic) ?? '?'}</b> (volumeForTopic)</div>
        <div className="mt-2 grid md:grid-cols-4 gap-1">
          {VOLUMES.map(v => (
            <div key={v.volume} className={`p-1.5 rounded text-xs ${created.some((c: any) => c.volume === v.volume) ? 'bg-green-100 dark:bg-green-900/30' : 'bg-gray-100 dark:bg-gray-800'}`}>V{v.volume} {v.title}</div>
          ))}
        </div>
        <div className="text-xs text-gray-500 mt-2">DocumentationVolume + DocumentationPage (slug/content) per volume; docCoverage pct; pages seeded for each module as built (129–290).</div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Volume Coverage &amp; Topic Router</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>16 volumes — {created.some((c: any) => c.volume) ? 'seeded volumes shown in green' : 'none seeded yet'} — docCoverage populated/total/pct</div>
          <div>Topic router: &quot;{topic}&quot; → <b>Volume {volumeForTopic(topic) ?? '?'}</b> (volumeForTopic)</div>
          <div className="text-gray-500">DocumentationPage per volume (slug/content); every module shipped (Sessions 1–23) has a volume home; ENGINEERING_STANDARDS.md + SESSION_*_STRUCTURE docs feed volumes 9/10/11/12/14.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
