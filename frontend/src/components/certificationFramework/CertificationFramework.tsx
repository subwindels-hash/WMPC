'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function certificationResult(checklist: Array<{ passed: boolean }>) {
  const failed = checklist.filter(c => !c.passed).length;
  const score = checklist.length ? Math.round(((checklist.length - failed) / checklist.length) * 100) : 100;
  return { score, certified: failed === 0, failed };
}
function certificationGate(name: string, score: number) {
  const minScore = name === 'security' || name === 'payment' ? 90 : 80;
  return { passed: score >= minScore, minScore };
}

export default function CertificationFramework() {
  const [certs, setCerts] = useState<any[]>([]);
  const [name, setName] = useState('security');
  const [release, setRelease] = useState('v4.10.0');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/certifications/certifications`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setCerts(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/certifications/certifications`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, releaseVersion: release }) });
    if (res.ok) { const d = await res.json(); setCerts([d.data, ...certs]); setMsg(`${name} certification started for ${release}`); setTimeout(() => setMsg(''), 4000); }
  };
  const addItem = async (id: number) => {
    await fetch(`${API}/api/v1/certifications/checklist-items`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ certificationId: id, item: 'Pen test executed', evidenceUrl: 's3://evidence/pen-test.pdf' }) });
  };
  const certify = async (id: number) => {
    const res = await fetch(`${API}/api/v1/certifications/certifications/${id}/certify`, { method: 'POST', headers: { Authorization: `Bearer ${token()}` } });
    if (res.ok) { const d = await res.json(); setCerts(certs.map(c => c.id === id ? d : c)); setMsg(`Certified with score ${d.score}`); } else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };
  const cr = certificationResult([{ passed: true }, { passed: true }, { passed: false }]);
  const gate = certificationGate(name, cr.score);
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Per-Release Certifications — {certs.length}</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <select className="border rounded p-2" value={name} onChange={e => setName(e.target.value)}>{['architecture','security','performance','accessibility','ai_governance','compliance','dr','scalability','marketplace','payment','mobile'].map(n => <option key={n} value={n}>{n}</option>)}</select>
          <input className="border rounded p-2 w-32" value={release} onChange={e => setRelease(e.target.value)} />
          <button className="bg-black text-white px-3 rounded">Start Certification</button>
        </form>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {certs.map((c: any) => (
            <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
              <span>{c.name} — {c.release_version} <span className={c.status === 'CERTIFIED' ? 'text-green-600' : 'text-amber-600'}>{c.status}</span>{c.score != null ? ` • ${c.score}` : ''}</span>
              <span><button onClick={() => addItem(c.id)} className="bg-gray-200 dark:bg-gray-700 px-2 rounded text-xs mr-1">+item</button><button onClick={() => certify(c.id)} className="bg-black text-white px-2 rounded text-xs">Certify</button></span>
            </div>
          ))}
          {certs.length === 0 && <div className="text-gray-500">2/3 checklist items → score <b>{cr.score}</b>, gate for {name}: min {gate.minScore} → {gate.passed ? '✓' : '✗ not yet'} (certificationResult + certificationGate). evidenceSufficiency requires URLs for every item. Architecture/security/performance/accessibility/AI-governance/compliance/DR/scalability/marketplace/payment/mobile per release.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Certification Checklist &amp; Evidence</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Gate: 2/3 items → score <b>{cr.score}</b>, {name} min {gate.minScore} → {gate.passed ? '✓' : '✗ not yet'} (certificationResult + certificationGate)</div>
          <div>evidenceSufficiency: every checklist item needs evidence_url (DAM/S3) — missing items block certify</div>
          <div className="text-gray-500">11 per-release certs: architecture/security/performance/accessibility/ai_governance/compliance/dr/scalability/marketplace/payment/mobile — CertificationChecklist item + passed + evidence_url; certified_at recorded.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
