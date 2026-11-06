'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import type { EnterpriseHeroConfig } from './types';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

interface Slide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  ctaSecondaryText?: string;
  ctaSecondaryUrl?: string;
  image: string;
  badge?: string;
  countdownTo?: string;
}

const DEFAULT_SLIDES: Slide[] = [
  { eyebrow: 'WMPC ENTERPRISE MARKETPLACE', heading: 'Big Deals. Great Products. One Marketplace.', description: 'Discover products, services and businesses from across your community and beyond.', ctaText: 'Shop Now', ctaUrl: '/products', ctaSecondaryText: 'Explore Deals', ctaSecondaryUrl: '/products?deals=1', image: '/images/enterprise-hero-tech.jpg', badge: 'TRUSTED VENDORS' },
  { eyebrow: 'LIVE COMMERCE', heading: 'Watch. Ask. Shop Live.', description: 'Join live shows from verified sellers, ask questions in chat and buy while you watch.', ctaText: 'Watch Live', ctaUrl: '/live', ctaSecondaryText: 'Discover Streams', ctaSecondaryUrl: '/live', image: '/images/enterprise-hero-lifestyle.jpg', badge: '🔴 LIVE' },
  { eyebrow: 'HOME & LIVING', heading: 'Make Your Space Yours.', description: 'Furniture, appliances and essentials from trusted stores — with delivery options shown for your destination.', ctaText: 'Shop Home', ctaUrl: '/search?q=furniture', ctaSecondaryText: 'Explore Services', ctaSecondaryUrl: '/services', image: '/images/enterprise-hero-services.jpg', badge: 'NEW SEASON' },
];

function slideIsLive(slide: Slide & { active?: boolean; startAt?: string; endAt?: string }): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

function toSlides(config?: EnterpriseHeroConfig): Slide[] {
  if (Array.isArray(config?.slides) && config.slides.length) {
    const slides = config.slides
      .map((item: any): Slide => ({
        eyebrow: item.eyebrow || 'WMPC ENTERPRISE MARKETPLACE',
        heading: item.heading || 'Big Deals. Great Products. One Marketplace.',
        description: item.description || '',
        ctaText: item.ctaText || 'Shop Now',
        ctaUrl: item.ctaUrl || '/products',
        ctaSecondaryText: item.ctaSecondaryText,
        ctaSecondaryUrl: item.ctaSecondaryUrl,
        image: item.image || '/images/enterprise-hero-tech.jpg',
        badge: item.badge,
        countdownTo: item.countdownTo,
      }))
      .filter(slideIsLive);
    if (slides.length) return slides;
  }
  if (config?.heading) {
    return [{
      eyebrow: config.eyebrow || 'WMPC ENTERPRISE MARKETPLACE',
      heading: config.heading,
      description: config.description || '',
      ctaText: config.ctaText || 'Shop Now',
      ctaUrl: config.ctaUrl || '/products',
      ctaSecondaryText: config.ctaSecondaryText,
      ctaSecondaryUrl: config.ctaSecondaryUrl,
      image: config.image || '/images/enterprise-hero-tech.jpg',
      badge: config.badge,
    }, ...DEFAULT_SLIDES.slice(1)];
  }
  return DEFAULT_SLIDES;
}

function Countdown({ to }: { to: string }) {
  const [left, setLeft] = useState(Math.max(0, new Date(to).getTime() - Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setLeft(Math.max(0, new Date(to).getTime() - Date.now())), 1000);
    return () => clearInterval(timer);
  }, [to]);
  if (left <= 0) return null;
  const pad = (value: number) => String(value).padStart(2, '0');
  const days = Math.floor(left / 86_400_000);
  const hours = Math.floor((left % 86_400_000) / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  const seconds = Math.floor((left % 60_000) / 1000);
  return (
    <div className="mt-4 flex items-center gap-2" role="timer" aria-label="Offer ends in">
      <span className="text-[10px] font-bold uppercase tracking-widest text-[#374151]">Ends in</span>
      <span className="flex gap-1">{[[days, 'd'], [hours, 'h'], [minutes, 'm'], [seconds, 's']].map(([value, unit]) => (
        <span key={unit as string} className="flex min-w-11 flex-col items-center rounded-lg bg-white/75 px-2 py-1 ring-1 ring-slate-400/60 backdrop-blur">
          <b className="text-sm font-black text-[#1F2937] tabular-nums">{pad(value as number)}</b>
          <span className="text-[8px] font-bold uppercase text-[#4B5563]">{unit}</span>
        </span>
      ))}</span>
    </div>
  );
}

