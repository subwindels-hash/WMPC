'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

const SLOTS = [
  { step: 251, name: 'Quantum-Ready Cryptography Integration', domain: 'quantum_crypto', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 252, name: 'Post-Quantum Security Migration', domain: 'post_quantum_migration', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 253, name: 'Digital Asset Tokenization (where legally permitted)', domain: 'tokenization', bodies: ['security_review_board', 'compliance_committee'] },
  { step: 254, name: 'Autonomous AI Governance Enhancements', domain: 'autonomous_ai_governance', bodies: ['ai_governance_council'] },
  { step: 255, name: 'Sustainability / ESG Reporting (deep)', domain: 'esg_reporting', bodies: ['data_governance_council', 'compliance_committee'] },
  { step: 256, name: 'Carbon Footprint Analytics (deep)', domain: 'carbon_analytics', bodies: ['data_governance_council'] },
  { step: 257, name: 'Smart-City Integrations', domain: 'smart_city', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 258, name: 'Industrial IoT Integration', domain: 'industrial_iot', bodies: ['security_review_board', 'platform_engineering_council'] },
  { step: 259, name: 'Emerging Regulatory Framework Support', domain: 'emerging_regulatory', bodies: ['compliance_committee'] },
  { step: 260, name: 'Next-Gen Commerce Innovations', domain: 'next_gen_commerce', bodies: ['product_steering', 'cab'] },
];

// Session 23 pure helpers (mirror of futureReadyStandards.service.ts)
function governanceGateFor(domain: string) {
  const found = SLOTS.find(s => s.domain === domain);
  const bodies = found ? [...found.bodies] : [];
  return { bodies, quorum: bodies.length >= 2 ? 2 : bodies.length };
}
function approvalEligible(status: string, gatesMet: boolean, notes?: string | null) {
  if (status !== 'RESERVED') return { eligible: false, reason: `status is ${status}, not RESERVED` };
  if (!gatesMet) return { eligible: false, reason: 'required governance bodies have not approved' };
  if (notes && notes.toLowerCase().includes('legal')) return { eligible: false, reason: 'legal review still required' };
  return { eligible: true, reason: 'governance approved — may build modularly' };
}
function standardsStatusCount(standards: Array<{ status: string }>) {
  return { reserved: standards.filter(s => s.status === 'RESERVED').length, approved: standards.filter(s => s.status === 'APPROVED').length, inProgress: standards.filter(s => s.status === 'IN_PROGRESS').length, rejected: standards.filter(s => s.status === 'REJECTED').length, total: standards.length };
}

export default function FutureReadyStandards() {
  const [standards, setStandards] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [domain, setDomain] = useState('tokenization');
  const [gatesMet, setGatesMet] = useState(true);

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/reserved-standards/`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setStandards(d.data ?? [])).catch(() => {});
  }, []);

  const seed = async () => {
    const res = await fetch(`${API}/api/v1/reserved-standards/seed`, { method: 'POST', headers: { Authorization: `Bearer ${token()}` } });
    if (res.ok) { const d = await res.json(); setMsg(`Seeded ${d.data.seeded.length} reserved standards (${d.data.total} slots)`); setTimeout(() => window.location.reload(), 700); }
  };

  const gate = governanceGateFor(domain);
  const eligible = approvalEligible('RESERVED', gatesMet, domain === 'tokenization' ? 'legal review pending' : null);
  const counts = standardsStatusCount(standards);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Reserved Slots (Steps 251–260)</h3>
          <div className="text-xs mt-2">{counts.total ? `Registered: ${counts.reserved} RESERVED • ${counts.approved} APPROVED • ${counts.inProgress} IN_PROGRESS • ${counts.rejected} REJECTED` : 'Not registered yet'}</div>
          <button onClick={seed} className="mt-2 bg-black text-white px-3 rounded text-xs">Seed 10 Reserved Standards</button>
          <div className="text-xs text-gray-500 mt-2">Per spec §20.10: explicitly reserved slots — NOT built speculatively. Build only when a specific, governance-approved need arises, modular + backward-compatible.</div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Governance Gate Calculator</h3>
          <select className="border rounded p-2 mt-2 text-xs w-full" value={domain} onChange={e => setDomain(e.target.value)}>{SLOTS.map(s => <option key={s.domain} value={s.domain}>{s.step} — {s.domain}</option>)}</select>
          <label className="text-xs flex items-center gap-1 mt-2"><input type="checkbox" checked={gatesMet} onChange={e => setGatesMet(e.target.checked)} />governance bodies approved</label>
          <div className="text-xs mt-2">Required bodies: <b>{gate.bodies.map(b => b.replace(/_/g, ' ')).join(', ') || '—'}</b> (quorum {gate.quorum})</div>
          <div className={`text-xs mt-1 font-medium ${eligible.eligible ? 'text-green-600' : 'text-amber-600'}`}>{eligible.eligible ? '✓ ' : '✗ '}{eligible.reason}</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Backward-Compatibility Rule</h3>
          <div className="text-xs mt-2">Any future build must reuse existing stacks — wallet/ledger (Steps 8–9), search (171), calendar (173), streaming (20), messaging (126/188), certificates (167) — never a parallel stack. Additions stay modular/optional/backward-compatible per spec.</div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Future-Ready Standards Registry — {standards.length}/10</h3>
        <div className="mt-2 text-xs space-y-1 max-h-72 overflow-auto">
          {SLOTS.map(s => {
            const rec = standards.find((x: any) => x.step === s.step);
            return (
              <div key={s.step} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
                <span><b>Step {s.step}</b> — {s.name} <span className="text-gray-500">({s.domain})</span></span>
                <span className="text-gray-500">{rec ? rec.status : 'unregistered'}</span>
              </div>
            );
          })}
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
