'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import type { B2BHeroConfig } from './types';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

interface Slide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  image: string;
}

// Neutral navigation when no campaign is configured; never invent an offer.
const DEFAULT_SLIDES: Slide[] = [
  { eyebrow: 'WMPC GLOBAL B2B MARKETPLACE', heading: 'Source products for your business.', description: 'Browse published products, review supplier information and discuss your sourcing requirements.', ctaText: 'Browse products', ctaUrl: '/products', image: '/images/b2b-hero-sourcing.jpg' },
];

function slideIsLive(slide: { active?: boolean; startAt?: string; endAt?: string }): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

function toSlides(config?: B2BHeroConfig): Slide[] {
  if (Array.isArray(config?.slides)) {
    const slides = config.slides
      .filter(slideIsLive)
      .map((item): Slide => ({ eyebrow: item.eyebrow || 'WMPC MARKETPLACE', heading: item.heading || 'Explore the marketplace.', description: item.description || '', ctaText: item.ctaText || 'Shop Now', ctaUrl: item.ctaUrl || '/products', image: item.image || '/images/b2b-hero-deals.jpg' }));
    return slides;
  }
  if (config?.heading) {
    return [{ eyebrow: config.eyebrow || 'WMPC MARKETPLACE', heading: config.heading, description: config.description || '', ctaText: config.ctaText || 'Shop Now', ctaUrl: config.ctaUrl || '/products', image: config.image || '/images/b2b-hero-deals.jpg' }];
  }
  return DEFAULT_SLIDES;
}

function HeroSkeleton() {
  return <section aria-label="Loading promotions" className="relative h-[300px] overflow-hidden rounded-2xl bg-slate-100 sm:h-[312px]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-white to-slate-200" /></section>;
}

export function B2BHero({ config, loading = false }: { config?: B2BHeroConfig; loading?: boolean }) {
  const slides = useMemo(() => toSlides(config), [config]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    setIndex(0);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setPaused(true); return; }
    if (slides.length <= 1 || paused) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % slides.length), 7000);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  if (loading) return <HeroSkeleton />;
  if (!slides.length) return null;
  const slide = slides[index % slides.length];

  function onTouchStart(event: React.TouchEvent) { touchStart.current = event.touches[0].clientX; }
  function onTouchEnd(event: React.TouchEvent) {
    if (touchStart.current === null) return;
    const delta = event.changedTouches[0].clientX - touchStart.current;
    if (Math.abs(delta) > 48) setIndex(value => (value + (delta < 0 ? 1 : -1) + slides.length) % slides.length);
    touchStart.current = null;
  }

  return (
    <section className="relative flex flex-col overflow-hidden rounded-xl border border-[#9CA3AF] wmpc-metallic-silver" aria-roledescription="carousel" aria-label="Marketplace campaigns" onMouseEnter={() => setPaused(true)} onFocusCapture={() => setPaused(true)} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <Image src={slide.image} alt={`${slide.heading} — WMPC marketplace promotion`} fill priority sizes="(max-width: 1024px) 100vw, 760px" className="object-cover object-center opacity-60 sm:opacity-100" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#E5E7EB]/95 via-[#C0C0C0]/85 to-transparent sm:via-[#C0C0C0]/45" />
      <div className="relative z-10 flex min-h-[240px] flex-1 flex-col justify-center px-6 pb-6 pr-14 pt-8 sm:px-8 sm:py-7">
        <div className="min-w-0 max-w-full sm:max-w-[320px]">
          <p className="break-words text-[10px] font-black uppercase tracking-[0.16em] text-[#374151]">{slide.eyebrow}</p>
          <h1 className="mt-2 break-words text-lg font-extrabold leading-[1.2] tracking-tight text-[#1F2937] sm:text-2xl">{slide.heading}</h1>
          <p className="mt-3 max-w-full break-words text-xs leading-5 text-[#4B5563] sm:max-w-[250px]">{slide.description}</p>
          <Link href={slide.ctaUrl} className="mt-5 inline-flex max-w-full items-center gap-2 rounded-full bg-[#c54300] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#d94300]">{slide.ctaText}<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
        </div>
      </div>
      {/* Arrows sit over the artwork's right edge, vertically centred, clear of the copy column. */}
      <div className="absolute right-2 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1.5">
        <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} aria-label="Previous campaign" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-orange-900 shadow-sm transition hover:bg-white"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
        <button onClick={() => setIndex(value => (value + 1) % slides.length)} aria-label="Next campaign" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-orange-900 shadow-sm transition hover:bg-white"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
        {slides.length > 1 && <button onClick={() => setPaused(value => !value)} aria-label={paused ? 'Play campaigns' : 'Pause campaigns'} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-orange-900 shadow-sm transition hover:bg-white">{paused ? '▶' : 'Ⅱ'}</button>}
      </div>
      <div className="relative z-10 flex items-center justify-center gap-2 px-4 pb-4 pt-1">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-[#c54300]' : 'w-1.5 bg-orange-900/25'}`} />)}</div>
    </section>
  );
}

const QUICK_LINKS = [
  { icon: 'shop', title: 'Supplier stores', text: 'Explore published catalogs', href: '/store' },
  { icon: 'cart', title: 'Find products', text: 'Source from the catalog', href: '/products' },
  { icon: 'quality', title: 'Supplier discovery', text: 'Check each supplier’s profile', href: '/store' },
  { icon: 'orders', title: 'Sourcing workspace', text: 'Business purchasing tools', href: '/b2b' },
  { icon: 'play', title: 'Live from sellers', text: 'See it. Ask it. Source it.', href: '/live' },
] as const;

export function QuickLinks() {
  return (
    <section aria-label="Quick marketplace links" className="grid grid-cols-2 gap-3 rounded-xl border border-neutral-200 bg-white p-3 sm:grid-cols-3 lg:grid-cols-5">
      {QUICK_LINKS.map(({ icon, title, text, href }) => <Link key={title} href={href} className="group flex items-center gap-3 rounded-lg p-2 transition hover:bg-[#E5E7EB]"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#A8B0BA] bg-[#E5E7EB] text-[#374151]"><MarketplaceIcon name={icon} className="h-5 w-5" /></span><div><h2 className="text-xs font-bold group-hover:text-[#232F3E]">{title}</h2><p className="mt-1 text-[10px] text-neutral-500">{text}</p></div></Link>)}
    </section>
  );
}

export function CategoriesForYou({ categories, loading }: { categories: HomeCategory[]; loading: boolean }) {
  return (
    <section aria-label="Categories for you" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Categories for You</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Browse published marketplace departments.</p>
        </div>
        <Link href="/products" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">All Categories</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">{Array.from({ length: 16 }).map((_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : categories.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {categories.slice(0, 16).map((category, index) => (
            <Link key={category.id} title={category.name} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className={`group rounded-xl p-3 text-center ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md ${index % 2 ? 'bg-gradient-to-b from-slate-50 to-[#E5E7EB]/80' : 'bg-gradient-to-b from-[#E5E7EB]/80 to-slate-50'}`}>
              <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-white text-xl shadow-sm ring-1 ring-slate-100 transition group-hover:scale-110">{category.icon || DEFAULT_CATEGORY_ICON}</span>
              <strong className="mt-1.5 block truncate text-[9px] font-bold text-slate-800 group-hover:text-primary-700">{homepageCategoryLabel(category.name)}</strong>
              <span className="text-[8px] text-slate-400">Explore category</span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</div>}
    </section>
  );
}
