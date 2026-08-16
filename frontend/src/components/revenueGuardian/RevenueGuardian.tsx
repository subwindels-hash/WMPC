'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Session 29 pure helpers (mirror of revenueGuardian.service.ts)
function agingBucket(days: number) {
  if (days <= 0) return 'CURRENT';
  if (days <= 30) return '1_30';
  if (days <= 60) return '31_60';
  if (days <= 90) return '61_90';
  if (days <= 120) return '91_120';
  return '120_PLUS';
}
function riskScoreFor(signals: Array<{ factor: string; weight: number; score: number; detail: string }>) {
  const score = Math.max(0, Math.min(100, Math.round(signals.reduce((a, s) => a + s.weight * s.score, 0))));
  const level = score >= 75 ? 'CRITICAL' : score >= 55 ? 'HIGH' : score >= 30 ? 'MEDIUM' : 'LOW';
  return { score, level, primaryFactors: signals.filter(s => s.score >= 0.6).slice(0, 5).map(s => ({ factor: s.factor, detail: s.detail })) };
}
function expectedRecovery(outstanding: number, riskScore: number) {
  const prob = Math.max(0.05, Math.min(0.95, 0.9 - riskScore / 100 * 0.8));
  return { min: Math.round(outstanding * (prob - 0.1) * 100) / 100, max: Math.round(outstanding * prob * 100) / 100, probability: Math.round(prob * 100), note: 'estimate — not a guarantee' };
}
function recoveryRate(recovered: number, total: number) { return total ? Math.round((recovered / total) * 1000) / 10 : 0; }
function permissionGuard(actorType: string, action: string) {
  const MUST_NOT = ['change_ledger', 'modify_payment', 'release_escrow', 'issue_refund', 'change_financial_record', 'override_credit_limit', 'change_permissions', 'settle_unauthorized'];
  const MAY = ['read_invoices', 'read_orders', 'read_payment_status', 'contact_customer', 'record_activity', 'record_promise', 'recommend_arrangement', 'trigger_workflow', 'escalate_case'];
  if (actorType !== 'AI') return { allowed: true, reason: 'human action', needsHumanApproval: false };
  if (MUST_NOT.includes(action)) return { allowed: false, reason: `AI must not ${action.replace(/_/g, ' ')} — human approval via WMPC financial controls`, needsHumanApproval: true };
  if (!MAY.includes(action)) return { allowed: false, reason: `AI not permitted: ${action}`, needsHumanApproval: false };
  return { allowed: true, reason: `AI permitted: ${action}`, needsHumanApproval: false };
}
function recommendAction(outstanding: number, riskLevel: string, overdueDays: number, promisesBroken: number) {
  let action = 'Send standard reminder via email';
  if (riskLevel === 'CRITICAL' || promisesBroken >= 2) action = 'Escalate to human account manager + finance team immediately';
  else if (riskLevel === 'HIGH') action = 'Contact customer today via WhatsApp and offer an approved installment arrangement';
  else if (overdueDays > 30) action = 'Send follow-up notice + request payment confirmation';
  const est = expectedRecovery(outstanding, riskLevel === 'CRITICAL' ? 90 : riskLevel === 'HIGH' ? 70 : riskLevel === 'MEDIUM' ? 45 : 15);
  return { recommendedAction: action, ...est };
}