function HeroSkeleton() {
  return <section aria-label="Loading promotions" className="relative h-[300px] overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver sm:h-[360px] lg:h-[420px]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#F1F5F9] via-[#E5E7EB] to-[#A8B0BA]" /><div className="relative z-10 flex h-full flex-col justify-center gap-4 px-8 sm:px-14"><div className="h-3 w-40 animate-pulse rounded bg-white/20" /><div className="h-10 w-96 max-w-full animate-pulse rounded bg-white/20" /><div className="h-3 w-72 max-w-full animate-pulse rounded bg-white/15" /><div className="mt-2 flex gap-3"><div className="h-10 w-28 animate-pulse rounded-xl bg-white/25" /><div className="h-10 w-28 animate-pulse rounded-xl bg-white/15" /></div></div></section>;
}

export function EnterpriseHero({ config, loading = false }: { config?: EnterpriseHeroConfig; loading?: boolean }) {
  const slides = useMemo(() => toSlides(config), [config]);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    setIndex(0);
    if (slides.length <= 1) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % slides.length), 9000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (loading) return <HeroSkeleton />;
  const slide = slides[index];

  return (
    <section className="relative flex flex-col overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver shadow-lg" aria-roledescription="carousel" aria-label="Marketplace campaigns">
      <Image src={slide.image} alt={`${slide.heading} — featured products from trusted WMPC sellers`} fill priority sizes="(max-width: 1024px) 100vw, 94vw" className="object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#E5E7EB]/95 via-[#C0C0C0]/80 to-[#C0C0C0]/25" />
      <div className="relative z-10 flex min-h-[280px] flex-1 flex-col justify-center px-6 pb-6 pr-16 pt-10 sm:px-12 sm:pt-14 sm:pb-8 sm:pr-16 lg:px-16">
        <div className="min-w-0 max-w-full sm:max-w-xl">
          {slide.badge && <span className="inline-flex max-w-full items-center gap-1.5 break-words rounded-full bg-white/75 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-[#1F2937] ring-1 ring-slate-400/60 backdrop-blur">{slide.badge}</span>}
          <p className="mt-4 break-words text-[10px] font-black uppercase tracking-[0.25em] text-[#374151]">{slide.eyebrow}</p>
          <h1 className="mt-2 break-words text-xl font-black leading-[1.15] tracking-tight text-[#1F2937] sm:text-3xl lg:text-4xl">{slide.heading}</h1>
          <p className="mt-4 max-w-full break-words text-sm leading-6 text-[#4B5563] sm:max-w-md sm:text-base">{slide.description}</p>
          {slide.countdownTo && <Countdown to={slide.countdownTo} />}
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={slide.ctaUrl} className="inline-flex max-w-full items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-extrabold text-slate-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-[#E5E7EB]">{slide.ctaText}<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
            {slide.ctaSecondaryText && (
              <Link href={slide.ctaSecondaryUrl || '/products'} className="inline-flex max-w-full items-center gap-2 rounded-xl bg-[#232F3E] px-7 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#37475A]">{slide.ctaSecondaryText}</Link>
            )}
          </div>
        </div>
      </div>
      {/* Arrows sit over the artwork's right edge, vertically centred, clear of the copy column. */}
      <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
        <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white" aria-label="Previous campaign"><MarketplaceIcon name="chevronLeft" className="h-5 w-5" /></button>
        <button onClick={() => setIndex(value => (value + 1) % slides.length)} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white" aria-label="Next campaign"><MarketplaceIcon name="chevronRight" className="h-5 w-5" /></button>
      </div>
      <div className="relative z-10 flex items-center justify-center gap-2 px-4 pb-4 pt-1">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-[#232F3E]' : 'w-1.5 bg-slate-500/45'}`} />)}</div>
    </section>
  );
}

export function QuickCategories({ categories, loading = false }: { categories: HomeCategory[]; loading?: boolean }) {
  return (
    <section aria-label="Browse categories" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 8 }).map((_, index) => <div key={index} className="min-w-20 shrink-0 text-center"><div className="mx-auto h-12 w-12 animate-pulse rounded-full bg-slate-100" /><div className="mx-auto mt-2 h-2 w-12 animate-pulse rounded bg-slate-100" /></div>)}</div>
      ) : categories.length ? (
        <div className="flex snap-x gap-1 overflow-x-auto pb-1">{categories.slice(0, 14).map(category => (
          <Link key={category.id} title={category.name} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className="group flex shrink-0 snap-start flex-col items-center gap-1.5 rounded-xl px-2.5 py-2 text-center transition hover:bg-[#E5E7EB]">
            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-[#A8B0BA] wmpc-metallic-silver text-2xl transition group-hover:ring-2 group-hover:ring-slate-400">{category.icon || DEFAULT_CATEGORY_ICON}</span>
            <span className="max-w-20 truncate text-[10px] font-semibold text-slate-700 group-hover:text-primary-700">{homepageCategoryLabel(category.name)}</span>
          </Link>
        ))}</div>
      ) : <p className="py-6 text-center text-xs text-slate-400">Categories will appear when the catalog is published.</p>}
    </section>
  );
}
