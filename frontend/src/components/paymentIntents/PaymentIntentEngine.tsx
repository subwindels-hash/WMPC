'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Session 30 pure helpers (mirror of paymentIntentEngine.service.ts)
function intentState(current: string, next: string) {
  const T: Record<string, string[]> = { CREATED: ['PENDING', 'REQUIRES_ACTION', 'FAILED', 'CANCELLED'], PENDING: ['REQUIRES_ACTION', 'AUTHORIZED', 'PROCESSING', 'FAILED', 'CANCELLED'], REQUIRES_ACTION: ['AUTHORIZED', 'PROCESSING', 'FAILED', 'CANCELLED'], AUTHORIZED: ['PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'DISPUTED'], PROCESSING: ['SUCCEEDED', 'FAILED', 'DISPUTED'], SUCCEEDED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED'], DISPUTED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'SUCCEEDED'], REFUNDED: [], PARTIALLY_REFUNDED: ['REFUNDED', 'SUCCEEDED'], FAILED: [], CANCELLED: [] };
  const allowed = (T[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}
function smartProviderScore(p: any, base: any) {
  const countries = p.countries ?? ['*'];
  const elig = countries.includes(base.country) || countries.includes('*');
  if (!elig) return { score: 0, reasons: [`does not support ${base.country}`] };
  let score = 50;
  const reasons: string[] = [];
  score += Math.min(25, (p.success_rate - 90) * 2.5); reasons.push(`success rate ${p.success_rate}%`);
  score += Math.min(15, p.availability - 85); reasons.push(`availability ${p.availability}%`);
  score -= Math.min(20, p.fee_percent * 4); reasons.push(`fee ${p.fee_percent}% + ${p.fixed_fee}`);
  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons };
}
function reconciliationCompare(wmpc: number, provider: number) {
  const discrepancy = Math.round((wmpc - provider) * 100) / 100;
  return { match: Math.abs(discrepancy) < 0.01, discrepancy };
}
function splitAllocation(gross: number, splits: Array<{ label: string; pct: number }>) {
  let assigned = 0;
  return splits.map((s, i) => { const amount = i === splits.length - 1 ? Math.round((gross - assigned) * 100) / 100 : Math.round(gross * (s.pct / 100) * 100) / 100; assigned += amount; return { label: s.label, amount }; });
}
function toMinorUnits(amount: number, decimals = 2) { return Math.round(amount * Math.pow(10, decimals)); }

const PROVIDERS = [
  { provider: 'PAYSTACK', countries: ['NG', '*'], currencies: ['NGN', '*'], methods: ['card', 'bank_transfer', 'ussd', '*'], fee_percent: 1.5, fixed_fee: 0, success_rate: 98, availability: 99, settlement_supported: true },
  { provider: 'FLUTTERWAVE', countries: ['NG', 'GH', 'KE', '*'], currencies: ['NGN', 'GHS', 'KES', '*'], methods: ['card', 'bank_transfer', 'mobile_money', '*'], fee_percent: 1.4, fixed_fee: 0, success_rate: 97, availability: 99, settlement_supported: true },
  { provider: 'STRIPE', countries: ['US', 'GB', 'EU', '*'], currencies: ['USD', 'GBP', 'EUR', '*'], methods: ['card', 'wallet', '*'], fee_percent: 2.9, fixed_fee: 30, success_rate: 99, availability: 100, settlement_supported: true },
  { provider: 'PAYPAL', countries: ['US', 'EU', '*'], currencies: ['USD', 'EUR', '*'], methods: ['wallet', 'card', '*'], fee_percent: 3.4, fixed_fee: 0, success_rate: 96, availability: 99, settlement_supported: true },
  { provider: 'BANK_TRANSFER', countries: ['NG', '*'], currencies: ['NGN', '*'], methods: ['bank_transfer', '*'], fee_percent: 0.5, fixed_fee: 100, success_rate: 99, availability: 99.5, settlement_supported: true },
];

