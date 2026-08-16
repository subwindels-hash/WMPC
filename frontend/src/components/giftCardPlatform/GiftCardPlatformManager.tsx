'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Steps 281–290 pure helpers (mirror of giftCardPlatform.service.ts)
function cardLifecycle(current: string, next: string) {
  const t: Record<string, string[]> = { UNACTIVATED: ['ACTIVE', 'REVOKED', 'EXPIRED'], ACTIVE: ['REDEEMED', 'SUSPENDED', 'EXPIRED', 'REVOKED'], SUSPENDED: ['ACTIVE', 'REVOKED'], REDEEMED: [], EXPIRED: [], REVOKED: [] };
  return { allowed: (t[current] ?? []).includes(next), reason: (t[current] ?? []).includes(next) ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}
function redemptionBalance(amount: number, status: string, used: number) {
  const balance = Math.round((amount - used) * 100) / 100;
  return { balance, canRedeem: balance > 0 && status === 'ACTIVE' };
}
function aiRecommendAmount(occasion: string, budget: number, pastGifts: number[]) {
  const avg = pastGifts.length ? pastGifts.reduce((a, b) => a + b, 0) / pastGifts.length : budget * 0.2;
  const mult = occasion === 'wedding' ? 1.2 : occasion === 'corporate' ? 1.5 : 1;
  return { amount: Math.round(Math.min(budget, avg * mult) / 500) * 500, confidence: pastGifts.length >= 3 ? 85 : 65 };
}
function settlement(amount: number, feePct: number) {
  const toPlatform = Math.round(amount * (feePct / 100) * 100) / 100;
  return { toPlatform, toProvider: Math.round((amount - toPlatform) * 100) / 100, ledgerCategory: 'GIFT_CARD_SETTLEMENT' };
}

export default function GiftCardPlatformManager() {
  const [templates, setTemplates] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [cards, setCards] = useState<any[]>([]);
  const [programs, setPrograms] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [tplName, setTplName] = useState('Birthday Delight');
  const [tplSlug, setTplSlug] = useState('birthday-delight');
  const [quantity, setQuantity] = useState('5');
  const [occasion, setOccasion] = useState('birthday');
  const [budget, setBudget] = useState('20000');
  const [msg, setMsg] = useState('');
  const [onboardings, setOnboardings] = useState<any[]>([]);

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/gift-cards/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/gift-cards/templates`, { headers: h }).then(r => r.json()).then(d => setTemplates(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/gift-cards/batches`, { headers: h }).then(r => r.json()).then(d => setBatches(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/gift-cards/cards`, { headers: h }).then(r => r.json()).then(d => setCards(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/gift-cards/corporate-programs`, { headers: h }).then(r => r.json()).then(d => setPrograms(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/gift-cards/providers`, { headers: h }).then(r => r.json()).then(d => setProviders(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/gift-cards/external-orders`, { headers: h }).then(r => r.json()).then(d => setOrders(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/gift-cards/onboardings`, { headers: h }).then(r => r.json()).then(d => setOnboardings(d.data ?? [])).catch(() => {});
  }, []);

  const createTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('templates', { name: tplName, slug: tplSlug, denominations: [1000, 5000, 10000], design: { bgColor: '#f472b6', imageUrl: 's3://gift/birthday.png' } });
    if (d) { setTemplates([d, ...templates]); setMsg(`Template "${tplName}" created`); setTimeout(() => setMsg(''), 4000); }
  };
  const generateBatch = async () => {
    const d = await post('batches', { templateId: templates[0]?.id, quantity: parseInt(quantity), denominations: [5000] });
    if (d) { setBatches([d, ...batches]); setMsg(`Batch ${d.batch_number} generated — ${d.quantity} cards (Step 281 generation + 282 issuance)`); setTimeout(() => setMsg(''), 5000); }
  };
  const activate = async (cardId: number) => {
    const d = await post(`cards/${cardId}/activate`, { recipientEmail: 'gift@example.com' });
    if (d) { setCards(cards.map(c => c.id === cardId ? d : c)); setMsg('Card activated'); }
  };
  const redeem = async (cardId: number) => {
    const d = await post('redemptions', { cardId, amount: 5000 });
    if (d) { setMsg(`Redeemed ₦${d.amount} — balance ₦${d.balance_after}`); setTimeout(() => setMsg(''), 5000); }
  };
  const registerProvider = async () => {
    const d = await post('providers', { name: 'Sandbox Gift Issuer', providerType: 'issuance', config: { apiKey: 'sandbox', baseUrl: 'https://sandbox.gift.example.com' }, isSandbox: true });
    if (d) { setProviders([d, ...providers]); setMsg('Sandbox provider registered (Step 290)'); }
  };
  const createOrder = async () => {
    const d = await post('external-orders', { providerId: providers[0]?.id ?? 1, amount: 25000, webhookToken: 'whk_demo' });
    if (d) { setOrders([d, ...orders]); setMsg(`External order ${d.id} AUTHORIZED`); }
  };

  const lc = cardLifecycle('UNACTIVATED', 'ACTIVE');
  const bal = redemptionBalance(10000, 'ACTIVE', 5000);
  const rec = aiRecommendAmount(occasion, parseFloat(budget) || 0, [4000, 6000, 8000]);
  const st = settlement(25000, 2);

  // Session 25 Batch 2 helper mirrors (giftCardPlatform.service.ts)
  function onboardingProgress(status: string) {
    const order = ['PENDING_DOCS', 'SANDBOX', 'PRODUCTION', 'REJECTED'];
    if (status === 'REJECTED') return { pct: 25, next: null, complete: false };
    const idx = order.indexOf(status);
    if (idx < 0) return { pct: 0, next: 'PENDING_DOCS', complete: false };
    const pctMap = [10, 55, 100, 25];
    return { pct: pctMap[idx], next: idx < 2 ? order[idx + 1] : null, complete: status === 'PRODUCTION' };
  }
  function sandboxProductionState(status: string, sandboxKey: string | null, productionKey: string | null) {
    const hasSandbox = !!sandboxKey, hasProd = !!productionKey;
    if (status === 'PRODUCTION' && hasProd) return { environment: hasSandbox ? 'BOTH' : 'PRODUCTION', note: 'production live — settlement via Wallet/Escrow ledger' };
    if (status === 'SANDBOX' && hasSandbox) return { environment: 'SANDBOX', note: 'sandbox testing only — test keys, no real settlement' };
    return { environment: 'NONE', note: 'onboarding incomplete — no keys issued' };
  }
  function analyticsSummary(period: string, issued: number, redeemed: number) {
    return { redemptionRate: issued ? Math.round((redeemed / issued) * 1000) / 10 : 0, revenuePerCard: issued ? Math.round((issued * 0.02) * 100) / 100 : 0 };
  }
  function keysRotated(lastRotated: string | null, rotationDays: number) {
    if (!lastRotated) return { due: true, daysLeft: 0 };
    const daysLeft = Math.ceil((new Date(lastRotated).getTime() + rotationDays * 86400000 - Date.now()) / 86400000);
    return { due: daysLeft <= 0, daysLeft: Math.max(0, daysLeft) };
  }
  const startOnboarding = async () => {
    const d = await post('onboardings', { merchantId: 9001, businessName: 'Merchant Pay Demo Ltd', contactEmail: 'merchant@example.com' });
    if (d) { setOnboardings([d, ...onboardings]); setMsg('Merchant onboarding started (PENDING_DOCS)'); setTimeout(() => setMsg(''), 4000); }
  };
  const advanceOnboarding = async (id: number, status: string) => {
    const d = await post(`onboardings/${id}/status`, { status });
    if (d) { setOnboardings(onboardings.map(o => o.id === id ? d : o)); setMsg(`Onboarding → ${d.status}${d.production_key ? ' (production keys issued)' : ''}`); setTimeout(() => setMsg(''), 5000); }
  };

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Step 281–282: Templates &amp; Batches — {templates.length} templates, {batches.length} batches, {cards.length} cards</h3>
          <form onSubmit={createTemplate} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={tplName} onChange={e => setTplName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={tplSlug} onChange={e => setTplSlug(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create Template</button>
          </form>
          <div className="flex gap-2 mt-2 flex-wrap text-xs">
            <input className="border rounded p-2 w-20" value={quantity} onChange={e => setQuantity(e.target.value)} title="quantity" />
            <button onClick={generateBatch} className="bg-indigo-600 text-white px-3 rounded text-xs">Generate Batch (code minting)</button>
          </div>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {batches.map((b: any) => <div key={b.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{b.batch_number}</span><span className="text-gray-500">{b.quantity} cards • {b.status}</span></div>)}
            {cards.slice(0, 6).map((c: any) => (
              <div key={c.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
                <span>{c.code} — ₦{Number(c.amount)} <span className={c.status === 'ACTIVE' ? 'text-green-600' : c.status === 'REDEEMED' ? 'text-blue-600' : 'text-gray-500'}>{c.status}</span></span>
                <span>{c.status === 'UNACTIVATED' && <button onClick={() => activate(c.id)} className="bg-black text-white px-2 rounded text-xs">Activate</button>}{c.status === 'ACTIVE' && <button onClick={() => redeem(c.id)} className="bg-green-700 text-white px-2 rounded text-xs">Redeem ₦5k</button>}</span>
              </div>
            ))}
            {cards.length === 0 && batches.length === 0 && <div className="text-gray-500">GiftCardTemplate (design/denominations) + GiftCardBatch (batch_number/quantity) + GiftCard (code WMPC-HEX, UNACTIVATED→ACTIVE→REDEEMED, lifecycle events). Lifecycle check: UNACTIVATED → ACTIVE {lc.allowed ? '✓' : `✗ ${lc.reason}`}. Balance demo: ₦10k − ₦5k used = ₦{bal.balance} (canRedeem {String(bal.canRedeem)}).</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Step 283–287: Distribution • Corporate • Security • Redemption</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Listings (marketplace) + distributions (email/sms/print/link/POS channels) + CorporateGiftCardProgram (budget/spent, rewards/incentives/client gifts) — {programs.length} programs. Security checks (velocity/geofence/activation limits) reuse Fraud Engine Step 10; redemption credits via wallet double-entry.</div>
          </div>
          <h4 className="font-semibold text-sm mt-3">Step 288–289: AI + Analytics</h4>
          <div className="text-xs mt-1 space-y-1">
            <div>Occasion <select className="border rounded p-1" value={occasion} onChange={e => setOccasion(e.target.value)}>{['birthday','wedding','holiday','corporate','thanks'].map(o => <option key={o} value={o}>{o}</option>)}</select> budget ₦{budget} past [4k,6k,8k] → recommend <b>₦{rec.amount}</b> (conf {rec.confidence}%)</div>
            <div className="text-gray-500">GiftCardAnalytics period/issued/redeemed/redemption_rate; aiRecommendAmount + analyticsSummary. Reuses Notification Center Step 152 for delivery.</div>
          </div>
          <h4 className="font-semibold text-sm mt-3">Step 290: API &amp; Ecosystem (v4.8 external gift card payments)</h4>
          <div className="flex gap-2 mt-1 flex-wrap">
            <button onClick={registerProvider} className="bg-black text-white px-2 rounded text-xs">+ Sandbox Provider</button>
            <button onClick={createOrder} className="bg-black text-white px-2 rounded text-xs">Create External Order ₦25k</button>
          </div>
          <div className="text-xs mt-2 space-y-1">
            <div>Providers: {providers.map((p: any) => p.name).join(', ') || '—'} • Orders: {orders.length} — settlement ₦25k @2% → platform <b>₦{st.toPlatform}</b>, provider <b>₦{st.toProvider}</b> via ledger category <b>{st.ledgerCategory}</b> (reuses Wallet/Ledger + Escrow settlement Section 16).</div>
            <div className="text-gray-500">Merchant onboarding, sandbox/production separation, payment states AUTHORIZED→CAPTURED→SETTLED, webhooks HMAC-verified (webhookVerify), fraud checks via Step 10 — per v4.8 merge table Step 290.</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Batch 2 — Lifecycle (282) • Generation types (281) • Security (286)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Lifecycle: <b>Draft → Generated → Activated → Scheduled → Delivered → Redeemed/Partial → Suspended/Frozen/Locked → Reloaded → Expired → Extended → Reissued → Cancelled → Archived</b> (cardLifecycle state machine + lifecycle events log)</div>
            <div>Card types: digital • physical • printable PDF • QR • barcode • NFC • virtual-wallet • corporate • employee-reward • promotional • multi-vendor • multi-currency • subscription • event • charity • cashback</div>
            <div>Security: velocity checks • device fingerprint • IP reputation • geo-risk • duplicate-redemption prevention (Fraud Step 10 reuse) — securityRiskScore BLOCK/FLAG/ALLOW</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Batch 2 — Distribution (283) • Wallet (284) • Redemption (287) • Analytics (289)</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Channels: marketplace • vendor store • corporate portal • mobile/web • POS • API • WhatsApp • email • SMS • push • PDF • QR • wallet — scheduled delivery + personalized messages + group gifting</div>
            <div>Wallet: balance inquiry • auto-apply at checkout • partial redemption • combine multiple cards • offline verification tokens (WMPC-native store value — no Apple/Google gift card or wallet engine)</div>
            <div>Analytics: redemption rate, outstanding liability, breakage, vendor/corporate performance, geo distribution — {analyticsSummary('2026-08', 100, 60).redemptionRate}% demo (analyticsSummary)</div>
          </div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Batch 2 — Step 290 v4.8: Merchant Onboarding (external gift card payment acceptance &amp; settlement)</h4>
        <div className="flex gap-2 mt-2 flex-wrap">
          <button onClick={startOnboarding} className="bg-black text-white px-3 rounded text-xs">Start Merchant Onboarding</button>
        </div>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {onboardings.map((o: any) => {
            const prog = onboardingProgress(o.status);
            const sps = sandboxProductionState(o.status, o.sandbox_key ?? null, o.production_key ?? null);
            return (
              <div key={o.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded">
                <div className="flex justify-between"><span>{o.business_name} (merchant {o.merchant_id})</span><span className={o.status === 'PRODUCTION' ? 'text-green-600' : o.status === 'REJECTED' ? 'text-red-600' : 'text-amber-600'}>{o.status} • {prog.pct}%</span></div>
                <div className="mt-1 h-1.5 bg-gray-200 rounded overflow-hidden"><div className={`h-full ${o.status === 'PRODUCTION' ? 'bg-green-500' : 'bg-amber-500'}`} style={{ width: `${prog.pct}%` }} /></div>
                <div className="text-gray-500 mt-1">Env: <b>{sps.environment}</b> — {sps.note}{o.webhook_secret ? ' • webhook HMAC secret issued' : ''} (keysRotated → {keysRotated(o.updated_at ?? null, 90).due ? 'rotation due' : `${keysRotated(o.updated_at ?? null, 90).daysLeft}d left`})</div>
                {prog.next && <button onClick={() => advanceOnboarding(o.id, prog.next!)} className="mt-1 bg-indigo-600 text-white px-2 rounded text-xs">Advance → {prog.next}</button>}
              </div>
            );
          })}
          {onboardings.length === 0 && <div className="text-gray-500">v4.8 Step 290: merchant onboarding → PENDING_DOCS → SANDBOX (test keys) → PRODUCTION (live keys + webhook secret + approval) → REJECTED. Payment states AUTHORIZED→CAPTURED→SETTLED via Wallet/Escrow ledger (settlementViaLedger), HMAC webhooks (webhookVerify), fraud checks via Fraud Engine Step 10. sandbox/production separation enforced by sandboxProductionState.</div>}
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
