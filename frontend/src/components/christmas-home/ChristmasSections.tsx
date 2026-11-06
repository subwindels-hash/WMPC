'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import SmartImage from '@/components/ui/SmartImage';
import { useDispatch } from 'react-redux';
import { addToCart } from '@/store/cartSlice';
import { formatNaira, formatPrice } from '@/lib/constants';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory, HomeLiveStream } from '@/components/marketplace-home/types';
import type { Product } from '@/types/product.types';
import ChristmasProductCard, { ChristmasProductSkeletons, ChristmasRail, FestiveImage, percentSold, productImage, productPrice } from './ChristmasProductCard';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import { DEMO_BUDGETS, DEMO_GIFT_GUIDE } from './demoData';
import { FESTIVE_TRIM } from './useChristmasHome';

/* ------------------------------------------------------------------ */
/* §19 + §20 — Live Now: Christmas shopping                            */
/* ------------------------------------------------------------------ */

function viewers(count: number) {
  return count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}K` : String(count || 0);
}

export function ChristmasLiveNow({ streams, products, loading }: { streams: HomeLiveStream[]; products: Product[]; loading: boolean }) {
  const dispatch = useDispatch();
  const live = streams.filter(stream => stream.status === 'LIVE');
  const railRef = useRef<HTMLDivElement>(null);
  const pinned = products.find(product => product.flash_sale) ?? products[0];

  return (
    <section aria-label="Live Christmas shopping" className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#3d0810] via-[#7f1020] to-[#5c0a13] p-4 text-white shadow-xl ring-1 ring-amber-300/20 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
            <span className="absolute h-full w-full animate-ping rounded-2xl bg-red-400/30 motion-reduce:animate-none" />
            <MarketplaceIcon name="play" className="relative h-5 w-5 text-amber-300" />
          </span>
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black tracking-tight sm:text-xl">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" aria-hidden="true" />LIVE NOW
            </h2>
            <p className="text-[11px] text-red-100/85">Join top sellers and shop live this Christmas!</p>
          </div>
        </div>
        <Link href="/live" className="shrink-0 rounded-xl bg-amber-300 px-4 py-2.5 text-[11px] font-black text-[#5c0a13] transition hover:bg-amber-200">View All Live →</Link>
      </div>

      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="min-w-[264px]"><div className="aspect-video animate-pulse rounded-2xl bg-white/10" /><div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-white/10" /></div>)}</div>
      ) : live.length ? (
        <div ref={railRef} className="flex snap-x gap-3 overflow-x-auto pb-1">
          {live.slice(0, 8).map(stream => (
            <Link
              key={stream.id}
              href={stream.id > 0 ? `/stream/${stream.id}` : '/live'}
              className="group relative min-w-[264px] max-w-[264px] shrink-0 snap-start overflow-hidden rounded-2xl bg-black/30 ring-1 ring-white/10 transition hover:-translate-y-1 hover:ring-amber-300/50"
            >
              <div className="relative aspect-video overflow-hidden">
                {/* fallbackSrc replaces an onError that re-assigned img.src: that never
                    beat next/image's srcset and re-fired forever if the fallback failed. */}
                <SmartImage
                  src={stream.thumbnail_url ?? ''}
                  fallbackSrc="/images/christmas-hero-tree.jpg"
                  alt=""
                  bare
                  sizes="(max-width: 640px) 80vw, 264px"
                  loading="lazy"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/20" aria-hidden="true" />
                <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-[#c1121f] px-2 py-0.5 text-[9px] font-black">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none" aria-hidden="true" />LIVE
                </span>
                <span className="absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-[9px] font-bold backdrop-blur">👁 {viewers(stream.viewer_count)} watching</span>
                <span className="absolute bottom-2 left-1/2 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full bg-white/90 text-[#c1121f] shadow-lg transition group-hover:scale-110" aria-hidden="true">
                  <MarketplaceIcon name="play" className="h-5 w-5" />
                </span>
              </div>
              <div className="p-3">
                <strong className="line-clamp-1 text-xs font-black">{stream.title}</strong>
                <span className="mt-1 flex items-center gap-1.5 text-[10px] text-red-100/85">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-300 text-[8px] font-black text-[#5c0a13]">
                    {stream.vendor?.vendor_profile?.business_name?.[0] || 'W'}
                  </span>
                  <span className="truncate">{stream.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</span>
                  <span className="text-emerald-300" title="Verified seller">✓</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl bg-white/8 py-12 text-center ring-1 ring-white/10">
          <span className="text-3xl" aria-hidden="true">📡</span>
          <p className="mt-2 text-xs font-black">No Christmas streams live right now</p>
          <Link href="/live" className="mt-1.5 inline-block text-[11px] font-black text-amber-300">See upcoming streams →</Link>
        </div>
      )}

      {/* §20 — livestream commerce: pinned live product with a live-only deal. */}
      {pinned && (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-amber-300/25 backdrop-blur">
          <span className="rounded-lg bg-amber-300 px-2.5 py-1 text-[9px] font-black text-[#5c0a13]">🔥 LIVE DEAL</span>
          <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white">
            <FestiveImage src={productImage(pinned)} alt="" sizes="48px" className="object-contain p-1" />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block truncate text-[11px] font-black">{pinned.name}</strong>
            <span className="text-[10px] text-red-100/85">Pinned by the seller · {formatNaira(productPrice(pinned))} live-only price</span>
          </span>
          <button
            onClick={() => dispatch(addToCart({ productId: pinned.id, vendorId: pinned.vendor_id, vendorName: pinned.vendor?.vendor_profile?.business_name || 'WMPC Vendor', name: pinned.name, slug: pinned.slug, price: productPrice(pinned), image: productImage(pinned), maxStock: pinned.stock }))}
            className="shrink-0 rounded-xl bg-white px-4 py-2 text-[10px] font-black text-[#c1121f] transition hover:bg-amber-50"
          >
            Add to Cart
          </button>
          <span className="flex shrink-0 items-center gap-2 text-[10px] font-bold text-red-100/80" aria-hidden="true">💬 Comment · ❤️ Like · ➕ Follow · ↗ Share</span>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §21 + §22 — Christmas flash deals                                   */
/* ------------------------------------------------------------------ */

function useDealCountdown(products: Product[]) {
  const target = useMemo(() => {
    const ends = products
      .map(product => product.flash_sale?.ends_at)
      .filter((value): value is string => Boolean(value))
      .map(value => new Date(value).getTime())
      .filter(value => value > Date.now());
    return ends.length ? Math.min(...ends) : null;
  }, [products]);
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!target) { setLeft(null); return; }
    const tick = () => setLeft(Math.max(0, target - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [target]);
  return left;
}

export function ChristmasFlashDeals({ products, loading }: { products: Product[]; loading: boolean }) {
  const dispatch = useDispatch();
  const deals = products.filter(product => product.flash_sale).slice(0, 10);
  const left = useDealCountdown(products);
  const pad = (value: number) => String(value).padStart(2, '0');

  return (
    <section aria-label="Christmas flash deals" className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#c1121f] via-[#9b0f1c] to-[#5c0a13] p-4 text-white shadow-xl ring-1 ring-amber-300/25 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-300 text-xl text-[#5c0a13] shadow" aria-hidden="true">⚡</span>
          <div>
            <h2 className="text-lg font-black tracking-tight sm:text-xl">Flash Deals</h2>
            <p className="text-[11px] text-red-100/85">Limited time offers — don&apos;t miss out!</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {left !== null && left > 0 && (
            <span role="timer" aria-label="Flash deals end in" className="rounded-xl bg-white/15 px-3 py-2 text-[11px] font-black tabular-nums ring-1 ring-white/20 backdrop-blur">
              Ends in <span className="text-amber-300">{pad(Math.floor(left / 3_600_000))}:{pad(Math.floor((left % 3_600_000) / 60_000))}:{pad(Math.floor((left % 60_000) / 1000))}</span>
            </span>
          )}
          <Link href="/products?deals=1" className="rounded-xl bg-amber-300 px-4 py-2.5 text-[11px] font-black text-[#5c0a13] transition hover:bg-amber-200">View All →</Link>
        </div>
      </div>

      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-56 min-w-[220px] animate-pulse rounded-2xl bg-white/10" />)}</div>
      ) : deals.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {deals.map(product => {
            const sold = percentSold(product);
            const discount = Number(product.price) > productPrice(product)
              ? Math.round(((Number(product.price) - productPrice(product)) / Number(product.price)) * 100) : 0;
            return (
              <article key={product.id} className="flex min-w-[210px] max-w-[210px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl bg-white text-slate-900 shadow-lg ring-1 ring-amber-300/30">
                <div className="relative aspect-square bg-gradient-to-br from-red-50 to-emerald-50">
                  <FestiveImage src={productImage(product)} alt="" sizes="210px" className="object-contain p-3" />
                  {discount > 0 && <span className="absolute left-2 top-2 rounded-md bg-[#c1121f] px-1.5 py-0.5 text-[9px] font-black text-white shadow">-{discount}%</span>}
                  <button aria-label={`Add ${product.name} to Christmas wishlist`} className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-slate-500 shadow-sm transition hover:text-[#c1121f]">
                    <MarketplaceIcon name="heart" className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-1 flex-col p-3">
                  <h3 className="line-clamp-2 min-h-8 text-[11px] font-bold leading-4">{product.name}</h3>
                  <p className="mt-1.5 text-sm font-black text-[#c1121f]">{formatNaira(productPrice(product))}</p>
                  {discount > 0 && <p className="text-[10px] text-slate-400 line-through">{formatNaira(Number(product.price))}</p>}
                  <div className="mt-2">
                    <div className="flex items-center justify-between text-[9px] font-black">
                      <span className="text-[#14532d]">{sold}% Sold</span>
                      <span className="text-slate-500">{product.flash_sale?.stock_remaining ?? product.stock} left</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-emerald-50" role="progressbar" aria-valuenow={sold} aria-valuemin={0} aria-valuemax={100} aria-label={`${sold} percent sold`}>
                      <div className="h-full rounded-full bg-gradient-to-r from-[#c1121f] to-amber-400" style={{ width: `${sold}%` }} />
                    </div>
                  </div>
                  <button
                    onClick={() => dispatch(addToCart({ productId: product.id, vendorId: product.vendor_id, vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor', name: product.name, slug: product.slug, price: productPrice(product), image: productImage(product), maxStock: product.stock }))}
                    className="mt-2.5 w-full rounded-xl bg-[#14532d] py-2 text-[10px] font-black text-white transition hover:bg-[#0b3d20]"
                  >
                    Add to Cart
                  </button>
                  <ProductReactionButtons product={product} className="mt-2" />
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-white/10 py-12 text-center ring-1 ring-white/15">
          <span className="text-3xl" aria-hidden="true">⚡</span>
          <p className="mt-2 text-xs font-black">No Christmas flash deals running right now</p>
          <p className="text-[10px] text-red-100/80">Vendors launch festive flash-sale campaigns from their dashboards.</p>
        </div>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §23 — Shop Top Categories                                           */
/* ------------------------------------------------------------------ */

export function ChristmasCategories({ categories, loading }: { categories: HomeCategory[]; loading: boolean }) {
  return (
    <section aria-label="Shop top categories" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 text-center">
        <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">Shop Top Categories</h2>
        <p className="mt-1 text-[11px] text-slate-500">Explore popular categories</p>
      </div>
      {loading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-12">{Array.from({ length: 12 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-2xl bg-red-50" />)}</div>
      ) : categories.length ? (
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 lg:grid-cols-12">
          {categories.slice(0, 12).map(category => {
            const trim = FESTIVE_TRIM[category.slug];
            return (
              <Link
                key={category.id}
                href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`}
                className="group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1.5 py-2 text-center transition hover:-translate-y-1"
              >
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red-50 via-white to-emerald-50 text-2xl shadow-sm ring-2 ring-red-100 transition group-hover:ring-[#c1121f]/45 sm:h-[4.5rem] sm:w-[4.5rem]">
                  <span aria-hidden="true">{category.icon || '🎁'}</span>
                  {trim && <span className="absolute -right-1 -top-1 text-sm drop-shadow" aria-hidden="true">{trim}</span>}
                </span>
                <span className="w-full truncate text-[10px] font-bold text-slate-700 group-hover:text-[#c1121f]">{homepageCategoryLabel(category.name)}</span>
              </Link>
            );
          })}
        </div>
      ) : (
        <p className="rounded-2xl bg-red-50/60 py-12 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §24 — Popular This Christmas                                        */
/* ------------------------------------------------------------------ */

export function PopularThisChristmas({ products, loading }: { products: Product[]; loading: boolean }) {
  const sorted = useMemo(() => [...products].sort((a, b) => Number(b.sales_count) - Number(a.sales_count)), [products]);
  return (
    <section aria-label="Popular this Christmas" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">Popular This Christmas</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Products everyone is loving right now</p>
        </div>
        <Link href="/products?sort=best-selling" className="rounded-full border border-[#14532d]/25 px-3.5 py-1.5 text-[10px] font-black text-[#14532d] transition hover:bg-emerald-50">View All →</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-72 animate-pulse rounded-2xl bg-red-50" />)}</div>
      ) : sorted.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
          {sorted.slice(0, 12).map(product => <ChristmasProductCard key={product.id} product={product} />)}
        </div>
      ) : (
        <p className="rounded-2xl bg-red-50/60 py-12 text-center text-xs text-slate-500">Festive products will appear as vendors publish their Christmas listings.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §26 — Christmas gift guide                                          */
/* ------------------------------------------------------------------ */

export function ChristmasGiftGuide() {
  return (
    <section aria-label="Christmas gift guide" className="overflow-hidden rounded-3xl border border-red-100 bg-gradient-to-br from-white via-red-50/40 to-emerald-50/40 p-4 shadow-lg sm:p-6">
      <div className="mb-4 text-center">
        <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">🎁 Christmas Gift Guide</h2>
        <p className="mt-1 text-[11px] text-slate-500">Curated collections — every category opens a hand-picked product collection.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {DEMO_GIFT_GUIDE.map(category => (
          <Link
            key={category.id}
            href={category.href}
            className={`group flex flex-col rounded-2xl bg-gradient-to-br ${category.tone} p-4 ring-1 ring-white/60 transition hover:-translate-y-1 hover:shadow-xl`}
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/85 text-xl shadow-sm transition group-hover:scale-110" aria-hidden="true">{category.emoji}</span>
            <strong className="mt-2.5 text-[12px] font-black leading-tight">
              {category.budget ? <>{category.title} {formatPrice(category.budget, 'NGN')}</> : category.title}
            </strong>
            <span className="mt-1 text-[10px] leading-4 opacity-80">{category.blurb}</span>
            <span className="mt-2.5 inline-flex items-center gap-1 text-[10px] font-black underline-offset-2 group-hover:underline">Shop now<MarketplaceIcon name="arrowRight" className="h-3 w-3" /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §27–§30 — Themed Christmas collections                              */
/* ------------------------------------------------------------------ */

export function ChristmasCollection({
  title, subtitle, icon, chips, cta, ctaHref, products, loading, tone,
}: {
  title: string; subtitle: string; icon: string; chips: Array<[string, string]>;
  cta: string; ctaHref: string; products: Product[]; loading: boolean; tone: 'green' | 'red' | 'gold';
}) {
  const palette = {
    green: 'from-[#0b3d20] via-[#14532d] to-[#0b3d20] text-emerald-50',
    red: 'from-[#7f1020] via-[#c1121f] to-[#7f1020] text-red-50',
    gold: 'from-[#7a4a10] via-[#a86a14] to-[#7a4a10] text-amber-50',
  }[tone];
  return (
    <section aria-label={title} className={`overflow-hidden rounded-3xl bg-gradient-to-r ${palette} p-4 shadow-xl ring-1 ring-amber-300/20 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-black tracking-tight sm:text-2xl"><span aria-hidden="true">{icon}</span> {title}</h2>
          <p className="mt-1 max-w-xl text-[11px] opacity-85">{subtitle}</p>
        </div>
        <Link href={ctaHref} className="shrink-0 rounded-xl bg-amber-300 px-5 py-2.5 text-[11px] font-black text-[#3d0810] transition hover:-translate-y-0.5 hover:bg-amber-200">{cta} →</Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {chips.map(([label, href]) => (
          <Link key={label} href={href} className="rounded-full bg-white/12 px-3 py-1.5 text-[10px] font-bold ring-1 ring-white/15 backdrop-blur transition hover:bg-white/22">{label}</Link>
        ))}
      </div>
      <div className="mt-4 rounded-2xl bg-white/95 p-3">
        {loading ? <ChristmasProductSkeletons count={5} /> : products.length ? (
          <div className="flex snap-x gap-3 overflow-x-auto pb-1">
            {products.slice(0, 10).map(product => <ChristmasProductCard key={product.id} product={product} variant="rail" />)}
          </div>
        ) : (
          <p className="py-10 text-center text-xs text-slate-500">Vendors are still stocking this collection — check back soon. 🎄</p>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §31 — Christmas gift cards                                          */
/* ------------------------------------------------------------------ */

export function ChristmasGiftCards() {
  return (
    <section aria-label="WMPC Christmas gift cards" className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b3d20] via-[#14532d] to-[#04170a] p-5 text-white shadow-xl ring-1 ring-amber-300/25 sm:p-8">
      <span className="pointer-events-none absolute -right-10 -top-12 text-[11rem] leading-none text-white/5" aria-hidden="true">🎁</span>
      <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-center">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-amber-300">WMPC Gift Cards</p>
          <h2 className="mt-2 text-2xl font-black leading-tight tracking-tight sm:text-3xl">🎁 Send the Gift of Choice</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-emerald-100/90">Give someone special a WMPC Gift Card this Christmas. Custom amounts, scheduled delivery, a personal festive message — redeemable across the whole marketplace.</p>
          <div className="mt-5 flex flex-wrap gap-2.5">
            <Link href="/gift-cards" className="rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-5 py-3 text-[11px] font-black text-[#3d0810] shadow-lg transition hover:-translate-y-0.5">Buy Gift Card</Link>
            <Link href="/gift-cards?action=send" className="rounded-xl bg-[#c1121f] px-5 py-3 text-[11px] font-black text-white transition hover:bg-[#9b0f1c]">Send Gift Card</Link>
            <Link href="/gift-cards?action=redeem" className="rounded-xl border-2 border-white/35 px-5 py-3 text-[11px] font-black text-white backdrop-blur transition hover:bg-white/10">Redeem Gift Card</Link>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-xs rotate-1 transition hover:rotate-0">
          <div className="flex h-44 flex-col justify-between rounded-2xl bg-gradient-to-br from-[#c1121f] via-[#9b0f1c] to-[#5c0a13] p-4 shadow-2xl ring-1 ring-amber-300/40">
            <div className="flex items-start justify-between">
              <span className="text-[9px] font-black uppercase tracking-[0.18em] text-amber-200">WMPC Christmas Gift Card</span>
              <span className="text-xl" aria-hidden="true">🎄</span>
            </div>
            <span className="text-3xl font-black text-amber-200 drop-shadow">{formatPrice(25000, 'NGN')}</span>
            <span className="text-[8px] font-bold uppercase tracking-[0.15em] text-red-100/80">Windels Marketplace Community</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §32 — Windels AI gift finder                                        */
/* ------------------------------------------------------------------ */

export function ChristmasAIGiftFinder({ products }: { products: Product[] }) {
  const [recipient, setRecipient] = useState('');
  const [budget, setBudget] = useState('100000');
  const [results, setResults] = useState<Product[] | null>(null);

  const suggestions = useMemo(() => {
    const max = Number(budget) || Infinity;
    return [...products]
      .filter(product => productPrice(product) <= max)
      .sort((a, b) => Number(b.average_rating) - Number(a.average_rating))
      .slice(0, 4);
  }, [products, budget]);

  function find(event: React.FormEvent) {
    event.preventDefault();
    setResults(suggestions);
  }

  return (
    <section aria-label="Windels AI Christmas gift finder" className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#04170a] via-[#0b3d20] to-[#3d0810] p-5 text-white shadow-xl ring-1 ring-amber-300/25 sm:p-8">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-300/15 px-3 py-1 text-[9px] font-black uppercase tracking-[0.2em] text-amber-300 ring-1 ring-amber-300/30">✨ Windels AI</span>
          <h2 className="mt-3 text-2xl font-black leading-tight tracking-tight sm:text-3xl">Let Windels AI Find the Perfect Gift</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-emerald-100/85">Tell Windels who you&apos;re shopping for and your budget. We&apos;ll help you find the perfect gift — with prices, ratings, sellers, delivery and similar options.</p>
          <form onSubmit={find} className="mt-5 space-y-2.5">
            <label className="block text-[10px] font-black uppercase tracking-widest text-amber-300/90">Who are you shopping for?
              <input value={recipient} onChange={event => setRecipient(event.target.value)} placeholder={`Find a Christmas gift for my wife under ${formatPrice(100000, 'NGN')}.`} className="mt-1.5 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-white outline-none backdrop-blur placeholder:text-emerald-200/50 focus:border-amber-300" />
            </label>
            <label className="block text-[10px] font-black uppercase tracking-widest text-amber-300/90">Budget
              <select value={budget} onChange={event => setBudget(event.target.value)} className="mt-1.5 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm text-white outline-none backdrop-blur focus:border-amber-300">
                {['10000', '25000', '50000', '100000', '250000', '1000000'].map(value => (
                  <option key={value} value={value} className="text-slate-900">Up to {formatPrice(Number(value), 'NGN')}</option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button type="submit" className="rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-6 py-3 text-[11px] font-black text-[#3d0810] shadow-lg transition hover:-translate-y-0.5">Find My Gift</button>
              <Link href={`/search?ai=1&q=${encodeURIComponent(recipient || 'christmas gift ideas')}&maxPrice=${budget}`} className="rounded-xl border-2 border-white/30 px-6 py-3 text-[11px] font-black text-white backdrop-blur transition hover:bg-white/10">Ask Windels AI</Link>
            </div>
          </form>
        </div>
        <div className="rounded-2xl bg-white/8 p-4 ring-1 ring-white/12 backdrop-blur">
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-300">🎁 AI gift recommendations</p>
          {(results ?? suggestions).length ? (
            <ul className="mt-3 space-y-2">
              {(results ?? suggestions).map(product => (
                <li key={product.id}>
                  <Link href={product.id > 0 ? `/products/${product.id}` : '/products'} className="flex items-center gap-3 rounded-xl bg-white/8 p-2.5 ring-1 ring-white/10 transition hover:bg-white/15">
                    <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-white">
                      <FestiveImage src={productImage(product)} alt="" sizes="48px" className="object-contain p-1" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-[11px] font-bold">{product.name}</strong>
                      <span className="block truncate text-[9px] text-emerald-100/70">
                        {product.vendor?.vendor_profile?.business_name || 'WMPC Vendor'} · ⭐ {Number(product.average_rating).toFixed(1)} · 🚚 2–4 days
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] font-black text-amber-300">{formatNaira(productPrice(product))}</span>
                  </Link>
                  <ProductReactionButtons product={product} className="mt-2 px-2.5" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-xl bg-white/8 py-10 text-center text-[11px] text-emerald-100/80">Set a budget and Windels AI will suggest festive gifts.</p>
          )}
          <p className="mt-3 text-[9px] text-emerald-200/60">Recommendations come from the live WMPC catalog and the `/ai-agent` native agent.</p>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §33 — Gifts for every budget                                        */
/* ------------------------------------------------------------------ */

export function ChristmasBudgets() {
  return (
    <section aria-label="Gifts for every budget" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 text-center">
        <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">Gifts For Every Budget</h2>
        <p className="mt-1 text-[11px] text-slate-500">Whatever you&apos;re spending this Christmas, there&apos;s something perfect.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {DEMO_BUDGETS.map(tier => (
          <Link
            key={tier.id}
            href={tier.href}
            className={`group relative flex min-h-28 flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br ${tier.tone} p-4 text-white shadow-lg ring-1 ring-amber-300/20 transition hover:-translate-y-1 hover:shadow-xl`}
          >
            <span className="pointer-events-none absolute -right-3 -top-4 text-5xl text-white/10" aria-hidden="true">🎁</span>
            <strong className="relative text-sm font-black leading-tight">
              {tier.max !== null ? `Under ${formatPrice(tier.max, 'NGN')}` : (tier.label ?? 'Luxury Gifts')}
            </strong>
            <span className="relative mt-1 text-[10px] leading-4 text-white/80">{tier.blurb}</span>
            <span className="relative mt-2 inline-flex items-center gap-1 text-[10px] font-black text-amber-200 underline-offset-2 group-hover:underline">Shop<MarketplaceIcon name="arrowRight" className="h-3 w-3" /></span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export { ChristmasRail };
