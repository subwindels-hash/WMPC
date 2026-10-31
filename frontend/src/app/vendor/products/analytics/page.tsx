'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { vendorProductsApi } from '@/lib/vendorProducts';
import { formatMoneyDisplay } from '@/components/marketplace/formatMoney';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

type Analytics = {
  totals: { views: number; addToCart: number; purchases: number; revenue: number; unitsSold: number };
  products: Array<{ productId: number; name: string; views: number; addToCart: number; purchases: number; revenue: number; unitsSold: number; conversionRate: number; rating: string | number; ratingCount: number }>;
  dailyViews: Array<{ date: string; count: number }>;
};

export default function ProductAnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const from = new Date(Date.now() - days * 86400_000).toISOString();
      setData(await vendorProductsApi.analytics({ from }));
    } catch { setError('Analytics could not be loaded.'); }
  }, [days]);
  useEffect(() => { load(); }, [load]);

  const maxDaily = Math.max(1, ...(data?.dailyViews.map((d) => d.count) ?? [1]));
  const conversion = data && data.totals.views > 0 ? ((data.totals.purchases / data.totals.views) * 100).toFixed(2) : '0.00';

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">Product Analytics</h1>
          <p className="mt-1 text-xs text-slate-500">Your products only — views, carts, purchases, revenue and conversion from live marketplace data.</p>
        </div>
        <select className="rounded-md border border-slate-300 px-2 py-2 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Date range">
          <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option>
        </select>
      </header>
      <ProductManagerNav />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
      {!data ? <p className="text-sm text-slate-500">Loading analytics…</p> : (
        <>
          <section aria-label="Totals" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {[
              ['Product views', data.totals.views.toLocaleString()], ['Add to cart', data.totals.addToCart.toLocaleString()],
              ['Purchases', data.totals.purchases.toLocaleString()], ['Units sold (period orders)', data.totals.unitsSold.toLocaleString()],
              ['Revenue', formatMoneyDisplay(data.totals.revenue)], ['Conversion', `${conversion}%`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm">
                <p className="truncate text-lg font-black">{v}</p><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{k}</p>
              </div>
            ))}
          </section>

          <section aria-label="Daily product views" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-black">Daily views (recorded product visits)</h2>
            {data.dailyViews.length ? (
              <div className="mt-3 flex h-36 items-end gap-1 overflow-x-auto" role="img" aria-label={`Views chart, peak ${maxDaily} per day`}>
                {data.dailyViews.map((d) => (
                  <div key={d.date} className="flex min-w-3 flex-col items-center gap-1" title={`${d.date}: ${d.count} views`}>
                    <div className="w-3 rounded-t bg-[#c54300]" style={{ height: `${Math.max(4, (d.count / maxDaily) * 110)}px` }} />
                    <span className="text-[8px] text-slate-400 [writing-mode:vertical-rl]">{d.date.slice(5)}</span>
                  </div>
                ))}
              </div>
            ) : <p className="mt-2 text-xs text-slate-500">No recorded visits in this period yet. Views appear here as shoppers open your product pages.</p>}
          </section>

          <section aria-label="Per product performance" className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wide text-slate-500">
                <tr>{['Product', 'Views', 'Add to cart', 'Purchases', 'Conversion', 'Units', 'Revenue', 'Rating'].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
              </thead>
              <tbody>
                {data.products.map((p) => (
                  <tr key={p.productId} className="border-t border-slate-100">
                    <td className="px-3 py-2"><Link href={`/vendor/products/${p.productId}/edit`} className="font-bold hover:text-[#c54300]">{p.name}</Link></td>
                    <td className="px-3 py-2">{p.views.toLocaleString()}</td>
                    <td className="px-3 py-2">{p.addToCart.toLocaleString()}</td>
                    <td className="px-3 py-2">{p.purchases.toLocaleString()}</td>
                    <td className="px-3 py-2">{p.conversionRate}%</td>
                    <td className="px-3 py-2">{p.unitsSold.toLocaleString()}</td>
                    <td className="px-3 py-2">{formatMoneyDisplay(p.revenue)}</td>
                    <td className="px-3 py-2">★ {p.rating} ({p.ratingCount})</td>
                  </tr>
                ))}
                {!data.products.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-slate-500">Publish a product to start collecting analytics.</td></tr>}
              </tbody>
            </table>
          </section>
          <p className="text-[11px] text-slate-500">Returns and refunds are managed in Orders; wishlist and rating trends appear per-product above as shoppers interact. Compare products by sorting on conversion — high views with low conversion usually means price or photo improvements will help most.</p>
        </>
      )}
    </div>
  );
}
