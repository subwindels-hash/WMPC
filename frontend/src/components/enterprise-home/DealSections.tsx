'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/types/product.types';
import { formatNaira } from '@/lib/constants';
import { EnterpriseProductCard, ProductSkeletons, productImage, productPrice } from './ProductRails';
import SmartImage from '@/components/ui/SmartImage';

export function dealEndsAt(products: Product[]): string | null {
  const ends = products
    .map(product => product.flash_sale?.ends_at)
    .filter((value): value is string => Boolean(value))
    .map(value => new Date(value).getTime())
    .filter(value => value > Date.now());
  return ends.length ? new Date(Math.min(...ends)).toISOString() : null;
}

export function useCountdown(target: string | null) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!target) { setLeft(null); return; }
    const tick = () => setLeft(Math.max(0, new Date(target).getTime() - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [target]);
  return left;
}

function CountdownDigits({ left }: { left: number }) {
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(left / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  const seconds = Math.floor((left % 60_000) / 1000);
  return (
    <span className="flex items-center gap-1" role="timer" aria-label="Flash sale ends in">
      {[[hours, 'H'], [minutes, 'M'], [seconds, 'S']].map(([value, unit], index) => (
        <span key={unit as string} className="flex items-center gap-1">
          {index > 0 && <span className="font-black text-[#374151]">:</span>}
          <span className="flex min-w-9 flex-col items-center rounded-lg bg-white/75 px-1.5 py-1 ring-1 ring-slate-400/60 backdrop-blur">
            <b className="text-sm font-black text-[#1F2937] tabular-nums">{pad(value as number)}</b>
            <span className="text-[7px] font-bold uppercase tracking-wider text-[#4B5563]">{unit}</span>
          </span>
        </span>
      ))}
    </span>
  );
}

export function FlashSale({ products, loading }: { products: Product[]; loading: boolean }) {
  const deals = products.filter(product => product.flash_sale).slice(0, 10);
  const endsAt = dealEndsAt(products);
  const left = useCountdown(endsAt);
  return (
    <section aria-label="Flash sale" className="overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-4 text-[#1F2937] shadow-lg sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/75 text-xl ring-1 ring-slate-400/60 backdrop-blur">⚡</span>
          <div>
            <h2 className="text-lg font-black tracking-tight">FLASH SALE</h2>
            <p className="text-[10px] text-[#4B5563]">Limited-time prices from flash-sale campaigns</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {left !== null && left > 0 && <CountdownDigits left={left} />}
          <Link href="/products?deals=1" className="rounded-xl bg-[#232F3E] px-4 py-2.5 text-[11px] font-extrabold text-white transition hover:bg-[#37475A]">View All Deals</Link>
        </div>
      </div>
      {loading ? <ProductSkeletons count={5} /> : deals.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{deals.map(product => <EnterpriseProductCard key={product.id} product={product} badge={product.flash_sale && Number(product.price) > productPrice(product) ? `SAVE ${Math.round(((Number(product.price) - productPrice(product)) / Number(product.price)) * 100)}%` : 'DEAL'} />)}</div>
      ) : (
        <div className="rounded-xl bg-white/75 py-12 text-center ring-1 ring-slate-400/60"><span className="text-3xl">⚡</span><p className="mt-2 text-xs font-bold">No active flash sales right now</p><p className="text-[10px] text-[#4B5563]">Vendors can launch flash-sale campaigns from their dashboard.</p></div>
      )}
    </section>
  );
}

function DealCard({ product }: { product: Product }) {
  const current = productPrice(product);
  const original = Number(product.price);
  const save = original > current ? Math.round(((original - current) / original) * 100) : 0;
  const remaining = product.flash_sale?.stock_remaining;
  return (
    <Link href={product.id > 0 ? `/products/${product.id}` : '/products'} className="group flex gap-3 rounded-xl border border-slate-200 bg-white p-3 transition hover:-translate-y-0.5 hover:border-rose-300 hover:shadow-lg">
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-50">
        {productImage(product) ? <SmartImage src={productImage(product)!} alt="" className="h-full w-full object-contain p-2 transition group-hover:scale-105" loading="lazy" /> : <span className="flex h-full items-center justify-center text-3xl">🛍️</span>}
        {save > 0 && <span className="absolute left-1 top-1 rounded bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white">SAVE {save}%</span>}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-xs font-bold leading-4 text-slate-900 group-hover:text-primary-700">{product.name}</h3>
        <p className="mt-1 flex items-center gap-1 text-[9px]"><span className="flex text-amber-400">★★★★★</span><b>{Number(product.average_rating).toFixed(1)}</b><span className="text-slate-400">({product.rating_count})</span></p>
        <p className="mt-1.5 text-sm font-extrabold text-rose-600">{formatNaira(current)}</p>
        {save > 0 && <p className="text-[10px] text-slate-400 line-through">{formatNaira(original)}</p>}
        <p className="mt-1 text-[9px] font-bold text-slate-500">{remaining != null ? `Only ${remaining} left` : 'In stock'} · {product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</p>
        <div className="mt-2 flex gap-2">
          <Link href={`/products/${product.id}`} className="flex-1 rounded-lg bg-primary-700 py-1.5 text-center text-[9px] font-extrabold text-white hover:bg-primary-900" onClick={event => event.stopPropagation()}>Add to Cart</Link>
          <Link href={`/products/${product.id}`} className="flex-1 rounded-lg border border-primary-200 py-1.5 text-center text-[9px] font-extrabold text-primary-700 hover:bg-[#E5E7EB]" onClick={event => event.stopPropagation()}>Buy Now</Link>
        </div>
      </div>
    </Link>
  );
}

export function TodaysDeals({ products, loading }: { products: Product[]; loading: boolean }) {
  const deals = products.filter(product => product.flash_sale || Number(product.display_price ?? 0) < Number(product.price)).slice(0, 8);
  const fallback = products.slice(0, 8);
  const list = deals.length ? deals : fallback;
  return (
    <section aria-label="Today's deals" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><span aria-hidden="true">🔥</span>Today&apos;s Deals</h2>
        <Link href="/products?deals=1" className="rounded-full border border-rose-200 px-3 py-1.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-50">View All Deals</Link>
      </div>
      {loading ? <ProductSkeletons count={4} /> : list.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{list.slice(0, 8).map(product => <DealCard key={product.id} product={product} />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Deals will appear when vendors launch discount campaigns.</div>}
    </section>
  );
}

export function TrendingNow({ products, searches, loading }: { products: Product[]; searches: string[]; loading: boolean }) {
  const trending = [...products].sort((a, b) => Number(b.sales_count) - Number(a.sales_count)).slice(0, 10);
  return (
    <section aria-label="Trending now" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><span aria-hidden="true">🔥</span>Trending Now</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Ranked by views, purchases, wishlists and livestream activity.</p>
        </div>
        <Link href="/products?sort=trending" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">See More</Link>
      </div>
      {searches.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Trending searches</span>
          {searches.slice(0, 6).map(search => (
            <Link key={search} href={`/search?q=${encodeURIComponent(search)}`} className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600 transition hover:bg-[#E5E7EB] hover:text-primary-800">{search}</Link>
          ))}
        </div>
      )}
      {loading ? <ProductSkeletons count={5} /> : trending.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{trending.map((product, index) => <EnterpriseProductCard key={product.id} product={product} rank={index + 1} badge={index < 3 ? '🔥 Trending' : undefined} />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Trending products will appear as shoppers interact with the marketplace.</div>}
    </section>
  );
}
