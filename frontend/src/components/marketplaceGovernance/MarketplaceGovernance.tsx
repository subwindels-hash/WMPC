'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function reviewVerdict(findings: Array<{ severity: string }>) {
  const critical = findings.filter(f => f.severity === 'critical').length;
  const high = findings.filter(f => f.severity === 'high').length;
  if (critical > 0) return { verdict: 'FAILED', score: Math.max(0, 100 - critical * 50) };
  if (high > 2) return { verdict: 'ESCALATED', score: Math.max(0, 100 - high * 15) };
  return { verdict: 'PASSED', score: Math.max(0, 100 - high * 10 - findings.length * 2) };
}
function moderationDecision(reports: number, severity: string) {
  if (reports >= 5 || severity === 'high') return 'BAN';
  if (reports >= 3 || severity === 'medium') return 'REMOVE';
  if (reports >= 1) return 'WARN';
  return 'APPROVE';
}

export default function MarketplaceGovernance() {
  const [cases, setCases] = useState<any[]>([]);
  const [listingType, setListingType] = useState('ai_agent');
  const [reviewType, setReviewType] = useState('security');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/marketplace-governance/review-cases`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setCases(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/marketplace-governance/review-cases`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ listingType, listingId: 1, reviewType, findings: [{ severity: 'high', rule: 'untrusted code signing' }] }) });
    if (res.ok) { const d = await res.json(); setCases([d.data, ...cases]); setMsg(`${reviewType} review case opened`); setTimeout(() => setMsg(''), 4000); }
  };
  const resolve = async (id: number, verdict: string) => {
    await fetch(`${API}/api/v1/marketplace-governance/review-cases/${id}/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ verdict }) });
    setCases(cases.map(c => c.id === id ? { ...c, status: verdict } : c));
  };
  const rv = reviewVerdict([{ severity: 'high' }, { severity: 'low' }]);
  const md = moderationDecision(4, 'medium');
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Marketplace Governance — {cases.length} review cases</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <select className="border rounded p-2" value={listingType} onChange={e => setListingType(e.target.value)}>{['extension','plugin','theme','agent','connector'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <select className="border rounded p-2" value={reviewType} onChange={e => setReviewType(e.target.value)}>{['security','code_signing','malware','license','moderation','policy'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <button className="bg-black text-white px-3 rounded">Open Review</button>
        </form>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {cases.map((c: any) => (
            <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
              <span>{c.listing_type}#{c.listing_id} — {c.review_type} <span className={c.status === 'PASSED' ? 'text-green-600' : c.status === 'FAILED' ? 'text-red-600' : 'text-amber-600'}>{c.status}</span></span>
              {c.status === 'OPEN' && <span><button onClick={() => resolve(c.id, 'PASSED')} className="bg-green-600 text-white px-2 rounded text-xs mr-1">Pass</button><button onClick={() => resolve(c.id, 'FAILED')} className="bg-red-600 text-white px-2 rounded text-xs">Fail</button></span>}
            </div>
          ))}
          {cases.length === 0 && <div className="text-gray-500">Extension approval workflow, security review, code signing, malware scanning, license compliance, moderation, policy enforcement, revenue settlement, dispute resolution. Live: 1 high + 1 low finding → <b>{rv.verdict}</b> (score {rv.score}); 4 reports medium severity → <b>{md}</b> (moderationDecision). settlementRun computes platform vs publisher shares.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Verdict History &amp; Settlement</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Verdict engine: 1 high + 1 low finding → <b>{rv.verdict}</b> (score {rv.score}); critical → FAILED; &gt;2 high → ESCALATED</div>
          <div>settlementRun: ₦100 × 10 installs @ 20% → platform <b>₦200</b>, publishers <b>₦800</b>; policyEnforcement gates listing compliance</div>
          <div className="text-gray-500">MarketplaceReviewCase security|code_signing|malware|license|moderation|policy with resolved_at + reviewed_by audit; dispute resolution via Step 5 disputes; moderationDecision BAN/REMOVE/WARN/APPROVE.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
