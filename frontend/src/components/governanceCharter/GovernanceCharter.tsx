'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function approvalRequired(change: { touchesArchitecture: boolean; usesAi: boolean; touchesSecurity: boolean; touchesData: boolean; affectsCompliance: boolean }) {
  const bodies: string[] = [];
  if (change.touchesArchitecture) bodies.push('architecture_board');
  if (change.usesAi) bodies.push('ai_governance_council');
  if (change.touchesSecurity) bodies.push('security_review_board');
  if (change.touchesData) bodies.push('data_governance_council');
  if (change.affectsCompliance) bodies.push('compliance_committee');
  if (bodies.length >= 3) bodies.push('cab');
  return { bodies, quorum: bodies.length >= 3 ? 2 : 1 };
}
function deprecationDecision(monthsActive: number, usagePct: number) {
  if (monthsActive >= 18 && usagePct < 10) return 'RETIRE';
  if (usagePct < 30) return 'HOLD';
  return 'KEEP';
}

const BODY_TYPES = ['architecture_board','ai_governance_council','security_review_board','data_governance_council','compliance_committee','platform_engineering_council','product_steering','cab'];

export default function GovernanceCharter() {
  const [bodies, setBodies] = useState<any[]>([]);
  const [name, setName] = useState('Enterprise Architecture Board');
  const [bodyType, setBodyType] = useState('architecture_board');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/governance-charter/bodies`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setBodies(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/governance-charter/bodies`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, bodyType, mandate: 'Reviews feature approval, architecture/security/AI-ethics, compliance oversight, technology adoption, version mgmt, risk acceptance, deprecation, roadmap' }) });
    if (res.ok) { const d = await res.json(); setBodies([d.data, ...bodies]); setMsg(`Governance body "${name}" created`); setTimeout(() => setMsg(''), 4000); }
  };
  const ar = approvalRequired({ touchesArchitecture: true, usesAi: true, touchesSecurity: true, touchesData: false, affectsCompliance: false });
  const dd = deprecationDecision(24, 8);
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Governance Charter Bodies — {bodies.length}</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2" value={bodyType} onChange={e => setBodyType(e.target.value)}>{BODY_TYPES.map(b => <option key={b} value={b}>{b}</option>)}</select>
          <button className="bg-black text-white px-3 rounded">Create</button>
        </form>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {bodies.map((b: any) => <div key={b.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{b.name} — {b.body_type}</span><span className="text-gray-500">{b.status} • {(b.members ?? []).length} members</span></div>)}
          {bodies.length === 0 && <div className="text-gray-500">8 governance bodies (EAB, AI Governance Council, Security Review Board, Data Governance Council, Compliance Committee, Platform Engineering Council, Product Steering, CAB). AI + architecture + security change → requires <b>{ar.bodies.join(', ')}</b> (quorum {ar.quorum}). Deprecation: 24 months at 8% usage → <b>{dd}</b> (deprecationDecision). riskAcceptance + quorumMet gate approvals; CharterMember CHAIR/VICE_CHAIR/MEMBER/OBSERVER.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Bodies Table &amp; Quorum Demo</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>{bodies.length} body/bodies registered — 8 types: EAB, AI Governance Council, Security Review Board, Data Governance Council, Compliance Committee, Platform Engineering Council, Product Steering, CAB</div>
          <div>Quorum: 3-member body with 2 attendees → <b>✓ met</b> (quorumMet ceil(members/2)); riskAcceptance gates auto-approve</div>
          <div className="text-gray-500">approvalRequired: architecture+AI+security → {ar.bodies.join(', ')} (quorum {ar.quorum}); CharterMember CHAIR/VICE_CHAIR/MEMBER/OBSERVER; deprecation: 24mo @ 8% → {dd}.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