export default function RevenueGuardian() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [cases, setCases] = useState<any[]>([]);
  const [promises, setPromises] = useState<any[]>([]);
  const [leakage, setLeakage] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [workforce, setWorkforce] = useState<any[]>([]);
  const [customerId, setCustomerId] = useState('101');
  const [amount, setAmount] = useState('850000');
  const [daysOverdue, setDaysOverdue] = useState('45');
  const [riskSignals, setRiskSignals] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/revenue-guardian/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/revenue-guardian/dashboard`, { headers: h }).then(r => r.json()).then(d => setDashboard(d.data ?? null)).catch(() => {});
    fetch(`${API}/api/v1/revenue-guardian/cases`, { headers: h }).then(r => r.json()).then(d => setCases(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/revenue-guardian/promises`, { headers: h }).then(r => r.json()).then(d => setPromises(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/revenue-guardian/leakage`, { headers: h }).then(r => r.json()).then(d => setLeakage(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/revenue-guardian/recommendations`, { headers: h }).then(r => r.json()).then(d => setRecommendations(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/revenue-guardian/workforce`, { headers: h }).then(r => r.json()).then(d => setWorkforce(d.data ?? [])).catch(() => {});
  }, []);

  const seedWorkforce = async () => {
    const d = await post('workforce', {});
    if (d) setMsg(`AI Revenue Workforce: ${d.total} employees registered`); setTimeout(() => window.location.reload(), 700);
  };
  const openCase = async () => {
    const d = await post('cases', { customerId: parseInt(customerId), outstandingAmount: parseFloat(amount), daysOverdue: parseInt(daysOverdue) });
    if (d) { setCases([d, ...cases]); setMsg(`Case ${d.case_number} opened — ${d.risk_level} risk, ${d.aging_bucket}`); }
  };
  const makePromise = async (caseId: number) => {
    const d = await post('promises', { customerId: parseInt(customerId), caseId, promisedAmount: parseFloat(amount), promisedDate: new Date(Date.now() + 7 * 86400000).toISOString(), createdByType: 'AI', aiEmployeeId: 1, aiConfidence: 78, customerNotes: 'Customer agreed to pay on Friday' });
    if (d) { setPromises([d, ...promises]); setMsg('Payment promise created (AI, confidence 78%) — will auto-monitor'); }
  };
  const runRisk = async () => {
    const signals = [
      { factor: 'overdue_invoices', weight: 0.35, score: Math.min(1, parseInt(daysOverdue) / 120), detail: `${daysOverdue} days overdue` },
      { factor: 'avg_payment_delay', weight: 0.2, score: 0.8, detail: 'Average payment delay increased' },
      { factor: 'broken_promises', weight: 0.25, score: 0.9, detail: 'Two broken payment promises' },
      { factor: 'outstanding_growth', weight: 0.2, score: 0.7, detail: 'Outstanding balance increased 42%' },
    ];
    setRiskSignals(signals);
    const r = riskScoreFor(signals);
    await post(`profiles/${parseInt(customerId)}/risk`, { signals });
    setMsg(`Risk updated: ${r.score}/100 — ${r.level}`);
  };
  const monitor = async () => {
    const d = await post('promises/monitor', {});
    if (d) setMsg(`Promise monitor: ${d.monitored} checked, ${d.broken.length} broken → follow-up workflows triggered`);
  };
  const addLeakage = async () => {
    const d = await post('leakage', { alertType: 'UNRECONCILED_INVOICE', customerId: parseInt(customerId), entityRef: `INV-${Date.now()}`, amount: 250000, description: 'Invoice marked paid but no ledger entry found' });
    if (d) { setLeakage([d, ...leakage]); setMsg(`Leakage alert #${d.id} — ${d.severity} (investigation created, no financial change)`); }
  };

  const risk = riskScoreFor(riskSignals.length ? riskSignals : [{ factor: 'overdue_invoices', weight: 0.35, score: Math.min(1, parseInt(daysOverdue || '0') / 120), detail: `${daysOverdue || 0} days overdue` }, { factor: 'outstanding_growth', weight: 0.25, score: Math.min(1, (parseFloat(amount) || 0) / 1000000), detail: `outstanding ₦${amount}` }]);
  const rec = recommendAction(parseFloat(amount) || 0, risk.level, parseInt(daysOverdue) || 0, 2);
  const guard = permissionGuard('AI', 'release_escrow');
  const guardOk = permissionGuard('AI', 'contact_customer');
  const age = agingBucket(parseInt(daysOverdue) || 0);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-4 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Executive Dashboard</h3>
          <div className="text-xs mt-2 space-y-1">
            <div className="flex justify-between"><span>Outstanding</span><b>₦{(dashboard?.outstanding ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>Overdue</span><b className="text-amber-600">₦{(dashboard?.overdue ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>At risk</span><b className="text-red-600">₦{(dashboard?.atRisk ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>Recovered</span><b className="text-green-600">₦{(dashboard?.recovered ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>Recovery rate</span><b>{dashboard?.recoveryRate ?? recoveryRate(0, 0)}%</b></div>
            <div className="text-gray-500">Overdue customers: {dashboard?.overdueCustomers ?? 0} • At-risk: {dashboard?.atRiskCustomers ?? 0} • Open cases: {dashboard?.openCases ?? 0}</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">AI Revenue Workforce — {workforce.length}/8</h3>
          <button onClick={seedWorkforce} className="mt-2 bg-black text-white px-3 rounded text-xs">Register 8 AI Employees</button>
          <div className="mt-2 text-xs space-y-0.5 max-h-28 overflow-auto">
            {workforce.map((w: any) => <div key={w.id} className="p-1 bg-white/70 dark:bg-gray-800 rounded">🤖 {w.name} <span className="text-gray-500">({(w.config as any)?.role})</span></div>)}
            {workforce.length === 0 && <div className="text-gray-500">Invoice Reminder • Collections • Negotiation • Customer Communication • Credit Risk • Revenue Forecast • Debt Recovery • Executive Reporting — specialized AiAgent configs (Step 181), not a new platform.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Risk Engine (explainable)</h3>
          <div className="flex gap-1 mt-2 flex-wrap text-xs">
            <input className="border rounded p-1 w-16" value={customerId} onChange={e => setCustomerId(e.target.value)} />
            <input className="border rounded p-1 w-20" value={amount} onChange={e => setAmount(e.target.value)} />
            <input className="border rounded p-1 w-16" value={daysOverdue} onChange={e => setDaysOverdue(e.target.value)} />
          </div>
          <button onClick={runRisk} className="mt-1 bg-black text-white px-2 rounded text-xs">Score Risk</button>
          <div className="text-xs mt-2"><b>{risk.score}/100 — {risk.level}</b> • aging {age}</div>
          {risk.primaryFactors.map(f => <div key={f.factor} className="text-[10px] text-gray-600 dark:text-gray-400">• {f.factor}: {f.detail}</div>)}
        </div>
        <div className="border rounded p-4 bg-red-50 dark:bg-red-900/10">
          <h3 className="font-semibold">AI Permissions (never bypassed)</h3>
          <div className="text-xs mt-2 space-y-1">
            <div className={guardOk.allowed ? 'text-green-600' : 'text-red-600'}>{guardOk.allowed ? '✓' : '✗'} contact_customer — {guardOk.reason}</div>
            <div className="text-red-600">✗ release_escrow — {guard.reason}</div>
            <div className="text-red-600">✗ issue_refund, change_ledger, override_credit_limit — human approval via WMPC financial controls</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Recovery Cases — {cases.length}</h3>
          <div className="flex gap-2 mt-2 flex-wrap">
            <button onClick={openCase} className="bg-black text-white px-3 rounded text-xs">Open Case (₦{amount}, {daysOverdue}d overdue)</button>
            <button onClick={monitor} className="bg-indigo-600 text-white px-3 rounded text-xs">Monitor Promises</button>
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-48 overflow-auto">
            {cases.map((c: any) => (
              <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
                <span>{c.case_number} — cust {c.customer_id} • ₦{Number(c.outstanding_amount).toLocaleString()} • {c.aging_bucket} • <span className={c.risk_level === 'HIGH' || c.risk_level === 'CRITICAL' ? 'text-red-600' : 'text-amber-600'}>{c.risk_level}</span></span>
                <span className="flex gap-1">{c.status === 'AI_RECOVERY' && <button onClick={() => makePromise(c.id)} className="bg-green-700 text-white px-2 rounded text-xs">Promise</button>}<span className="text-gray-500">{c.status}</span></span>
              </div>
            ))}
            {cases.length === 0 && <div className="text-gray-500">Case statuses: OPEN/AI_RECOVERY/HUMAN_REVIEW/PAYMENT_PLAN/ESCALATED/RECOVERED/PARTIALLY_RECOVERED/WRITTEN_OFF/DISPUTED/CLOSED — linked to customer, invoices, orders, payments; full escalation history + audit.</div>}
          </div>
          <h4 className="font-semibold text-sm mt-3">Payment Promises — {promises.length}</h4>
          <div className="mt-1 text-xs space-y-1 max-h-28 overflow-auto">
            {promises.map((p: any) => <div key={p.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>₦{Number(p.promised_amount).toLocaleString()} due {new Date(p.promised_date).toLocaleDateString()} (AI {Number(p.ai_confidence)}%)</span><span className={p.status === 'BROKEN' ? 'text-red-600' : p.status === 'FULFILLED' ? 'text-green-600' : 'text-amber-600'}>{p.status}</span></div>)}
            {promises.length === 0 && <div className="text-gray-500">Promises auto-monitored: PENDING → FULFILLED (payment ≥ amount) or BROKEN (past due) → follow-up workflow + risk update.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">AI Recommendation (labeled estimate)</h3>
          <div className="text-xs mt-2 space-y-1 p-2 bg-gray-50 dark:bg-gray-800 rounded">
            <div>Customer #{customerId} • Outstanding ₦{Number(amount).toLocaleString()} • Risk <b>{risk.level}</b></div>
            <div className="text-indigo-700 dark:text-indigo-300 font-medium">→ {rec.recommendedAction}</div>
            <div>Expected recovery: <b>₦{rec.min.toLocaleString()}–₦{rec.max.toLocaleString()}</b> ({rec.probability}%) — <span className="text-gray-500">estimate, not a guarantee</span></div>
          </div>
          <h4 className="font-semibold text-sm mt-3">Revenue Leakage Detection — {leakage.length}</h4>
          <button onClick={addLeakage} className="mt-1 bg-black text-white px-2 rounded text-xs">+ Unreconciled Invoice Alert</button>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {leakage.map((l: any) => <div key={l.id} className="p-1.5 bg-red-50 dark:bg-red-900/10 rounded flex justify-between"><span>#{l.id} {l.alert_type} — ₦{Number(l.amount).toLocaleString()}</span><span className="text-gray-500">{l.severity} • {l.status}</span></div>)}
            {leakage.length === 0 && <div className="text-gray-500">Anomalies: unpaid orders, failed payments, unreconciled invoices, subscription failures, unexpected refunds, duplicate credits, missing settlements, unusual discounts/cancellations — creates an investigation alert, never silently changes financial records.</div>}
          </div>
          <h4 className="font-semibold text-sm mt-3">Recommendations — {recommendations.length}</h4>
          <div className="mt-1 text-xs space-y-1 max-h-24 overflow-auto">
            {recommendations.map((r: any) => <div key={r.id} className="p-1.5 bg-amber-50 dark:bg-amber-900/10 rounded flex justify-between"><span>{r.title}</span><span className="text-gray-500">{r.priority}</span></div>)}
            {recommendations.length === 0 && <div className="text-gray-500">Executive Q&A: "how much revenue is at risk?", "which customers owe the most?", "how much did AI recover?" — answered from authorized records with citations.</div>}
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
