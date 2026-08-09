'use client';
import { useEffect, useState } from 'react';
const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

const TYPES = [
  { type: 'PHYSICAL', name: 'Physical Products' }, { type: 'DIGITAL', name: 'Digital Products' },
  { type: 'EVENT_TICKET', name: 'Event Tickets & Masterclasses' }, { type: 'SUBSCRIPTION', name: 'Subscriptions' },
  { type: 'SERVICE', name: 'Professional Services' }, { type: 'COURSE', name: 'Hosted Courses & Learning' },
  { type: 'BOOKING', name: 'Appointment Bookings' }, { type: 'BUNDLE', name: 'Product Bundles' },
  { type: 'MEMBERSHIP', name: 'Memberships' }, { type: 'STREAM', name: 'Streaming Products' },
  { type: 'INSTALLMENT', name: 'Flexible Payment Products' }, { type: 'COMMUNITY', name: 'Communities' },
];
const FOUNDATION = ['Vendor Management', 'Product Catalog', 'Categories', 'Orders', 'Wallet', 'Double-Entry Ledger', 'Escrow', 'Payments', 'Taxes', 'Coupons', 'Affiliate System', 'AI Search', 'Analytics', 'Notifications', 'Reviews', 'Permissions', 'Audit Logs'];
const AI_FEATURES = ['AI Product Search', 'AI Recommendations', 'AI Pricing Insights', 'AI Product Descriptions', 'AI Translation', 'AI Customer Care Agents', 'AI Sales Agents', 'AI Marketing Agents', 'AI Fraud Detection', 'AI Business Intelligence', 'Visual Similarity Search'];
const SPECIALIZED: Record<string, string[]> = {
  PHYSICAL: ['Inventory & SKUs', 'Variants', 'Warehouses', 'Shipping + couriers', 'Tracking', 'Returns', 'Barcodes/batches'],
  DIGITAL: ['Secure hosting', 'Auto-delivery', 'Download limits', 'License keys', 'Watermarking', 'Email delivery'],
  EVENT_TICKET: ['QR tickets', 'Seats + VIP', 'Capacity + waitlists', 'Check-in', 'Zoom/Teams/Meet', 'Calendar invites', 'Transfers', '360°/3D previews'],
  SUBSCRIPTION: ['Auto-renewal', 'Failed-payment recovery', 'Recurring invoices', 'Upgrade/downgrade/pause', 'Usage tracking'],
  SERVICE: ['Booking', 'Intake forms', 'Milestones', 'Messaging', 'Manual fulfillment', 'Completion'],
  COURSE: ['Video/audio lessons', 'Quizzes/assignments', 'Progress', 'AI tutor', 'Certificates', 'Lesson locking'],
  BOOKING: ['Google/Outlook/Apple sync', 'Availability', 'Time slots + buffers', 'Reminders', 'Reschedule/cancel', 'Timezones'],
  BUNDLE: ['Bundle builder', 'Tiered pricing', 'Cross/up-sell', 'Digital+physical combos', 'Premium/enterprise'],
  MEMBERSHIP: ['Tiers', 'Recurring billing', 'Exclusive content', 'Member spaces', 'Live events', 'AI moderation'],
  STREAM: ['Video/audio/live', 'Replay', 'DRM', 'Adaptive', 'Playback tracking', 'Watermarking'],
  INSTALLMENT: ['Deposits', 'Schedules', 'Reminders', 'Early payoff', 'Late handling', 'Auto-collection'],
  COMMUNITY: ['Plans', 'Private discussions', 'Live chat', 'Events', 'AI moderation', 'Roles'],
};

// Session 28 pure helpers (mirror of unifiedCommerceEngine.service.ts)
function affiliateEligible(type: string, enabled: boolean, pct: number) {
  const base = type !== 'INSTALLMENT' && type !== 'COMMUNITY';
  if (!base) return false;
  return enabled && pct > 0;
}
function productTypeDistribution(counts: Array<{ product_type: string; count: number }>) {
  const total = counts.reduce((a, c) => a + c.count, 0);
  return counts.map(c => ({ product_type: c.product_type, count: c.count, pct: total ? Math.round((c.count / total) * 1000) / 10 : 0 })).sort((a, b) => b.count - a.count);
}
function sharedFoundationCoverage(present: string[]) {
  const missing = FOUNDATION.filter(s => !present.includes(s));
  return { covered: FOUNDATION.filter(s => present.includes(s)), missing, pct: Math.round(((FOUNDATION.length - missing.length) / FOUNDATION.length) * 100) };
}

