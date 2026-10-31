'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { vendorProductsApi, type VendorProductRow } from '@/lib/vendorProducts';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

type PromoRequest = { id: number; kind: string; status: string; note: string | null; decision_note: string | null; created_at: string; product?: { name: string } };

export default function ProductPromotionsPage() {
  const [products, setProducts] = useState<VendorProductRow[]>([]);
  const [requests, setRequests] = useState<PromoRequest[]>([]);
  const [form, setForm] = useState({ productId: '', kind: 'FEATURED', note: '' });
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [list, promos] = await Promise.all([
        vendorProductsApi.list({ status: 'ALL', limit: 100, page: 1 }),
        vendorProductsApi.promotions(),
      ]);
      setProducts(list.items); setRequests(promos as PromoRequest[]);
    } catch { setError('Promotions could not be loaded.'); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function submit() {
    try {
      await vendorProductsApi.createPromotion({ productId: Number(form.productId), kind: form.kind, note: form.note || undefined });
      toast.success('Request sent to the marketplace team');
      setForm({ productId: '', kind: 'FEATURED', note: '' }); load();
    } catch (e) { toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Request failed'); }
  }

  const field = 'mt-1 block w-full min-w-0 rounded-md border border-slate-300 px-2 py-2 text-sm';
  const primary = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold bg-[#c54300] text-white hover:bg-[#a53600] disabled:opacity-50';
  return (
    <div className="mx-auto max-w-6xl min-w-0 space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900">Pricing & Promotions</h1>
        <p className="mt-1 text-xs text-slate-500">Promotional pricing is set per product (sale price, tiers, campaign dates in the editor). Use this page to request featured placement, flash-sale inclusion or sponsored promotion.</p>
      </header>
      <ProductManagerNav />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        {[
          ['⚡ Flash sales', 'Time-boxed discounts with stock caps.', '/vendor/flash-sales'],
          ['🎟️ Coupons', 'Discount codes buyers apply at checkout.', '/vendor/coupons'],
          ['📣 Campaigns & affiliate', 'Marketplace campaigns and affiliate rates.', '/vendor/promotions'],
        ].map(([t, d, href]) => (
          <Link key={href + t} href={href} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm hover:border-[#c54300]">
            <p className="text-sm font-black">{t}</p><p className="mt-1 text-xs text-slate-500">{d}</p>
            <span className="mt-2 inline-block text-[11px] font-black text-[#c54300]">Open →</span>
          </Link>
        ))}
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <section aria-label="Request promotion" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Request merchandising</h2>
          <div className="mt-3 grid gap-2">
            <label className="text-xs font-semibold">Product
              <select className={field} value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })}>
                <option value="">— choose product —</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.status})</option>)}
              </select>
            </label>
            <label className="text-xs font-semibold">Promotion type
              <select className={field} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="FEATURED">⭐ Featured product</option>
                <option value="FLASH_SALE">⚡ Flash-sale application</option>
                <option value="SPONSORED">📣 Sponsored placement</option>
              </select>
            </label>
            <label className="text-xs font-semibold">Note for the marketplace team
              <textarea className={field} rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Campaign dates, discount offered, stock available…" />
            </label>
            <button className={primary} disabled={!form.productId} onClick={submit}>Send request</button>
            <p className="text-[11px] text-slate-500">Approved “Featured” requests take effect immediately. Flash-sale and sponsored approvals are fulfilled in the existing flash-sale and advertising systems — you will be notified of the decision.</p>
          </div>
        </section>

        <section aria-label="My requests" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">My requests</h2>
          <ul className="mt-2 space-y-2 text-xs">
            {requests.map((r) => (
              <li key={r.id} className="rounded-lg bg-slate-50 px-3 py-2">
                <div className="flex flex-wrap gap-2"><strong>{r.kind}</strong><span className="font-black">{r.status}</span><span className="text-slate-400">{new Date(r.created_at).toLocaleDateString()}</span></div>
                <p className="mt-0.5">{r.product?.name}</p>
                {r.decision_note && <p className="text-slate-500">Decision: {r.decision_note}</p>}
              </li>
            ))}
            {!requests.length && <li className="text-slate-500">No requests yet.</li>}
          </ul>
          <h3 className="mt-4 text-sm font-black">Cross-sell & bundles</h3>
          <p className="mt-1 text-xs text-slate-500">
            Related products and “frequently bought together” are generated automatically from category and order data.
            To sell items together deliberately, <Link href="/vendor/products/new?kind=bundle" className="font-bold text-[#c54300] underline">create a bundle product</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
