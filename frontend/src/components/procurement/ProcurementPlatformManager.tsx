'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 165 pure helpers (mirror of backend/src/services/procurement.service.ts)
function evaluateBid(bid: { amount: number; deliveryTimeDays?: number; qualityScore?: number }, criteria: { maxAmount?: number; maxDeliveryDays?: number; minQuality?: number }) {
  let score = 100; const reasons: string[] = [];
  if (criteria.maxAmount && bid.amount > criteria.maxAmount) { score -= 30; reasons.push(`Amount ${bid.amount} exceeds max ${criteria.maxAmount}`); }
  if (criteria.maxDeliveryDays && (bid.deliveryTimeDays ?? 999) > criteria.maxDeliveryDays) { score -= 20; reasons.push(`Delivery ${bid.deliveryTimeDays}d exceeds max ${criteria.maxDeliveryDays}d`); }
  if (criteria.minQuality && (bid.qualityScore ?? 0) < criteria.minQuality) { score -= 25; reasons.push(`Quality ${bid.qualityScore} below min ${criteria.minQuality}`); }
  return { score: Math.max(0, score), passed: score >= 60, reasons };
}
function approvalWorkflow(level: number, totalLevels: number) {
  return { nextLevel: level + 1, isFinal: level >= totalLevels };
}

export default function ProcurementPlatformManager() {
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [tenders, setTenders] = useState<any[]>([]);
  const [contracts, setContracts] = useState<any[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [category, setCategory] = useState('IT Services');
  const [title, setTitle] = useState('');
  const [tenderType, setTenderType] = useState('open');
  const [deadline, setDeadline] = useState('');
  const [bidAmount, setBidAmount] = useState('500000');
  const [supplierId, setSupplierId] = useState('1');
  const [tenderId, setTenderId] = useState('1');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/procurement/suppliers`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setSuppliers(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/procurement/tenders`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setTenders(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/procurement/contracts`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setContracts(d.data ?? [])).catch(() => {});
  }, []);

  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/procurement/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Request failed'); return null; }
    return (await res.json()).data;
  };

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('suppliers', { companyName, contactEmail, category });
    if (d) { setSuppliers([d, ...suppliers]); setMsg(`Supplier ${companyName} registered (PENDING review)`); setTimeout(() => setMsg(''), 4000); }
  };

  const createTender = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('tenders', { title, type: tenderType, deadline: deadline || undefined });
    if (d) { setTenders([d, ...tenders]); setMsg(`Tender "${title}" created (DRAFT)`); setTimeout(() => setMsg(''), 4000); }
  };

  const submitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('bids', { tenderId: parseInt(tenderId), supplierId: parseInt(supplierId), amount: parseFloat(bidAmount), proposal: { scope: 'Full delivery', warrantyMonths: 12 } });
    if (d) setMsg(`Bid submitted for tender ${tenderId}`); setTimeout(() => setMsg(''), 4000);
  };

  const eb = evaluateBid({ amount: parseFloat(bidAmount) || 0, deliveryTimeDays: 14, qualityScore: 88 }, { maxAmount: 600000, maxDeliveryDays: 21, minQuality: 70 });
  const aw = approvalWorkflow(2, 3);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Supplier Registration — {suppliers.length}</h3>
          <form onSubmit={register} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" placeholder="Company name" value={companyName} onChange={e => setCompanyName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" placeholder="contact@company.com" value={contactEmail} onChange={e => setContactEmail(e.target.value)} required />
            <input className="border rounded p-2 flex-1" placeholder="Category" value={category} onChange={e => setCategory(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Register</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-36 overflow-auto">
            {suppliers.map((s: any) => (
              <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{s.company_name} ({s.category ?? '—'})</span><span className="text-gray-500">{s.status}</span></div>
            ))}
            {suppliers.length === 0 && <div className="text-gray-500">SupplierRegistration company_name/contact_email/category/documents JSON/status PENDING→APPROVED/REJECTED. RFI/RFQ/RFP via ProcurementRequest request_type/title/items/budget/status OPEN/QUOTED/AWARDED/CLOSED.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Tenders & Bids — {tenders.length}</h3>
          <form onSubmit={createTender} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" placeholder="Tender title" value={title} onChange={e => setTitle(e.target.value)} required />
            <select className="border rounded p-2" value={tenderType} onChange={e => setTenderType(e.target.value)}>{['open','selective','direct'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2" type="date" value={deadline} onChange={e => setDeadline(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Create Tender</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
            {tenders.map((t: any) => (
              <div key={t.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{t.title} — {t.type}</span><span className="text-gray-500">{t.status}{t.deadline ? ` • due ${new Date(t.deadline).toLocaleDateString()}` : ''}</span></div>
            ))}
            {tenders.length === 0 && <div className="text-gray-500">Tender title/description/type open|selective|direct/status DRAFT→PUBLISHED→EVALUATING→AWARDED→CLOSED/deadline/created_by; Bid tender_id/supplier_id/amount/proposal/status SUBMITTED→EVALUATING→ACCEPTED/REJECTED.</div>}
          </div>
          <form onSubmit={submitBid} className="flex gap-2 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 w-16" value={tenderId} onChange={e => setTenderId(e.target.value)} title="tender id" required />
            <input className="border rounded p-2 w-16" value={supplierId} onChange={e => setSupplierId(e.target.value)} title="supplier id" required />
            <input className="border rounded p-2 w-24" value={bidAmount} onChange={e => setBidAmount(e.target.value)} title="amount" required />
            <button className="bg-black text-white px-3 rounded">Submit Bid</button>
          </form>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Bid Evaluation (evaluateBid)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Bid ₦{parseFloat(bidAmount) || 0} (14d, quality 88) vs max ₦600k / 21d / q70 → score <b>{eb.score}</b> — <span className={eb.passed ? 'text-green-600' : 'text-red-600'}>{eb.passed ? 'PASSED' : 'FAILED'}</span></div>
            {eb.reasons.map((r, i) => <div key={i} className="text-gray-500">• {r}</div>)}
            <div className="text-gray-500 pt-1">BidEvaluation bid_id/evaluator_id/score 0–100/criteria/comments — persisted via POST /procurement/bid-evaluations.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Purchase Approvals (approvalWorkflow)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Level 2 of 3 → next level <b>{aw.nextLevel}</b>, final? <b>{String(aw.isFinal)}</b></div>
            <div className="text-gray-500">PurchaseApproval purchase_order_id|request_id/approver_id/level/status PENDING/APPROVED/REJECTED/comments — multi-level chains reusing Workflow Engine Step 139 human approvals.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Supplier Performance</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>POST /procurement/supplier-performance {supplierId}/2026-08 quality/delivery/cost/responsiveness → overall = 30/30/20/20 weighted.</div>
            <div className="text-gray-500">SupplierPerformance supplier_id/period/quality/delivery/cost/responsiveness/overall; ProcurementDashboard period/total_spend/savings/supplier_count/po_count/avg_lead_time.</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Contracts — {contracts.length} (ContractManagement)</h4>
        <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
          {contracts.map((c: any) => (
            <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{c.contract_number} — {c.title} ({c.type})</span><span className="text-gray-500">{c.status}{c.value ? ` • ₦${Number(c.value).toLocaleString()}` : ''}</span></div>
          ))}
          {contracts.length === 0 && <div className="text-gray-500">ContractManagement supplier_id/contract_number unique/title/type service|goods|frame/start_date/end_date/value/status DRAFT/ACTIVE/EXPIRED/TERMINATED/file_url — contractStatus pure helper derives lifecycle from dates. contractStatus is the pure lifecycle checker reused by the UI.</div>}
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
