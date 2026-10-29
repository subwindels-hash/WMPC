'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

// Client-side mirror of `payoutPolicy.service.ts` defaults. It is a FALLBACK for
// rendering only: the authoritative rule is fetched from
// `/vendor-payouts/policy` (Super Admin editable) and shown below when available.
// Delays are whole 24h blocks after the VERIFIED trigger — never calendar days,
// so a DST change cannot move the release instant.
function settlementDelayFor(category: string, productType?: string) {
  const map: Record<string, number> = { PHYSICAL: 5, DIGITAL: 2, FOOD: 0, SERVICE: 0, GENERAL: 0 };
  const byType: Record<string, number> = { EVENT_TICKET: 2, COURSE: 2, SUBSCRIPTION: 2, STREAM: 2, MEMBERSHIP: 2, BOOKING: 0 };
  if (productType && byType[productType] != null) return byType[productType];
  return map[category] ?? 0;
}
function netSettlementFromLedger(input: any) {
  const wmpcFee = Math.round(input.gross * input.wmpcFeePct / 100 * 100) / 100;
  const processingFee = Math.round(input.gross * input.processingFeePct / 100 * 100) / 100;
  const affiliate = Math.round(input.gross * input.affiliateCommissionPct / 100 * 100) / 100;
  const tax = Math.round(input.gross * input.taxPct / 100 * 100) / 100;
  const net = Math.round((input.gross - wmpcFee - processingFee - affiliate - tax - (input.refundAdjustment ?? 0) - (input.otherFees ?? 0)) * 100) / 100;
  return { wmpcFee, processingFee, affiliateCommission: affiliate, tax, net };
}
// UTC arithmetic: 5 × 24h is a duration, not "five calendar days".
function settlementDueDate(paymentDate: Date, delay: number) { return new Date(paymentDate.getTime() + delay * 24 * 60 * 60 * 1000); }
function transferIdempotency(existing: any, key: string) {
  if (!existing) return { ok: true, reason: 'new transfer' };
  if (['COMPLETED', 'SUBMITTED', 'PROCESSING'].includes(existing.status)) return { ok: false, reason: `already ${existing.status} — never double-pay` };
  if (existing.status === 'REVERSED') return { ok: false, reason: 'previous transfer reversed — manual review' };
  return { ok: true, reason: 'retry allowed' };
}
function settlementState(current: string, next: string) {
  const T: Record<string, string[]> = { PENDING: ['ELIGIBLE', 'FAILED', 'CANCELLED', 'ON_HOLD', 'REQUIRES_REVIEW'], ELIGIBLE: ['APPROVED', 'ON_HOLD', 'REQUIRES_REVIEW', 'CANCELLED'], APPROVED: ['TRANSFER_CREATED', 'ON_HOLD', 'CANCELLED'], TRANSFER_CREATED: ['PROCESSING', 'FAILED', 'REVERSED', 'CANCELLED'], PROCESSING: ['COMPLETED', 'FAILED', 'REVERSED'], COMPLETED: ['REVERSED'], FAILED: ['PENDING', 'REQUIRES_REVIEW', 'CANCELLED'], REQUIRES_REVIEW: ['PENDING', 'APPROVED', 'CANCELLED'], REVERSED: [], CANCELLED: [], ON_HOLD: ['PENDING', 'ELIGIBLE', 'APPROVED', 'REQUIRES_REVIEW', 'CANCELLED'] };
  const allowed = (T[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}
function fundsSufficient(available: number, required: number) {
  return { sufficient: required - available <= 0, shortfall: Math.max(0, Math.round((required - available) * 100) / 100) };
}
function riskHoldReasons(flags: any) {
  const reasons: string[] = [];
  if (flags.fraudSuspected) reasons.push('FRAUD');
  if (flags.chargeback) reasons.push('CHARGEBACK');
  if (flags.reversal) reasons.push('REVERSAL');
  if (flags.refundRisk) reasons.push('REFUND_RISK');
  if (flags.bankUnverified) reasons.push('BANK_UNVERIFIED');
  if (flags.complianceIssue) reasons.push('COMPLIANCE');
  return reasons;
}

export default function VendorSettlementEngine() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [category, setCategory] = useState('FOOD');
  const [gross, setGross] = useState('20000');
  const [vendorId, setVendorId] = useState('1');
  const [available, setAvailable] = useState('500000');
  const [msg, setMsg] = useState('');
  // Effective policy from the backend (SUPER_ADMIN/ADMIN/CONTROL_ADMIN only).
  const [policy, setPolicy] = useState<any>(null);
  // Vendor-facing earnings: what is owed, what is pending, what was paid, and
  // the honest reason whenever a payout is not on its way.
  const [earnings, setEarnings] = useState<any>(null);

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/vendor-settlements/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/vendor-settlements/dashboard`, { headers: h }).then(r => r.json()).then(d => setDashboard(d.data ?? null)).catch(() => {});
    fetch(`${API}/api/v1/vendor-settlements/settlements`, { headers: h }).then(r => r.json()).then(d => setSettlements(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/vendor-settlements/transfers`, { headers: h }).then(r => r.json()).then(d => setTransfers(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/vendor-settlements/rules`, { headers: h }).then(r => r.json()).then(d => setRules(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/vendor-settlements/accounts`, { headers: h }).then(r => r.json()).then(d => setAccounts(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/vendor-settlements/batches`, { headers: h }).then(r => r.json()).then(d => setBatches(d.data ?? [])).catch(() => {});
    // Live payout policy — the same row the payout worker and Super Admin screen use.
    fetch(`${API}/api/v1/vendor-payouts/policy`, { headers: h }).then(r => r.ok ? r.json() : null).then(d => setPolicy(d?.data ?? null)).catch(() => {});
  }, []);

  useEffect(() => {
    const parsedVendorId = parseInt(vendorId, 10);
    if (!Number.isInteger(parsedVendorId) || parsedVendorId <= 0) return;
    const h = { Authorization: `Bearer ${token()}` };
    // Vendors get their own earnings (server ignores vendorId for VENDOR role);
    // operators pass the selected vendorId to inspect that vendor's earnings.
    fetch(`${API}/api/v1/vendor-payouts/earnings?vendorId=${parsedVendorId}`, { headers: h })
      .then(r => r.ok ? r.json() : null)
      .then(d => setEarnings(d?.data ?? null))
      .catch(() => {});
  }, [vendorId]);

  const seedRules = async () => {
    for (const c of ['FOOD', 'DIGITAL', 'PHYSICAL', 'SERVICE', 'GENERAL']) { await post('rules', { vendorCategory: c, settlementDelayDays: settlementDelayFor(c) }); }
    setMsg('Default rules seeded: PHYSICAL 5×24h, DIGITAL 2×24h, FOOD/SERVICE on verified completion (0 extra)'); setTimeout(() => window.location.reload(), 800);
  };
  const addAccount = async () => {
    const d = await post('accounts', { vendorId: parseInt(vendorId), legalBusinessName: 'Vendor One Ltd', bankName: 'GTBank', bankAccountIdentifier: '01XXXXXX34', accountHolderName: 'Vendor One', verificationStatus: 'VERIFIED' });
    if (d) { setAccounts([d, ...accounts]); setMsg('Settlement bank account added (VERIFIED)'); }
  };
  const createSettlement = async () => {
    const d = await post('settlements', { vendorId: parseInt(vendorId), vendorCategory: category, grossAmount: parseFloat(gross), wmpcFeePct: 5, processingFeePct: 1.5, affiliateCommissionPct: 2, taxPct: 7.5 });
    if (d) { setSettlements([d, ...settlements]); setMsg(`Settlement ${d.settlement_ref} created — net ₦${Number(d.net_amount).toLocaleString()}, due ${new Date(d.settlement_date).toLocaleDateString()} (${category} T+${settlementDelayFor(category)})`); }
  };
  const runJob = async () => {
    const d = await post('daily-job', {});
    if (d) setMsg(`Daily job: ${d.scanned} scanned, ${d.eligible} eligible, ${d.requiresReview} need review`);
  };
  const approve = async (id: number) => { const d = await post(`settlements/${id}/approve`, {}); if (d) setSettlements(settlements.map(s => s.id === id ? d : s)); };
  const createTransfer = async (id: number) => {
    const tr = await fetch(`${API}/api/v1/vendor-settlements/settlements/${id}/transfer`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ provider: 'BANK_TRANSFER' }) });
    if (tr.ok) { const td = (await tr.json()).data; setTransfers([td, ...transfers]); setSettlements(settlements.map(x => x.id === id ? { ...x, status: 'TRANSFER_CREATED' } : x)); setMsg(`Transfer ${td.transfer_ref} created → ${td.provider}`); }
    else { const x = await tr.json().catch(() => ({})); setMsg(x.error?.message ?? 'Transfer failed'); }
  };
  const submit = async (id: number) => { const d = await post(`transfers/${id}/submit`, { providerTransferId: `BT-${Date.now()}` }); if (d) setTransfers(transfers.map(t => t.id === id ? d : t)); };
  const complete = async (id: number) => { const d = await post(`transfers/${id}/complete`, {}); if (d) { setTransfers(transfers.map(t => t.id === id ? d : t)); setMsg(`Transfer completed — settlement marked PAID, ledger payout posted`); } };
  const fail = async (id: number) => { const d = await post(`transfers/${id}/fail`, { error: 'Insufficient funds — bank declined' }); if (d) { setTransfers(transfers.map(t => t.id === id ? d : t)); setMsg('Transfer FAILED — vendor NOT marked paid, Revenue Guardian alerted'); } };
  const fundsCheck = async () => {
    const required = settlements.filter(s => s.status === 'APPROVED').reduce((a, s) => a + Number(s.net_amount), 0);
    const d = await post('funds-checks', { availableBalance: parseFloat(available), requiredAmount: required });
    if (d) setMsg(`Funds check: ${d.sufficient ? 'SUFFICIENT ✓' : `INSUFFICIENT — shortfall ₦${Number(d.required_amount) - Number(d.available_balance)} → controlled hold + admin alert`}`);
  };

  const delay = settlementDelayFor(category);
  const liveRule = policy?.categories?.[category];
  const policyDelay: number | null = liveRule ? Number(liveRule.delay_days) : null;
  const policyTriggerLabel: string | null = policy?.display?.categories?.[category]?.description ?? null;
  const calc = netSettlementFromLedger({ gross: parseFloat(gross) || 0, wmpcFeePct: 5, processingFeePct: 1.5, affiliateCommissionPct: 2, taxPct: 7.5 });
  const due = settlementDueDate(new Date(), delay);
  const holds = riskHoldReasons({ chargeback: true, bankUnverified: true });
  const st = settlementState('PROCESSING', 'COMPLETED');

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Settlement Rules (configurable, not hardcoded)</h3>
          <div className="flex gap-2 mt-2 flex-wrap">
            <select className="border rounded p-2" value={category} onChange={e => setCategory(e.target.value)}>{['FOOD', 'DIGITAL', 'PHYSICAL', 'SERVICE', 'GENERAL'].map(c => <option key={c} value={c}>{c}</option>)}</select>
            <input className="border rounded p-2 w-24" value={gross} onChange={e => setGross(e.target.value)} />
            <input className="border rounded p-2 w-16" value={vendorId} onChange={e => setVendorId(e.target.value)} />
          </div>
          <div className="text-xs mt-2 space-y-1">
            <div>
              <b>{category} → {policyDelay ?? delay} × 24h</b> after{' '}
              {policyTriggerLabel ?? (category === 'DIGITAL' ? 'verified payment' : category === 'SERVICE' ? 'verified service completion' : 'verified delivery + completion')}{' '}
              — due <b>{due.toLocaleDateString()}</b>
              {policyDelay == null && <span className="text-amber-600"> (local mirror — live policy unavailable)</span>}
            </div>
            <div>Net calc: gross ₦{Number(gross).toLocaleString()} − WMPC ₦{calc.wmpcFee} − processing ₦{calc.processingFee} − affiliate ₦{calc.affiliateCommission} − tax ₦{calc.tax} = <b>₦{calc.net.toLocaleString()}</b> (netSettlementFromLedger — derived from ledger, never wallet subtraction)</div>
            <div className="flex gap-2 mt-1"><button onClick={seedRules} className="bg-black text-white px-2 rounded text-xs">Seed Default Rules</button><button onClick={createSettlement} className="bg-primary-600 text-white px-2 rounded text-xs">Create Settlement</button><button onClick={runJob} className="bg-blue-700 text-white px-2 rounded text-xs">Run Daily Job</button></div>
            <div className="text-gray-500">Rules: vendor_category + product_type → delay/trigger/min-max/frequency/holds/manual review — admin-changeable without code. Trigger is fixed per category (PHYSICAL/FOOD = verified delivery + completion, DIGITAL = verified payment, SERVICE = verified completion).</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Vendor Dashboard</h3>
          <div className="text-xs mt-2 space-y-1">
            <div className="flex justify-between"><span>Available for settlement</span><b>₦{(dashboard?.pending ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>Completed</span><b className="text-green-600">₦{(dashboard?.completed ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>Failed</span><b className="text-red-600">₦{(dashboard?.failed ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>On hold</span><b className="text-amber-600">₦{(dashboard?.held ?? 0).toLocaleString()}</b></div>
            <div className="flex justify-between"><span>Success rate</span><b>{dashboard?.successRate ?? 0}%</b></div>
            <div className="text-gray-500">Next settlement: {dashboard?.nextSettlementDate ? new Date(dashboard.nextSettlementDate).toLocaleDateString() : '—'} (₦{Number(dashboard?.nextSettlementAmount ?? 0).toLocaleString()})</div>
          </div>
          <button onClick={addAccount} className="mt-2 bg-black text-white px-2 rounded text-xs">+ Verified Bank Account</button>
          <div className="text-xs text-gray-500 mt-1">Accounts: {accounts.length} — bank details tokenized, never exposed in admin screens.</div>
        </div>
        <div className="border rounded p-4 bg-[#E5E7EB] dark:bg-slate-800/60">
          <h3 className="font-semibold">Transfers: state machine + double-pay protection</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>PENDING → ELIGIBLE → APPROVED → TRANSFER_CREATED → PROCESSING → <b>COMPLETED</b> (failure: FAILED/REQUIRES_REVIEW/REVERSED/CANCELLED/ON_HOLD)</div>
            <div>Demo: PROCESSING → COMPLETED {st.allowed ? '✓' : `✗ ${st.reason}`}</div>
            <div className={holds.length ? 'text-red-600' : 'text-green-600'}>Risk holds: {holds.join(', ') || 'none'} (riskHoldReasons) — default schedule never overrides security controls</div>
            <div className="text-gray-500">transferIdempotency: unique transfer_ref + idempotency_key per settlement — a delayed provider response/webhook never creates a second transfer; reversed transfers require manual review. Failed transfer ≠ vendor paid.</div>
          </div>
          <div className="flex gap-2 mt-2 flex-wrap">
            <input className="border rounded p-2 w-32 text-xs" value={available} onChange={e => setAvailable(e.target.value)} placeholder="settlement bank balance" />
            <button onClick={fundsCheck} className="bg-black text-white px-2 rounded text-xs">Funds Check</button>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Vendor Settlements — {settlements.length} • Batches — {batches.length}</h3>
          <div className="mt-2 text-xs space-y-1 max-h-56 overflow-auto">
            {settlements.map((s: any) => (
              <div key={s.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between"><span>{s.settlement_ref} — {s.vendor_category} • ₦{Number(s.net_amount).toLocaleString()} ({s.currency})</span><span className={s.status === 'COMPLETED' ? 'text-green-600' : s.status === 'FAILED' || s.status === 'CANCELLED' ? 'text-red-600' : s.status === 'ON_HOLD' ? 'text-amber-600' : 'text-blue-600'}>{s.status}</span></div>
                <div className="text-gray-500">gross ₦{Number(s.gross_amount).toLocaleString()} − fees ₦{Number(s.wmpc_fee) + Number(s.processing_fee)} − aff ₦{Number(s.affiliate_commission)} − tax ₦{Number(s.tax)} • due {s.settlement_date ? new Date(s.settlement_date).toLocaleDateString() : '—'}</div>
                <div className="flex gap-1 mt-1 flex-wrap">
                  {s.status === 'PENDING' && <span className="text-xs text-gray-500">due {s.settlement_date ? new Date(s.settlement_date).toLocaleDateString() : ''} — daily job checks eligibility</span>}
                  {s.status === 'ELIGIBLE' && <button onClick={() => approve(s.id)} className="bg-green-700 text-white px-2 rounded text-xs">Approve</button>}
                  {s.status === 'APPROVED' && <button onClick={() => createTransfer(s.id)} className="bg-black text-white px-2 rounded text-xs">Create Transfer</button>}
                  {['PENDING', 'ELIGIBLE', 'APPROVED'].includes(s.status) && <button onClick={() => post(`settlements/${s.id}/hold`, { reason: 'CHARGEBACK' })} className="bg-red-600 text-white px-2 rounded text-xs">Hold</button>}
                </div>
              </div>
            ))}
            {settlements.length === 0 && <div className="text-gray-500">Create a settlement above — 12-gate eligibility check before any payout enters the queue.</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Bank Transfer Instructions — {transfers.length}</h3>
          <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
            {transfers.map((t: any) => (
              <div key={t.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between"><span>{t.transfer_ref} — {t.provider} • ₦{Number(t.amount).toLocaleString()}</span><span className={t.status === 'COMPLETED' ? 'text-green-600' : t.status === 'FAILED' ? 'text-red-600' : 'text-blue-600'}>{t.status}</span></div>
                <div className="text-gray-500">{t.provider_transfer_id ? `provider tx ${t.provider_transfer_id}` : 'not submitted'}{t.error ? ` • ${t.error}` : ''}</div>
                <div className="flex gap-1 mt-1 flex-wrap">
                  {t.status === 'CREATED' && <button onClick={() => submit(t.id)} className="bg-blue-700 text-white px-2 rounded text-xs">Submit</button>}
                  {t.status === 'SUBMITTED' && <button onClick={() => complete(t.id)} className="bg-green-700 text-white px-2 rounded text-xs">Complete</button>}
                  {t.status === 'SUBMITTED' && <button onClick={() => fail(t.id)} className="bg-red-600 text-white px-2 rounded text-xs">Fail</button>}
                </div>
              </div>
            ))}
            {transfers.length === 0 && <div className="text-gray-500">Transfer flow: eligibility → settlement record → Bank/API instruction (unique transfer_ref + idempotency key) → submit via banking API → provider transfer ID → monitor → confirmed → mark paid + ledger payout → notify vendor. Failed transfer never marks vendor paid.</div>}
          </div>
          <div className="mt-2 text-xs text-gray-500">Admin control center: pending/completed/failed/held/reversed totals, scheduled vs transferred, success rate, provider + bank/API status; filters by vendor/category/country/currency/status/date/provider/bank. Notifications (email/SMS/WhatsApp/push/in-app) via existing Communication Hub: scheduled → processing → completed → failed → on-hold.</div>
        </div>
      </div>
      {earnings && (
        <div className="border rounded p-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-semibold">Your earnings</h3>
            <span className="text-xs text-gray-500">
              {earnings.currency} · times shown in {earnings.timezone} (stored in UTC)
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
              <div className="text-xs text-gray-500">Gross sales</div>
              <div className="font-semibold">₦{Number(earnings.grossSales ?? 0).toLocaleString()}</div>
            </div>
            <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
              <div className="text-xs text-gray-500">Marketplace commission + fees + tax</div>
              <div className="font-semibold">
                ₦{(Number(earnings.marketplaceCommission ?? 0) + Number(earnings.processingFees ?? 0) + Number(earnings.taxWithheld ?? 0)).toLocaleString()}
              </div>
            </div>
            <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
              <div className="text-xs text-gray-500">Net earnings</div>
              <div className="font-semibold">₦{Number(earnings.netEarnings ?? 0).toLocaleString()}</div>
            </div>
            <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
              <div className="text-xs text-gray-500">Wallet balance</div>
              <div className="font-semibold">
                {earnings.wallet ? `₦${Number(earnings.wallet.available ?? 0).toLocaleString()}` : '—'}
                {earnings.wallet?.isFrozen && <span className="ml-1 text-xs text-red-600">frozen</span>}
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="p-2 rounded border border-gray-200">
              <div className="text-xs text-gray-500">Pending payout</div>
              <div className="font-semibold">₦{Number(earnings.pending?.amount ?? 0).toLocaleString()}</div>
              <div className="text-xs text-gray-500">{earnings.pending?.count ?? 0} settlement(s) waiting for their conditions</div>
            </div>
            <div className="p-2 rounded border border-gray-200">
              <div className="text-xs text-gray-500">Submitted — awaiting the bank</div>
              <div className="font-semibold">₦{Number(earnings.processing?.amount ?? 0).toLocaleString()}</div>
              <div className="text-xs text-gray-500">Not final until the provider confirms</div>
            </div>
            <div className="p-2 rounded border border-gray-200">
              <div className="text-xs text-gray-500">Paid out</div>
              <div className="font-semibold">₦{Number(earnings.paidOut?.amount ?? 0).toLocaleString()}</div>
              <div className="text-xs text-gray-500">{earnings.paidOut?.count ?? 0} confirmed payout(s)</div>
            </div>
          </div>

          <div className="text-xs">
            <span className="text-gray-500">Estimated next payout: </span>
            {earnings.estimatedPayout ? (
              <span className="font-medium">
                ₦{Number(earnings.estimatedPayout.amount ?? 0).toLocaleString()} —{' '}
                {earnings.estimatedPayout.dueAtLocal ?? new Date(earnings.estimatedPayout.dueAtUtc).toLocaleString()}{' '}
                ({earnings.estimatedPayout.status})
              </span>
            ) : (
              <span className="text-gray-500">nothing scheduled yet</span>
            )}
            {earnings.bankAccount && (
              <span className="ml-2 text-gray-500">
                · bank {earnings.bankAccount.verified ? 'verified' : 'NOT verified'} {earnings.bankAccount.bankName ?? ''} {earnings.bankAccount.maskedAccount ?? ''}
              </span>
            )}
          </div>

          {(earnings.onHold?.count ?? 0) > 0 && (
            <div className="rounded border border-amber-300 bg-amber-50 p-2 text-xs">
              <div className="font-medium text-amber-800">On hold — ₦{Number(earnings.onHold.amount).toLocaleString()}</div>
              {earnings.onHold.reasons.map((h: any) => (
                <div key={h.settlementRef} className="text-amber-800">
                  {h.settlementRef}: {h.code} — {h.reason ?? 'awaiting review'}
                </div>
              ))}
            </div>
          )}

          <div className="text-xs space-y-1 max-h-52 overflow-auto">
            {(earnings.history ?? []).map((h: any) => (
              <div key={h.settlementRef} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between">
                  <span>
                    {h.settlementRef} — {h.category} • gross ₦{Number(h.gross ?? 0).toLocaleString()} − commission ₦
                    {Number(h.commission ?? 0).toLocaleString()} = net ₦{Number(h.net ?? 0).toLocaleString()}
                  </span>
                  <span className={h.status === 'COMPLETED' ? 'text-green-600' : h.status === 'FAILED' ? 'text-red-600' : h.status === 'ON_HOLD' || h.status === 'REQUIRES_REVIEW' ? 'text-amber-600' : 'text-blue-600'}>
                    {h.status}
                  </span>
                </div>
                <div className="text-gray-500">
                  {h.dueAtLocal ? `due ${h.dueAtLocal}` : 'waiting for its payout conditions'}
                  {h.bankTransfer ? ` • transfer ${h.bankTransfer.status}` : ''}
                  {h.bankTransfer?.failureReason ? ` • ${h.bankTransfer.failureReason}` : ''}
                  {h.holdReason ? ` • hold ${h.holdCode}: ${h.holdReason}` : ''}
                </div>
              </div>
            ))}
            {(earnings.history ?? []).length === 0 && <div className="text-gray-500">No settlements yet.</div>}
          </div>
        </div>
      )}
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
