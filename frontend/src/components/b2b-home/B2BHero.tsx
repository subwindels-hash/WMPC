'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import type { B2BHeroConfig } from './types';

interface Slide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  image: string;
}

const DEFAULT_SLIDES: Slide[] = [
  { eyebrow: 'BIG MARKETPLACE DEALS', heading: 'Save more on products from verified WMPC vendors.', description: 'Buy, sell and source globally — wholesale, retail, live shopping and AI search in one marketplace community.', ctaText: 'Shop Now', ctaUrl: '/products', image: '/images/b2b-hero-deals.jpg' },
  { eyebrow: 'LIVE SHOPPING', heading: 'Watch. Ask. Buy Live.', description: 'Join vendor and creator streams, ask questions in chat and buy while you watch.', ctaText: 'Watch Live', ctaUrl: '/live', image: '/images/b2b-hero-live.jpg' },
  { eyebrow: 'GLOBAL SOURCING', heading: 'Source from verified suppliers.', description: 'Wholesale, manufacturers and RFQ matching across Africa and global markets.', ctaText: 'Explore Sourcing', ctaUrl: '/products?wholesale=1', image: '/images/b2b-hero-sourcing.jpg' },
];

function slideIsLive(slide: Slide & { active?: boolean; startAt?: string; endAt?: string }): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

function toSlides(config?: B2BHeroConfig): Slide[] {
  if (Array.isArray(config?.slides) && config.slides.length) {
    const slides = config.slides
      .map((item: any): Slide => ({ eyebrow: item.eyebrow || 'BIG MARKETPLACE DEALS', heading: item.heading || 'Save more on products from verified WMPC vendors.', description: item.description || '', ctaText: item.ctaText || 'Shop Now', ctaUrl: item.ctaUrl || '/products', image: item.image || '/images/b2b-hero-deals.jpg' }))
      .filter(slideIsLive);
    if (slides.length) return slides;
  }
  if (config?.heading) {
    return [{ eyebrow: config.eyebrow || 'BIG MARKETPLACE DEALS', heading: config.heading, description: config.description || '', ctaText: config.ctaText || 'Shop Now', ctaUrl: config.ctaUrl || '/products', image: config.image || '/images/b2b-hero-deals.jpg' }, ...DEFAULT_SLIDES.slice(1)];
  }
  return DEFAULT_SLIDES;
}

function HeroSkeleton() {
  return <section aria-label="Loading promotions" className="relative h-[220px] overflow-hidden rounded-2xl bg-slate-100 sm:h-[300px] lg:h-[340px]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-white to-slate-200" /></section>;
}

export function B2BHero({ config, loading = false }: { config?: B2BHeroConfig; loading?: boolean }) {
  const slides = useMemo(() => toSlides(config), [config]);
  const [index, setIndex] = useState(0);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    setIndex(0);
    if (slides.length <= 1) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % slides.length), 7000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (loading) return <HeroSkeleton />;
  const slide = slides[index];

  function onTouchStart(event: React.TouchEvent) { touchStart.current = event.touches[0].clientX; }
  function onTouchEnd(event: React.TouchEvent) {
    if (touchStart.current === null) return;
    const delta = event.changedTouches[0].clientX - touchStart.current;
    if (Math.abs(delta) > 48) setIndex(value => (value + (delta < 0 ? 1 : -1) + slides.length) % slides.length);
    touchStart.current = null;
  }

  return (
    <section className="relative overflow-hidden rounded-2xl bg-slate-950 shadow-lg" aria-roledescription="carousel" aria-label="Marketplace campaigns" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <Image src={slide.image} alt={`${slide.heading} — WMPC marketplace promotion`} fill priority sizes="(max-width: 1024px) 100vw, 94vw" className="object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/45 to-transparent" />
      <div className="relative z-10 flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-12 lg:px-14" style={{ minHeight: '220px' }}>
        <div className="max-w-lg">
          <p className="text-[10px] font-black uppercase tracking-[0.25em] text-primary-300">{slide.eyebrow}</p>
          <h1 className="mt-2 text-xl font-black leading-[1.08] tracking-tight text-white sm:text-3xl lg:text-4xl">{slide.heading}</h1>
          <p className="mt-3 hidden max-w-md text-xs leading-5 text-slate-200 sm:block">{slide.description}</p>
          <Link href={slide.ctaUrl} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-xs font-extrabold text-slate-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-primary-50">{slide.ctaText}<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
        </div>
      </div>
      <div className="absolute right-3 top-3 z-20 flex gap-1.5">
        <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} aria-label="Previous campaign" className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
        <button onClick={() => setIndex(value => (value + 1) % slides.length)} aria-label="Next campaign" className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
      </div>
      <div className="absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 gap-2">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-primary-400' : 'w-1.5 bg-white/50'}`} />)}</div>
    </section>
  );
}

const QUICK_LINKS: Array<[string, string, string]> = [
  ['⚡', 'Flash Deals', '/products?deals=1'], ['💎', 'Top Deals', '/products?deals=1'], ['🆕', 'New Arrivals', '/products?sort=newest'],
  ['🏆', 'Best Sellers', '/products?sort=best-selling'], ['🔥', 'Trending', '/products?sort=trending'], ['📍', 'Local Sellers', '/store'],
  ['✓', 'Verified Vendors', '/store'], ['🔴', 'Livestream Shopping', '/live'], ['📦', 'Wholesale', '/products?wholesale=1'],
  ['🚚', 'Dropshipping', '/b2b'], ['🛠️', 'Custom Products', '/b2b'], ['🛎️', 'Services', '/services'],
];

export function QuickLinks() {
  return (
    <section aria-label="Quick marketplace links" className="rounded-xl border border-slate-200 bg-white px-2 py-3 shadow-sm">
      <div className="grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-12">
        {QUICK_LINKS.map(([icon, label, href]) => (
          <Link key={label} href={href} className="group flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center transition hover:bg-primary-50">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-slate-50 to-primary-50 text-base ring-1 ring-slate-100 transition group-hover:ring-primary-300">{icon}</span>
            <span className="w-full truncate text-[9px] font-semibold text-slate-700 group-hover:text-primary-700">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function CategoriesForYou({ categories, loading }: { categories: HomeCategory[]; loading: boolean }) {
  return (
    <section aria-label="Categories for you" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Categories for You</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Browse the marketplace by department — curated from your activity.</p>
        </div>
        <Link href="/products" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-primary-50">All Categories</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">{Array.from({ length: 16 }).map((_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : categories.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {categories.slice(0, 16).map((category, index) => (
            <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className={`group rounded-xl p-3 text-center ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md ${index % 2 ? 'bg-gradient-to-b from-slate-50 to-primary-50/60' : 'bg-gradient-to-b from-primary-50/60 to-slate-50'}`}>
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-xl shadow-sm ring-1 ring-slate-100 transition group-hover:scale-110">{category.icon || '◈'}</span>
              <strong className="mt-1.5 block truncate text-[9px] font-bold text-slate-800 group-hover:text-primary-700">{category.name}</strong>
              <span className="text-[8px] text-slate-400">{index % 3 === 0 ? 'Trending' : index % 3 === 1 ? 'New' : 'Top rated'}</span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</div>}
    </section>
  );
}
