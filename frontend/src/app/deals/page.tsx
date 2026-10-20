'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';

interface Deal { id: number; name?: string; title?: string; price?: number; discount_price?: number }

export default function DealsPage() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get('/flash-sales').then((r) => {
      const data = r.data?.data;
      if (Array.isArray(data)) setDeals(data);
    }).catch(() => undefined).finally(() => setLoading(false));
  }, []);

  return (
    <main className="bg-slate-50 text-slate-900">
      <section className="border-b border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_52%,#A8B0BA_100%)] text-[#1F2937]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-[#374151]">⚡ Deals & flash sales</p>
          <h1 className="mt-3 text-3xl font-black sm:text-4xl">Today&apos;s best deals, worldwide</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#4B5563]">Verified vendors, real discounts, buyer protection on every order. Prices in ₦ — multi-currency shown at checkout.</p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        {loading ? <p className="text-sm text-slate-500">Loading live deals…</p>
          : deals.length === 0 ? (
            <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
              <div className="text-4xl">⚡</div>
              <h2 className="mt-3 font-extrabold">New flash sales are being prepared</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">Meanwhile, thousands of discounted products are live in the main catalogue.</p>
              <Link href="/products" className="mt-4 inline-block rounded-lg bg-primary-700 px-5 py-2.5 text-sm font-bold text-white">Shop all products</Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {deals.map((d) => (
                <Link key={d.id} href="/products" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 hover:ring-rose-300">
                  <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black text-white">FLASH SALE</span>
                  <h2 className="mt-3 line-clamp-2 text-sm font-bold">{d.name ?? d.title ?? 'Flash deal'}</h2>
                  {d.price != null && <p className="mt-2 text-sm font-extrabold text-rose-600">{formatNaira(Number(d.discount_price ?? d.price))}</p>}
                </Link>
              ))}
            </div>
          )}
      </div>
    </main>
  );
}
