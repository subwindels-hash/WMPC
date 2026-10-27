'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/types/product.types';
import { formatNaira } from '@/lib/constants';
import { EnterpriseProductCard, ProductSkeletons, RecommendedSection, productImage, productPrice } from '@/components/enterprise-home/ProductRails';
import { useCountdown } from '@/components/enterprise-home/DealSections';
import { dealEndsAt } from '@/components/enterprise-home/DealSections';
import type { SimpleProduct } from './types';
import SmartImage from '@/components/ui/SmartImage';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';

export function FlashDeals({ products, loading }: { products: Product[]; loading: boolean }) {
  const deals = products.filter(product => product.flash_sale).slice(0, 10);
  const endsAt = dealEndsAt(products);
  const left = useCountdown(endsAt);
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = left !== null ? Math.floor(left / 3_600_000) : 0;
  const minutes = left !== null ? Math.floor((left % 3_600_000) / 60_000) : 0;
  const seconds = left !== null ? Math.floor((left % 60_000) / 1000) : 0;
  return (
    <section aria-label="Flash sale" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 text-lg text-white shadow">⚡</span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Flash Sale <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide text-rose-600">Limited Time</span></h2>
            {left !== null && left > 0 ? (
              <p className="mt-0.5 flex items-center gap-1 text-[10px] font-bold text-slate-600" role="timer" aria-label="Flash sale ends in">
                Ends in <span className="tabular-nums text-rose-600">{pad(hours)}:{pad(minutes)}:{pad(seconds)}</span>
              </p>
            ) : <p className="mt-0.5 text-[10px] text-slate-500">Hurry — prices valid while stocks last.</p>}
          </div>
        </div>
        <Link href="/products?deals=1" className="shrink-0 rounded-full border border-rose-200 px-3 py-1.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-50">View All Deals</Link>
      </div>
      {loading ? <ProductSkeletons count={5} /> : deals.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {deals.map(product => {
            const total = Number(product.price) || 1;
            const remaining = product.flash_sale?.stock_remaining ?? Number(product.stock);
            const claimed = Math.max(0, Math.min(1, 1 - remaining / Math.max(1, total)));
            const save = Number(product.price) > productPrice(product) ? Math.round(((Number(product.price) - productPrice(product)) / Number(product.price)) * 100) : 0;
            return (
              <div key={product.id} className="min-w-[240px] shrink-0 snap-start rounded-xl border border-[#A8B0BA] bg-[#E5E7EB]/70 p-3">
                <div className="flex gap-3">
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-white">
                    {productImage(product) ? <SmartImage src={productImage(product)!} alt="" className="h-full w-full object-contain p-1.5" loading="lazy" /> : <span className="flex h-full items-center justify-center text-2xl">🛍️</span>}
                    {save > 0 && <span className="absolute left-0.5 top-0.5 rounded bg-rose-600 px-1 py-0.5 text-[7px] font-black text-white">-{save}%</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-[11px] font-bold leading-4 text-slate-900">{product.name}</h3>
                    <p className="mt-1 text-sm font-extrabold text-rose-600">{formatNaira(productPrice(product))}</p>
                    {save > 0 && <p className="text-[9px] text-slate-400 line-through">{formatNaira(Number(product.price))}</p>}
                  </div>
                </div>
                <div className="mt-2.5">
                  <div className="flex items-center justify-between text-[9px] font-semibold">
                    <span className="text-slate-500">{remaining} left</span>
                    <span className="text-rose-600">{Math.round(claimed * 100)}% claimed</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white">
                    <div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all" style={{ width: `${Math.max(4, claimed * 100)}%` }} />
                  </div>
                  <ProductReactionButtons product={product} className="mt-2" />
                  <Link href={product.id > 0 ? `/products/${product.id}` : '/products'} className="mt-2.5 block rounded-lg bg-primary-700 py-2 text-center text-[10px] font-extrabold text-white transition hover:bg-primary-900">Add to Cart</Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : <div className="rounded-xl bg-[#E5E7EB] py-12 text-center"><span className="text-3xl">⚡</span><p className="mt-2 text-xs font-bold text-slate-700">No active flash sales right now</p><p className="text-[10px] text-slate-500">Vendors launch flash-sale campaigns from their dashboards.</p></div>}
    </section>
  );
}

export function CommerceBestSellers({ products, loading }: { products: Product[]; loading: boolean }) {
  const sorted = [...products].sort((a, b) => Number(b.sales_count) - Number(a.sales_count));
  return (
    <section aria-label="Best sellers" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🏆 Best Sellers</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">The most purchased products on WMPC, ranked by sales and ratings.</p>
        </div>
        <Link href="/products?sort=best-selling" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">See More</Link>
      </div>
      {loading ? <ProductSkeletons count={6} /> : sorted.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{sorted.slice(0, 10).map((product, index) => <EnterpriseProductCard key={product.id} product={product} rank={index + 1} />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Best sellers will appear as orders are completed.</div>}
    </section>
  );
}

const NEW_ARRIVAL_FILTERS = ['All', 'Electronics', 'Fashion', 'Home', 'Beauty', 'Food', 'Services', 'Digital'] as const;

export function CommerceNewArrivals({ products, loading }: { products: Product[]; loading: boolean }) {
  const [filter, setFilter] = useState<(typeof NEW_ARRIVAL_FILTERS)[number]>('All');
  const sorted = [...products].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const filtered = filter === 'All' ? sorted : sorted.filter(product => {
    const type = String(product.product_type || '').toUpperCase();
    const name = product.name.toLowerCase();
    if (filter === 'Electronics') return name.includes('phone') || name.includes('laptop') || name.includes('watch') || name.includes('speaker') || name.includes('earbud') || name.includes('camera');
    if (filter === 'Fashion') return name.includes('bag') || name.includes('dress') || name.includes('fashion');
    if (filter === 'Home') return name.includes('home') || name.includes('furniture') || name.includes('kitchen');
    if (filter === 'Beauty') return name.includes('beauty') || name.includes('skin');
    if (filter === 'Food') return type === 'FOOD';
    if (filter === 'Services') return type === 'SERVICE' || type === 'BOOKING';
    if (filter === 'Digital') return type === 'DIGITAL';
    return true;
  });
  return (
    <section aria-label="New arrivals" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🆕 New Arrivals</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Freshly listed products from verified sellers.</p>
        </div>
        <Link href="/products?sort=newest" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">View All</Link>
      </div>
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-0.5">
        {NEW_ARRIVAL_FILTERS.map(item => (
          <button key={item} onClick={() => setFilter(item)} aria-pressed={filter === item} className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-bold transition ${filter === item ? 'bg-primary-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-[#E5E7EB] hover:text-primary-800'}`}>{item}</button>
        ))}
      </div>
      {loading ? <ProductSkeletons count={6} /> : filtered.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{filtered.slice(0, 10).map(product => <EnterpriseProductCard key={product.id} product={product} badge="NEW" />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">No {filter === 'All' ? '' : `${filter.toLowerCase()} `}new arrivals yet.</div>}
    </section>
  );
}

export function CommerceTrending({ products, searches, loading }: { products: Product[]; searches: string[]; loading: boolean }) {
  const trending = [...products].sort((a, b) => Number(b.sales_count) - Number(a.sales_count)).slice(0, 10);
  return (
    <section aria-label="Trending now" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🔥 Trending Now</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Products gaining popularity from views, buys and wishlists.</p>
        </div>
        <Link href="/products?sort=trending" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">See More</Link>
      </div>
      {searches.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">Popular searches</span>
          {searches.slice(0, 6).map(search => (
            <Link key={search} href={`/search?q=${encodeURIComponent(search)}`} className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600 transition hover:bg-[#E5E7EB] hover:text-primary-800">{search}</Link>
          ))}
        </div>
      )}
      {loading ? <ProductSkeletons count={6} /> : trending.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{trending.map((product, index) => <EnterpriseProductCard key={product.id} product={product} badge={index < 3 ? '🔥 Trending' : undefined} />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Trending products will appear as shoppers interact with the marketplace.</div>}
    </section>
  );
}

function SimpleProductCard({ item, cta }: { item: SimpleProduct; cta: string }) {
  return (
    <article className="group min-w-[168px] snap-start overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg">
      <Link href={item.live ? `/products/${item.id}` : '/products'} className="block">
      <div className="relative aspect-square overflow-hidden bg-slate-50">
        {item.image ? <SmartImage src={item.image} alt="" className="h-full w-full object-contain p-4 transition group-hover:scale-105" loading="lazy" /> : <span className="flex h-full items-center justify-center text-4xl">🛍️</span>}
      </div>
      <div className="p-3">
        <h3 className="line-clamp-2 min-h-8 text-[11px] font-semibold leading-4 text-slate-900 group-hover:text-primary-700">{item.name}</h3>
        <p className="mt-1 text-xs font-extrabold text-primary-700">{formatNaira(Number(item.price))}</p>
        <span className="mt-2 block rounded-lg bg-primary-700 py-1.5 text-center text-[10px] font-extrabold text-white transition group-hover:bg-primary-900">{cta}</span>
      </div>
      </Link>
      {item.live && <ProductReactionButtons product={item} className="mx-3 mb-3" />}
    </article>
  );
}

export function ContinueShopping({ items, loading }: { items: SimpleProduct[]; loading: boolean }) {
  if (loading) return null;
  if (!items.length) return null;
  return (
    <section aria-label="Continue shopping" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Continue Shopping</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Pick up where you left off.</p>
        </div>
        <Link href="/products" className="text-[10px] font-bold text-primary-700">View All</Link>
      </div>
      <div className="flex snap-x gap-3 overflow-x-auto pb-1">{items.slice(0, 8).map(item => <SimpleProductCard key={item.id} item={item} cta="View Product" />)}</div>
    </section>
  );
}

export function BuyAgain({ items, loading }: { items: SimpleProduct[]; loading: boolean }) {
  if (loading) return null;
  if (!items.length) return null;
  return (
    <section aria-label="Buy again" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Buy Again</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Your frequently purchased items, one tap away.</p>
        </div>
        <Link href="/orders" className="text-[10px] font-bold text-primary-700">Order History</Link>
      </div>
      <div className="flex snap-x gap-3 overflow-x-auto pb-1">{items.slice(0, 8).map(item => <SimpleProductCard key={item.id} item={item} cta="Buy Again" />)}</div>
    </section>
  );
}

export { RecommendedSection };
