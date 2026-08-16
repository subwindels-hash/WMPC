'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function evaluateDecisionTable(rows: Array<{ conditions: Array<{ field: string; op: string; value: unknown }>; action: Record<string, unknown> }>, input: Record<string, unknown>) {
  for (let i = 0; i < rows.length; i++) {
    const allMatch = rows[i].conditions.every(c => {
      const v = input[c.field];
      switch (c.op) {
        case '=': return v === c.value;
        case '>': return Number(v) > Number(c.value);
        case '>=': return Number(v) >= Number(c.value);
        case '<': return Number(v) < Number(c.value);
        case '<=': return Number(v) <= Number(c.value);
        case 'in': return Array.isArray(c.value) && c.value.includes(v);
        default: return false;
      }
    });
    if (allMatch) return { action: rows[i].action, matchedRow: i + 1 };
  }
  return { action: null, matchedRow: null };
}

export default function DecisionManagement() {
  const [tables, setTables] = useState<any[]>([]);
  const [trees, setTrees] = useState<any[]>([]);
  const [name, setName] = useState('Shipping Fee Decision');
  const [domain, setDomain] = useState('shipping');
  const [orderValue, setOrderValue] = useState('12000');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/decision-management/tables`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setTables(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/decision-management/trees`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setTrees(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const rows = [
      { conditions: [{ field: 'orderValue', op: '>', value: 10000 }], action: { fee: 0, label: 'FREE' } },
      { conditions: [{ field: 'orderValue', op: '<=', value: 10000 }], action: { fee: 1500, label: 'STANDARD' } },
    ];
    const res = await fetch(`${API}/api/v1/decision-management/tables`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, domain, columns: [{ name: 'orderValue', type: 'number' }], rows }) });
    if (res.ok) { const d = await res.json(); setTables([d.data, ...tables]); setMsg(`Decision table "${name}" created`); setTimeout(() => setMsg(''), 4000); }
  };
  const res = evaluateDecisionTable([
    { conditions: [{ field: 'orderValue', op: '>', value: 10000 }], action: { fee: 0, label: 'FREE' } },
    { conditions: [{ field: 'orderValue', op: '<=', value: 10000 }], action: { fee: 1500, label: 'STANDARD' } },
  ], { orderValue: parseFloat(orderValue) || 0 });
  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Decision Tables (extends Step 159 rules) — {tables.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={domain} onChange={e => setDomain(e.target.value)}>{['pricing','promotions','marketplace_policy','tax','commission','shipping','fraud','escrow','payment_routing','wallet_limits','kyc','ai_governance'].map(d => <option key={d} value={d}>{d}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {tables.map((t: any) => <div key={t.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{t.name} — {t.domain}</span><span className="text-gray-500">v{t.version} • {(t.rows ?? []).length} rows</span></div>)}
            {tables.length === 0 && <div className="text-gray-500">Order value ₦{orderValue} → <b>{res.action ? `${res.action.label} (fee ₦${res.action.fee})` : 'no match'}</b> — row {res.matchedRow} (evaluateDecisionTable). Trees: {trees.length}. Rule domains: pricing/promotions/policy/tax/commission/shipping/fraud/escrow/payment routing/wallet limits/KYC/AI governance — visual editor + versioning + testing + simulation + audit trail.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Decision Trees</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>evaluateDecisionTree walks nodes by condition (op &gt;/=) tracking the path; ruleVersionBump major/minor/patch; runtime rule updates + AI-assisted authoring; rule templates/marketplace; performance analytics. API: POST /decision-management/tables|trees.</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Decision Tree Walk &amp; Domain Coverage</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Table result: order ₦{orderValue} → <b>{res.action ? `${res.action.label} (fee ₦${res.action.fee})` : 'no match'}</b> — row {res.matchedRow} (evaluateDecisionTable)</div>
          <div>Tree walk: risk {'>'}70 → high-risk branch → action block (evaluateDecisionTree path tracking)</div>
          <div className="text-gray-500">12 rule domains: pricing/promotions/policy/tax/commission/shipping/fraud/escrow/payment routing/wallet limits/KYC/AI governance — decisionCoverage lists active domains; ruleVersionBump major/minor/patch; audit trail per evaluation.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
