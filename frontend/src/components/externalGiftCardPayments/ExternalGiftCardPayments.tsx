'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Session 26 pure helpers (mirror of externalGiftCardPayment.service.ts)
function paymentSessionState(current: string, next: string) {
  const T: Record<string, string[]> = { CREATED: ['PENDING', 'FAILED', 'CANCELLED'], PENDING: ['AUTHORIZED', 'FAILED', 'CANCELLED'], AUTHORIZED: ['CAPTURED', 'CANCELLED', 'FAILED', 'DISPUTED'], CAPTURED: ['SETTLED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED'], DISPUTED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'SETTLED'], REFUNDED: [], PARTIALLY_REFUNDED: ['REFUNDED', 'SETTLED'], FAILED: [], CANCELLED: [], SETTLED: ['REFUNDED', 'PARTIALLY_REFUNDED'] };
  const allowed = (T[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}
function settlementState(current: string, next: string) {
  const T: Record<string, string[]> = { PENDING: ['PROCESSING', 'SCHEDULED', 'FAILED', 'ON_HOLD'], PROCESSING: ['SCHEDULED', 'SETTLED', 'FAILED', 'ON_HOLD'], SCHEDULED: ['PROCESSING', 'SETTLED', 'FAILED', 'ON_HOLD'], ON_HOLD: ['PENDING', 'PROCESSING', 'SCHEDULED', 'REVERSED'], SETTLED: ['REVERSED'], FAILED: ['PENDING'], REVERSED: [] };
  const allowed = (T[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}
function netSettlement(gross: number, wmpcFeePct: number, platformFeePct: number, refundAdj = 0, chargebackAdj = 0) {
  const wmpcFee = Math.round(gross * (wmpcFeePct / 100) * 100) / 100;
  const platformFee = Math.round(gross * (platformFeePct / 100) * 100) / 100;
  return { wmpcFee, platformFee, net: Math.round((gross - wmpcFee - platformFee - refundAdj - chargebackAdj) * 100) / 100 };
}
function refundEligibility(status: string, amount: number, captured: number) {
  if (!['CAPTURED', 'SETTLED', 'PARTIALLY_REFUNDED'].includes(status)) return { eligible: false, reason: `status ${status} not refundable`, type: null };
  if (amount <= 0 || amount > captured) return { eligible: false, reason: `refund ${amount} exceeds captured ${captured}`, type: null };
  return { eligible: true, reason: `refund ${amount} of ${captured}`, type: amount >= captured ? 'FULL' : 'PARTIAL' };
}
function holdReasons(risk: number, pendingRefund: boolean, chargeback: boolean, compliance: boolean) {
  const reasons: string[] = [];
  if (risk >= 70) reasons.push('FRAUD');
  if (pendingRefund) reasons.push('REFUND_PENDING');
  if (chargeback) reasons.push('CHARGEBACK');
  if (!compliance) reasons.push('COMPLIANCE');
  return reasons;
}

export default function ExternalGiftCardPayments() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [chargebacks, setChargebacks] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [merchantId, setMerchantId] = useState('9001');
  const [amount, setAmount] = useState('10000');
  const [giftCardId, setGiftCardId] = useState('1');
  const [riskScore, setRiskScore] = useState('25');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/external-gift-card-payments/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/external-gift-card-payments/payments`, { headers: h }).then(r => r.json()).then(d => setSessions(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/external-gift-card-payments/settlements`, { headers: h }).then(r => r.json()).then(d => setSettlements(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/external-gift-card-payments/chargebacks`, { headers: h }).then(r => r.json()).then(d => setChargebacks(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/external-gift-card-payments/attempts`, { headers: h }).then(r => r.json()).then(d => setAttempts(d.data ?? [])).catch(() => {});
  }, []);

  const createPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('payments', { merchantId: parseInt(merchantId), merchantReference: `ORDER-${Date.now()}`, idempotencyKey: `idem-${Date.now()}`, amount: parseFloat(amount), environment: 'SANDBOX' });
    if (d) { setSessions([d, ...sessions]); setMsg(`Payment session ${d.id} created (${d.status}) — hosted page token issued`); setTimeout(() => setMsg(''), 5000); }
  };
  const verify = async (id: number) => {
    const d = await post(`payments/${id}/verify`, { giftCardId: parseInt(giftCardId) });
    if (d) { setSessions(sessions.map(s => s.id === id ? d : s)); setMsg(`Gift card verified — ${d.status}`); }
  };
  const authorize = async (id: number) => {
    const d = await post(`payments/${id}/authorize`, { riskScore: parseInt(riskScore) });
    if (d) { setSessions(sessions.map(s => s.id === id ? { ...s, status: 'AUTHORIZED', risk_score: parseInt(riskScore) } : s)); setMsg(`Authorized — ${d.auth_code}`); }
  };
  const capture = async (id: number) => {
    const d = await post(`payments/${id}/capture`, { wmpcFeePct: 2, platformFeePct: 1 });
    if (d) { setSessions(sessions.map(s => s.id === id ? d : s)); setMsg(`Captured — ledger recorded, balance debited`); }
  };
  const settle = async (id: number) => {
    const d = await post('settlements', { sessionId: id, wmpcFeePct: 2, platformFeePct: 1, scheduleType: 'DAILY' });
    if (d) { setSettlements([d, ...settlements]); setMsg(`Settlement ${d.reference} created — ${d.status}, net ₦${Number(d.net_amount)}`); }
  };
  const refund = async (id: number) => {
    const d = await post(`payments/${id}/refunds`, { amount: parseFloat(amount), restoreBalance: true });
    if (d) { setSessions(sessions.map(s => s.id === id ? d : s)); setMsg('Refund processed — balance restored, ledger reversal'); }
  };
  const openCb = async (id: number) => {
    const d = await post('chargebacks', { sessionId: id, reason: 'Customer dispute — goods not received', amount: parseFloat(amount), merchantId: parseInt(merchantId) });
    if (d) { setChargebacks([d, ...chargebacks]); setMsg(`Chargeback opened — session DISPUTED, settlement on hold`); }
  };
  const holdSettle = async (id: number) => {
    const d = await post(`settlements/${id}/hold`, { reason: 'CHARGEBACK', notes: 'dispute under review' });
    if (d) { setSettlements(settlements.map(s => s.id === id ? d : s)); setMsg('Settlement ON_HOLD (chargeback)'); }
  };

  const net = netSettlement(parseFloat(amount) || 0, 2, 1);
  const elig = refundEligibility('CAPTURED', parseFloat(amount) || 0, parseFloat(amount) || 0);
  const holds = holdReasons(parseInt(riskScore) || 0, false, true, true);
  const ps = paymentSessionState('CAPTURED', 'SETTLED');

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Payment Flow (create → verify → authorize → capture → settle)</h3>
          <form onSubmit={createPayment} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-20" value={merchantId} onChange={e => setMerchantId(e.target.value)} title="merchant id" required />
            <input className="border rounded p-2 w-24" value={amount} onChange={e => setAmount(e.target.value)} title="amount" required />
            <button className="bg-black text-white px-3 rounded">Create Payment</button>
          </form>
          <div className="text-xs mt-2 space-y-1">
            <div>Idempotency guarded • hosted page token issued • sandbox/production enforced by environmentSeparation.</div>
            <div>Net settlement ₦{amount} @ 2%+1% → WMPC <b>₦{net.wmpcFee}</b> + platform <b>₦{net.platformFee}</b> → merchant <b>₦{net.net}</b> (netSettlement)</div>
            <div className="text-gray-500">State machine demo: CAPTURED → SETTLED {ps.allowed ? '✓' : `✗ ${ps.reason}`}</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Gift Card &amp; Risk (verify → authorize)</h3>
          <div className="flex gap-2 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 w-20" value={giftCardId} onChange={e => setGiftCardId(e.target.value)} title="gift card id" />
            <input className="border rounded p-2 w-20" value={riskScore} onChange={e => setRiskScore(e.target.value)} title="risk score" />
          </div>
          <div className="text-xs mt-2 space-y-1">
            <div>Checks: exists • active • sufficient balance • not expired • not frozen • within limits → then risk screening (risk ≥70 → DECLINED, BLOCK)</div>
            <div>Refund: CAPTURED ₦{amount} → <b>{elig.eligible ? `${elig.type} refund OK` : `✗ ${elig.reason}`}</b> (refundEligibility)</div>
            <div className="text-gray-500">Hold reasons @ risk {riskScore} + open chargeback: <b>{holds.join(', ') || 'none'}</b> (holdReasons → settlement ON_HOLD)</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Webhooks &amp; Ledger</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Events: payment.created • authorized • captured • failed • refunded • partially_refunded • chargeback.opened • settlement.scheduled/completed/failed — HMAC-signed (signWebhook/verifyWebhook), retry logic, event_id + timestamps.</div>
            <div className="text-gray-500">Double-entry legs (ledgerLegsFor): gift card debit • payment receivable • WMPC fee • platform fee • merchant payable — via WalletLedger EXTERNAL_GIFT_CARD / MERCHANT_SETTLEMENT categories (S25 enum extension). Sandbox never moves real funds.</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Payment Sessions — {sessions.length}</h3>
          <div className="mt-2 text-xs space-y-1 max-h-56 overflow-auto">
            {sessions.map((s: any) => (
              <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between"><span>#{s.id} — {s.merchant_reference} • ₦{Number(s.amount)} {s.currency} [{s.environment}]</span><span className={s.status === 'CAPTURED' || s.status === 'SETTLED' ? 'text-green-600' : s.status === 'FAILED' || s.status === 'CANCELLED' ? 'text-red-600' : 'text-amber-600'}>{s.status}</span></div>
                <div className="text-gray-500 text-xs">idem {s.idempotency_key.slice(0, 18)}… • risk {s.risk_score}</div>
                <div className="flex gap-1 mt-1 flex-wrap">
                  {s.status === 'CREATED' && <button onClick={() => verify(s.id)} className="bg-indigo-600 text-white px-2 rounded text-xs">Verify Card</button>}
                  {s.status === 'PENDING' && <button onClick={() => authorize(s.id)} className="bg-black text-white px-2 rounded text-xs">Authorize</button>}
                  {s.status === 'AUTHORIZED' && <button onClick={() => capture(s.id)} className="bg-green-700 text-white px-2 rounded text-xs">Capture</button>}
                  {s.status === 'CAPTURED' && <span><button onClick={() => settle(s.id)} className="bg-blue-700 text-white px-2 rounded text-xs">Settle</button><button onClick={() => refund(s.id)} className="bg-amber-600 text-white px-2 rounded text-xs ml-1">Refund</button><button onClick={() => openCb(s.id)} className="bg-red-600 text-white px-2 rounded text-xs ml-1">Dispute</button></span>}
                  {s.status === 'SETTLED' && <button onClick={() => openCb(s.id)} className="bg-red-600 text-white px-2 rounded text-xs">Open Chargeback</button>}
                </div>
              </div>
            ))}
            {sessions.length === 0 && <div className="text-gray-500">Create a payment session above to run the full flow. 10 states: CREATED/PENDING/AUTHORIZED/CAPTURED/FAILED/CANCELLED/REFUNDED/PARTIALLY_REFUNDED/DISPUTED/SETTLED (paymentSessionState).</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Settlements — {settlements.length} • Chargebacks — {chargebacks.length}</h3>
          <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
            {settlements.map((st: any) => (
              <div key={st.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between"><span>{st.reference} — merchant {st.merchant_id} • {st.schedule_type}</span><span className={st.status === 'SETTLED' ? 'text-green-600' : st.status === 'ON_HOLD' ? 'text-red-600' : 'text-amber-600'}>{st.status}{st.hold_reason ? ` (${st.hold_reason})` : ''}</span></div>
                <div className="text-gray-500">gross ₦{Number(st.gross_amount)} − fee ₦{Number(st.wmpc_fee)} − platform ₦{Number(st.platform_fee)} → net <b>₦{Number(st.net_amount)}</b> • due {st.settlement_date ? new Date(st.settlement_date).toLocaleDateString() : '—'}</div>
                {st.status !== 'SETTLED' && st.status !== 'ON_HOLD' && <button onClick={() => holdSettle(st.id)} className="mt-1 bg-red-600 text-white px-2 rounded text-xs">Hold (chargeback)</button>}
              </div>
            ))}
            {settlements.length === 0 && <div className="text-gray-500">MerchantSettlement: gross → WMPC fee → platform fee → refund/chargeback adjustments → net; 7 states PENDING/PROCESSING/SCHEDULED/SETTLED/FAILED/REVERSED/ON_HOLD; schedules INSTANT/DAILY/WEEKLY/CUSTOM via nextSettlementDate; holds via SettlementHold (FRAUD/INVESTIGATION/REFUND_PENDING/CHARGEBACK/COMPLIANCE).</div>}
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {chargebacks.map((c: any) => <div key={c.id} className="p-2 bg-red-50 dark:bg-red-900/10 rounded flex justify-between"><span>#{c.id} — session {c.session_id} • ₦{Number(c.amount)}</span><span className="text-red-600">{c.status}</span></div>)}
            {chargebacks.length === 0 && <div className="text-gray-500">ExternalChargeback OPEN→UNDER_REVIEW→WON/LOST/CLOSED — opens DISPUTED on the session, holds settlement, evidence JSON.</div>}
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Attempt Audit Trail (replay/fraud monitoring) — {attempts.length}</h4>
        <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
          {attempts.slice(0, 20).map((a: any) => <div key={a.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>[{a.event}] session {a.session_id ?? '—'} card {a.gift_card_id ?? '—'}</span><span className={a.result === 'BLOCKED' ? 'text-red-600' : 'text-gray-500'}>{a.result} — {a.detail}</span></div>)}
          {attempts.length === 0 && <div className="text-gray-500">ExternalPaymentAttempt per event (VERIFY/BALANCE/RISK/AUTHORIZE/CAPTURE/FAIL/REFUND/CHARGEBACK) with IP + device fingerprint — feeds Fraud Engine Step 10 monitoring (repeated failures, velocity, API abuse, replay attempts).</div>}
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