export default function PaymentIntentEngine() {
  const [intents, setIntents] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [recons, setRecons] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [disputes, setDisputes] = useState<any[]>([]);
  const [country, setCountry] = useState('NG');
  const [currency, setCurrency] = useState('NGN');
  const [method, setMethod] = useState('card');
  const [amount, setAmount] = useState('50000');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/payment-intent-engine/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/payment-intent-engine/intents`, { headers: h }).then(r => r.json()).then(d => setIntents(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/payment-intent-engine/providers`, { headers: h }).then(r => r.json()).then(d => setProviders(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/payment-intent-engine/attempts`, { headers: h }).then(r => r.json()).then(d => setAttempts(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/payment-intent-engine/reconciliation`, { headers: h }).then(r => r.json()).then(d => setRecons(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/payment-intent-engine/webhooks`, { headers: h }).then(r => r.json()).then(d => setWebhooks(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/payment-intent-engine/disputes`, { headers: h }).then(r => r.json()).then(d => setDisputes(d.data ?? [])).catch(() => {});
  }, []);

  const createIntent = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('intents', { intentKey: `PI-${Date.now()}`, amount: parseFloat(amount), currency, paymentMethod: method, customerCountry: country, merchantCountry: 'NG', productType: 'PHYSICAL' });
    if (d) { setIntents([d, ...intents]); setMsg(`Intent ${d.intent_key} created (${d.status}) — geo-billing will route it`); }
  };
  const advance = async (id: number, status: string) => {
    const d = await post('intents', {}).then(() => null);
    const res = await fetch(`${API}/api/v1/payment-intent-engine/intents/${id}/status`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ status }) });
    if (res.ok) { const x = await res.json(); setIntents(intents.map(i => i.id === id ? x.data : i)); setMsg(`Intent → ${status}`); }
    else { const x = await res.json().catch(() => ({})); setMsg(x.error?.message ?? 'Transition failed'); }
  };
  const addAttempt = async (intentId: number, provider: string) => {
    const n = attempts.filter(a => a.intent_id === intentId).length + 1;
    const d = await post('attempts', { intentId, attemptNumber: n, provider, idempotencyKey: `ATT-${intentId}-${n}` });
    if (d) { setAttempts([...attempts, d]); setMsg(`Attempt ${n} → ${provider}`); }
  };
  const recon = async () => {
    const d = await post('reconciliation', { wmpcAmount: parseFloat(amount), providerAmount: parseFloat(amount) - 150 });
    if (d) { setRecons([d, ...recons]); setMsg(`Reconciliation: ${d.match ? 'MATCHED' : `MISMATCHED (₦${d.discrepancy}) — case created, no silent fix`}`); }
  };
  const dispute = async (intentId: number) => {
    const d = await post('disputes', { intentId, reason: 'Customer reports charge they did not make', amount: parseFloat(amount) });
    if (d) { setDisputes([d, ...disputes]); setMsg(`Dispute #${d.id} opened — deadline ${new Date(d.deadline).toLocaleDateString()}`); }
  };
  const webhook = async () => {
    const d = await post('webhooks', { provider: 'PAYSTACK', eventId: `evt_${Date.now()}`, eventType: 'charge.success', signatureValid: true, payload: { reference: 'PI-x', amount: parseFloat(amount) } });
    if (d) { setWebhooks([d, ...webhooks]); setMsg(`Webhook ${d.event_id} — ${d.signature_valid ? 'VERIFIED' : 'FAILED'}`); }
  };

  const scored = PROVIDERS.map(p => ({ ...p, ...smartProviderScore({ fee_percent: p.fee_percent, fixed_fee: p.fixed_fee, success_rate: p.success_rate, availability: p.availability, countries: p.countries, currencies: p.currencies, methods: p.methods, settlement_supported: p.settlement_supported }, { country, currency, method, needsSettlement: true }) })).sort((a, b) => b.score - a.score);
  const best = scored[0];
  const splits = splitAllocation(parseFloat(amount) || 0, [{ label: 'Vendor', pct: 85 }, { label: 'WMPC fee', pct: 5 }, { label: 'Affiliate', pct: 5 }, { label: 'Tax', pct: 5 }]);
  const minor = toMinorUnits(parseFloat(amount) || 0, 2);
  const st = intentState('AUTHORIZED', 'SUCCEEDED');

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Payment Intent (create → route → attempt → succeed)</h3>
          <form onSubmit={createIntent} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-20" value={amount} onChange={e => setAmount(e.target.value)} required />
            <select className="border rounded p-2" value={currency} onChange={e => setCurrency(e.target.value)}>{['NGN', 'USD', 'GBP', 'EUR', 'GHS'].map(c => <option key={c} value={c}>{c}</option>)}</select>
            <select className="border rounded p-2" value={country} onChange={e => setCountry(e.target.value)}>{['NG', 'US', 'GB', 'GH', 'KE'].map(c => <option key={c} value={c}>{c}</option>)}</select>
            <select className="border rounded p-2" value={method} onChange={e => setMethod(e.target.value)}>{['card', 'bank_transfer', 'mobile_money', 'ussd', 'wallet', 'gift_card'].map(m => <option key={m} value={m}>{m}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create Intent</button>
          </form>
          <div className="text-xs mt-2 space-y-1">
            <div>₦{amount} = <b>{minor} kobo</b> (integer minor units — no floats) • STATE: AUTHORIZED → SUCCEEDED {st.allowed ? '✓' : `✗ ${st.reason}`}</div>
            <div className="text-gray-500">11 states: CREATED/PENDING/REQUIRES_ACTION/AUTHORIZED/PROCESSING/SUCCEEDED/FAILED/CANCELLED/REFUNDED/PARTIALLY_REFUNDED/DISPUTED — explicit state machine, idempotency keys, provider attempt history never overwritten.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Geo-Billing &amp; Smart Routing ({country}/{currency}/{method})</h3>
          <div className="mt-2 text-xs space-y-1">
            {scored.slice(0, 4).map(p => <div key={p.provider} className="flex justify-between p-1 bg-white/70 dark:bg-gray-800 rounded"><span>{p.provider}</span><span className="text-gray-500">{p.score}/100 — {p.reasons.join(' • ')}</span></div>)}
            <div className="pt-1 font-medium">Selected: <b>{best.provider}</b> ({best.score}/100)</div>
            <div className="text-gray-500">Provider decision is auditable (RoutingDecision reasons); GeoBillingRule priority overrides; sandbox never moves real funds.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Split Payments (marketplace allocation)</h3>
          <div className="mt-2 text-xs space-y-0.5">
            {splits.map(s => <div key={s.label} className="flex justify-between"><span>{s.label}</span><b>₦{s.amount.toLocaleString()}</b></div>)}
            <div className="text-gray-500 pt-1">Every allocation recorded in the ledger; splits configurable per merchant/order. Gift card payments use the existing Gift Card engine (Session 26) — no second balance system.</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Intents — {intents.length}</h3>
          <div className="mt-2 text-xs space-y-1 max-h-56 overflow-auto">
            {intents.map((i: any) => (
              <div key={i.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between"><span>{i.intent_key} — ₦{Number(i.amount)} {i.currency} [{i.payment_method}]</span><span className={i.status === 'SUCCEEDED' ? 'text-green-600' : i.status === 'FAILED' || i.status === 'CANCELLED' ? 'text-red-600' : 'text-amber-600'}>{i.status}</span></div>
                <div className="text-gray-500">{i.selected_provider ? `provider ${i.selected_provider}` : 'awaiting routing'} • {i.customer_country}→{i.merchant_country}</div>
                <div className="flex gap-1 mt-1 flex-wrap">
                  {['PENDING', 'AUTHORIZED', 'SUCCEEDED'].map(s => <button key={s} onClick={() => advance(i.id, s)} className="bg-black text-white px-2 rounded text-xs">→ {s}</button>)}
                  <button onClick={() => addAttempt(i.id, scored[attempts.filter(a => a.intent_id === i.id).length % scored.length]?.provider ?? 'PAYSTACK')} className="bg-indigo-600 text-white px-2 rounded text-xs">+Attempt</button>
                  {i.status === 'SUCCEEDED' && <button onClick={() => dispute(i.id)} className="bg-red-600 text-white px-2 rounded text-xs">Dispute</button>}
                </div>
              </div>
            ))}
            {intents.length === 0 && <div className="text-gray-500">Attempts: {attempts.length} — full history per intent, never overwritten (Attempt 1 → Provider A failed, Attempt 2 → Provider B succeeded).</div>}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Webhook Gateway + Reconciliation + Disputes</h3>
          <div className="flex gap-2 mt-2 flex-wrap">
            <button onClick={webhook} className="bg-black text-white px-2 rounded text-xs">Simulate Valid Webhook</button>
            <button onClick={recon} className="bg-indigo-600 text-white px-2 rounded text-xs">Run Reconciliation (₦150 diff)</button>
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {webhooks.slice(0, 6).map((w: any) => <div key={w.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{w.event_id} — {w.event_type} ({w.provider})</span><span className={w.signature_valid ? 'text-green-600' : 'text-red-600'}>{w.signature_valid ? 'VERIFIED' : 'FAILED'} • {w.status}</span></div>)}
            {webhooks.length === 0 && <div className="text-gray-500">Central webhook gateway: signature verification → idempotency (event_id) → normalization → payment state machine → ledger reconciliation → retry/DLQ. Replay + out-of-order protected.</div>}
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {recons.map((r: any) => <div key={r.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>WMPC ₦{Number(r.wmpc_amount)} vs provider ₦{Number(r.provider_amount)}</span><span className={r.match ? 'text-green-600' : 'text-red-600'}>{r.status} {!r.match && `(Δ₦${r.discrepancy})`}</span></div>)}
            {recons.length === 0 && <div className="text-gray-500">Reconciliation detects missing/duplicate payments, incorrect amounts, settlement mismatches, webhook failures → creates investigation cases, never silently alters financial records.</div>}
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-24 overflow-auto">
            {disputes.map((d: any) => <div key={d.id} className="p-1.5 bg-red-50 dark:bg-red-900/10 rounded flex justify-between"><span>#{d.id} — ₦{Number(d.amount)}</span><span className="text-gray-500">{d.status} • due {new Date(d.deadline).toLocaleDateString()}</span></div>)}
            {disputes.length === 0 && <div className="text-gray-500">Disputes: freeze/reserve funds → notify merchant → evidence collection → submit → provider decision → ledger reconciliation → close.</div>}
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
