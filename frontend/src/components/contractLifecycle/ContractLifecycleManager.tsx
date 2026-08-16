'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 184 pure helpers (mirror of backend/src/services/contractLifecycle.service.ts)
function clauseCoverage(clauses: Array<{ category: string }>, required: string[]) {
  const present = new Set(clauses.map(c => c.category));
  const covered = required.filter(r => present.has(r));
  const missing = required.filter(r => !present.has(r));
  return { covered, missing, pct: required.length ? Math.round((covered.length / required.length) * 100) : 100 };
}
function contractRiskScore(obligations: Array<{ status: string; due_date?: string | null }>, endDate: string | null) {
  let score = 20;
  const reasons: string[] = [];
  if (endDate && new Date(endDate) < new Date()) { score += 40; reasons.push('contract expired'); }
  const overdue = obligations.filter(o => o.status === 'OVERDUE' || (o.status === 'OPEN' && o.due_date && new Date(o.due_date) < new Date())).length;
  if (overdue > 0) { score += Math.min(30, overdue * 10); reasons.push(`${overdue} overdue obligations`); }
  return { score: Math.min(100, score), level: score >= 70 ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW', reasons };
}

export default function ContractLifecycleManager() {
  const [contracts, setContracts] = useState<any[]>([]);
  const [clauses, setClauses] = useState<any[]>([]);
  const [obligations, setObligations] = useState<any[]>([]);
  const [title, setTitle] = useState('Vendor Supply Agreement');
  const [counterparty, setCounterparty] = useState('ACME Supplies Ltd');
  const [contractType, setContractType] = useState('VENDOR_AGREEMENT');
  const [value, setValue] = useState('25000000');
  const [endDate, setEndDate] = useState(new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10));
  const [clauseTitle, setClauseTitle] = useState('Payment Terms');
  const [clauseContent, setClauseContent] = useState('Net-30 payment upon delivery confirmation and invoice.');
  const [contractId, setContractId] = useState('1');
  const [obligDesc, setObligDesc] = useState('Deliver 500 units by end of month');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/contracts-clm/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/commerce-os/contracts`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setContracts(d.data ?? [])).catch(() => {});
  }, []);

  const createContract = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/commerce-os/contracts`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ title, contractType, counterparty, value: parseFloat(value), endDate }),
    });
    if (res.ok) { const d = await res.json(); setContracts([d.data, ...contracts]); setMsg(`Contract "${title}" created (${d.data.status})`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const addClause = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('clauses', { contractId: parseInt(contractId), clauseNumber: clauses.length + 1, title: clauseTitle, content: clauseContent, category: 'payment' });
    if (d) { setClauses([d, ...clauses]); setMsg('Clause added to contract'); setTimeout(() => setMsg(''), 4000); }
  };

  const addObligation = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('obligations', { contractId: parseInt(contractId), obligationType: 'delivery', description: obligDesc, dueDate: new Date(Date.now() + 20 * 86400000).toISOString() });
    if (d) { setObligations([d, ...obligations]); setMsg('Obligation tracked'); setTimeout(() => setMsg(''), 4000); }
  };

  const coverage = clauseCoverage([{ category: 'payment' }, { category: 'delivery' }], ['payment', 'delivery', 'termination', 'liability']);
  const risk = contractRiskScore([{ status: 'OPEN', due_date: new Date(Date.now() - 3 * 86400000).toISOString() }], endDate);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Contracts (CLM) — {contracts.length}</h3>
          <form onSubmit={createContract} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={title} onChange={e => setTitle(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={counterparty} onChange={e => setCounterparty(e.target.value)} required />
            <select className="border rounded p-2" value={contractType} onChange={e => setContractType(e.target.value)}>{['VENDOR_AGREEMENT','EMPLOYMENT','PARTNERSHIP','NDA','SERVICE'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-24" value={value} onChange={e => setValue(e.target.value)} title="value" />
            <input className="border rounded p-2" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {contracts.map((c: any) => (
              <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{c.title} — {c.counterparty}</span><span className="text-gray-500">{c.status}{c.value ? ` • ₦${Number(c.value).toLocaleString()}` : ''}</span></div>
            ))}
            {contracts.length === 0 && <div className="text-gray-500">Contract via /commerce-os/contracts (title/contract_type/counterparty/value/start/end). ContractClause clause_number/title/content/category payment|delivery|liability|termination|ip|sla|general. ContractVersion unique per contract; ContractApproval multi-level; ContractRenewal AUTO|MANUAL notice_days.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Clauses + Obligations (contract {contractId})</h3>
          <form onSubmit={addClause} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={contractId} onChange={e => setContractId(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={clauseTitle} onChange={e => setClauseTitle(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={clauseContent} onChange={e => setClauseContent(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Add Clause</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
            {clauses.map((c: any) => <div key={c.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">§{c.clause_number} {c.title} ({c.category})</div>)}
            {clauses.length === 0 && <div className="text-gray-500">Coverage vs [payment, delivery, termination, liability]: <b>{coverage.pct}%</b> — missing: {coverage.missing.join(', ') || 'none'} (clauseCoverage)</div>}
          </div>
          <form onSubmit={addObligation} className="flex gap-2 mt-2 flex-wrap">
            <input className="border rounded p-2 flex-1" value={obligDesc} onChange={e => setObligDesc(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Track Obligation</button>
          </form>
          <div className="mt-1 text-xs space-y-1 max-h-24 overflow-auto">
            {obligations.map((o: any) => <div key={o.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{o.obligation_type}: {o.description}</span><span className="text-gray-500">{o.status}</span></div>)}
            {obligations.length === 0 && <div className="text-gray-500">ContractObligation type payment|delivery|reporting|renewal|maintenance/status OPEN|IN_PROGRESS|COMPLETED|OVERDUE|WAIVED — obligationStatus auto-flags overdue.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Contract Risk (contractRiskScore)</h4>
          <div className="text-xs mt-2">1 overdue obligation + expiring {endDate} → score <b>{risk.score}/100 — {risk.level}</b></div>
          <div className="text-gray-500 text-xs mt-1">{risk.reasons.join('; ') || 'no risk factors'}</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Renewal Management</h4>
          <div className="text-xs mt-2">renewalNoticeWindow(end, 30d): 45 days left → <b>NONE</b>; ≤30d → NOTICE; ≤60d → RENEW; past → EXPIRED. ContractRenewal AUTO|MANUAL with notice_days + status UPCOMING→NOTICE_SENT→RENEWED|EXPIRED.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Approvals + Versions</h4>
          <div className="text-xs mt-2">ContractApproval contract_id/approver_id/level/status PENDING|APPROVED|REJECTED — multi-level chains reuse Workflow Step 139 human approvals. Version control: ContractVersion content_url/change_summary; e-signatures reuse Step 174 forms. isContractExpired pure helper stays in commerceOS.service.ts.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