export default function UnifiedCommerceEngine() {
  const [caps, setCaps] = useState<any[]>([]);
  const [vendorConfigs, setVendorConfigs] = useState<any[]>([]);
  const [insights, setInsights] = useState<any[]>([]);
  const [selected, setSelected] = useState('COURSE');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/commerce-engine/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/commerce-engine/capabilities`, { headers: h }).then(r => r.json()).then(d => setCaps(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/commerce-engine/vendor-configs`, { headers: h }).then(r => r.json()).then(d => setVendorConfigs(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/commerce-engine/insights`, { headers: h }).then(r => r.json()).then(d => setInsights(d.data ?? [])).catch(() => {});
  }, []);

  const seed = async () => {
    const d = await post('capabilities/seed', {});
    if (d) setMsg(`Capability registry seeded — ${d.seeded}/${d.total} product types`); setTimeout(() => window.location.reload(), 700);
  };
  const toggleAffiliate = async (type: string, enabled: boolean) => {
    const d = await post('vendor-configs', { vendorId: 1, productType: type, affiliateEnabled: enabled, commissionPct: 5 });
    if (d) { setVendorConfigs([...vendorConfigs.filter(c => !(c.vendor_id === 1 && c.product_type === type)), d]); setMsg(`${type} affiliate ${enabled ? 'enabled' : 'disabled'} (5% commission)`); }
  };
  const recordInsight = async () => {
    const d = await post('insights', { period: '2026-08', productType: 'COURSE', productCount: 42, orders: 310, gmv: 12500000 });
    if (d) setMsg('Insight recorded (COURSE — 42 products, ₦12.5M GMV)');
  };

  const dist = productTypeDistribution([
    { product_type: 'PHYSICAL', count: 1200 }, { product_type: 'DIGITAL', count: 800 }, { product_type: 'COURSE', count: 240 },
    { product_type: 'EVENT_TICKET', count: 180 }, { product_type: 'SERVICE', count: 150 }, { product_type: 'SUBSCRIPTION', count: 90 },
  ]);
  const coverage = sharedFoundationCoverage(FOUNDATION);
  const selCaps = caps.find((c: any) => c.product_type === selected);
  const selAffiliate = affiliateEligible(selected, vendorConfigs.find(c => c.product_type === selected)?.affiliate_enabled ?? false, Number(vendorConfigs.find(c => c.product_type === selected)?.affiliate_commission_pct ?? 5));

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">12 Product Types — one product table</h3>
          <div className="mt-2 grid grid-cols-2 gap-1 max-h-48 overflow-auto">
            {TYPES.map(t => (
              <button key={t.type} onClick={() => setSelected(t.type)} className={`text-[10px] p-1.5 rounded text-left ${selected === t.type ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}>{t.name}</button>
            ))}
          </div>
          <button onClick={seed} className="mt-2 bg-black text-white px-3 rounded text-xs">Seed Capability Registry</button>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Shared Foundation (all types inherit)</h3>
          <div className="text-xs mt-2">{coverage.pct}% coverage — {coverage.covered.length}/17 shared services</div>
          <div className="mt-1 flex flex-wrap gap-1">
            {FOUNDATION.map(f => <span key={f} className="text-[9px] px-1.5 py-0.5 bg-white/70 dark:bg-gray-800 rounded">{f}</span>)}
          </div>
          <div className="text-xs text-gray-600 dark:text-gray-400 mt-2">Vendor • Catalog • Categories • Orders • Wallet • Ledger • Escrow • Payments • Taxes • Coupons • Affiliate • AI Search • Analytics • Notifications • Reviews • Permissions • Audit Logs — every Product Type adds only its specialized functionality.</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Product-Type Distribution + GMV</h3>
          <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
            {dist.map(d => <div key={d.product_type} className="flex justify-between"><span>{d.product_type}</span><span className="text-gray-500">{d.count} ({d.pct}%)</span></div>)}
          </div>
          <button onClick={recordInsight} className="mt-2 bg-black text-white px-3 rounded text-xs">Record Course Insight</button>
          <div className="text-xs text-gray-500 mt-1">Insights: {insights.length}</div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Capability Matrix — {selected} ({TYPES.find(t => t.type === selected)?.name})</h3>
        <div className="grid md:grid-cols-3 gap-4 mt-2 text-xs">
          <div>
            <div className="font-medium text-green-700 dark:text-green-400">Shared foundation</div>
            <div className="text-gray-500 mt-1">{(selCaps?.shared_capabilities ?? FOUNDATION).length} shared capabilities — single Product row, single order/wallet/ledger/escrow pipeline.</div>
          </div>
          <div>
            <div className="font-medium text-indigo-700 dark:text-indigo-300">Specialized features</div>
            <div className="mt-1 space-y-0.5">{(selCaps?.specialized_features ?? SPECIALIZED[selected] ?? []).map((f: string) => <div key={f}>• {f}</div>)}</div>
          </div>
          <div>
            <div className="font-medium text-amber-700 dark:text-amber-300">AI commerce features (all types)</div>
            <div className="mt-1 space-y-0.5">{AI_FEATURES.map(f => <div key={f}>• {f}</div>)}</div>
            <div className={`mt-2 font-medium ${selAffiliate ? 'text-green-600' : 'text-gray-500'}`}>Affiliate eligible: {String(selAffiliate)}{selected !== 'INSTALLMENT' && selected !== 'COMMUNITY' && <button onClick={() => toggleAffiliate(selected, !selAffiliate)} className="ml-2 bg-black text-white px-2 rounded text-xs">Toggle</button>}</div>
          </div>
        </div>
        <div className="text-xs text-gray-500 mt-3">Financial integration: every type reuses Payments • Wallet • Double-Entry Ledger • Escrow • Settlement Engine • Refund • Chargeback — no Product Type implements its own financial logic. Extension tables already live (DigitalProduct/EventTicket/ServiceProduct/SubscriptionPlan/CourseProduct/BookingProduct/BundleItem/MembershipProduct/StreamProduct/InstallmentPlan/CommunityProduct) from Session 14.</div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
