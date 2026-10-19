'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import type { EnterpriseHeroConfig } from './types';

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
  { eyebrow: 'HOME & LIVING', heading: 'Make Your Space Yours.', description: 'Furniture, appliances and essentials from trusted stores — delivered across Nigeria.', ctaText: 'Shop Home', ctaUrl: '/search?q=furniture', ctaSecondaryText: 'Explore Services', ctaSecondaryUrl: '/services', image: '/images/enterprise-hero-services.jpg', badge: 'NEW SEASON' },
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
      <span className="text-[10px] font-bold uppercase tracking-widest text-primary-200">Ends in</span>
      <span className="flex gap-1">{[[days, 'd'], [hours, 'h'], [minutes, 'm'], [seconds, 's']].map(([value, unit]) => (
        <span key={unit as string} className="flex min-w-11 flex-col items-center rounded-lg bg-white/15 px-2 py-1 backdrop-blur">
          <b className="text-sm font-black text-white tabular-nums">{pad(value as number)}</b>
          <span className="text-[8px] font-bold uppercase text-primary-200">{unit}</span>
        </span>
      ))}</span>
    </div>
  );
}

function HeroSkeleton() {
  return <section aria-label="Loading promotions" className="relative h-[300px] overflow-hidden rounded-2xl bg-slate-900 sm:h-[360px] lg:h-[420px]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-900 via-primary-950 to-primary-950" /><div className="relative z-10 flex h-full flex-col justify-center gap-4 px-8 sm:px-14"><div className="h-3 w-40 animate-pulse rounded bg-white/20" /><div className="h-10 w-96 max-w-full animate-pulse rounded bg-white/20" /><div className="h-3 w-72 max-w-full animate-pulse rounded bg-white/15" /><div className="mt-2 flex gap-3"><div className="h-10 w-28 animate-pulse rounded-xl bg-white/25" /><div className="h-10 w-28 animate-pulse rounded-xl bg-white/15" /></div></div></section>;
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
    <section className="relative overflow-hidden rounded-2xl bg-slate-950 shadow-lg" aria-roledescription="carousel" aria-label="Marketplace campaigns">
      <Image src={slide.image} alt={`${slide.heading} — featured products from trusted WMPC sellers`} fill priority sizes="(max-width: 1024px) 100vw, 94vw" className="object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/25" />
      <div className="relative z-10 flex flex-col justify-center px-6 py-10 sm:px-12 sm:py-14 lg:px-16" style={{ minHeight: '300px' }}>
        <div className="min-w-0 max-w-full sm:max-w-xl">
          {slide.badge && <span className="inline-flex max-w-full items-center gap-1.5 break-words rounded-full bg-white/15 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-white backdrop-blur">{slide.badge}</span>}
          <p className="mt-4 break-words text-[10px] font-black uppercase tracking-[0.25em] text-primary-300">{slide.eyebrow}</p>
          <h1 className="mt-2 break-words text-3xl font-black leading-[1.05] tracking-tight text-white sm:text-4xl lg:text-5xl">{slide.heading}</h1>
          <p className="mt-4 max-w-full break-words text-sm leading-6 text-slate-200 sm:max-w-md sm:text-base">{slide.description}</p>
          {slide.countdownTo && <Countdown to={slide.countdownTo} />}
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={slide.ctaUrl} className="inline-flex max-w-full items-center gap-2 rounded-xl bg-white px-7 py-3.5 text-sm font-extrabold text-slate-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-primary-50">{slide.ctaText}<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
            {slide.ctaSecondaryText && (
              <Link href={slide.ctaSecondaryUrl || '/products'} className="inline-flex max-w-full items-center gap-2 rounded-xl border-2 border-white/40 px-7 py-3.5 text-sm font-extrabold text-white backdrop-blur transition hover:border-white hover:bg-white/10">{slide.ctaSecondaryText}</Link>
            )}
          </div>
        </div>
      </div>
      {/* Controls join the layout below lg — where the text column has grown
          wide enough for the side arrows to sit clear of it, they float. */}
      <div className="relative z-20 mt-1 flex items-center justify-center gap-4 px-6 pb-5 lg:contents">
        <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30 lg:absolute lg:left-3 lg:top-1/2 lg:-translate-y-1/2 z-20" aria-label="Previous campaign"><MarketplaceIcon name="chevronLeft" className="h-5 w-5" /></button>
        <div className="z-20 flex items-center gap-2 lg:absolute lg:bottom-5 lg:left-1/2 lg:-translate-x-1/2">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-primary-400' : 'w-1.5 bg-white/50'}`} />)}</div>
        <button onClick={() => setIndex(value => (value + 1) % slides.length)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur transition hover:bg-white/30 lg:absolute lg:right-3 lg:top-1/2 lg:-translate-y-1/2 z-20" aria-label="Next campaign"><MarketplaceIcon name="chevronRight" className="h-5 w-5" /></button>
      </div>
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
          <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className="group flex shrink-0 snap-start flex-col items-center gap-1.5 rounded-xl px-2.5 py-2 text-center transition hover:bg-primary-50">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary-50 to-primary-100 text-2xl ring-1 ring-primary-100 transition group-hover:ring-primary-300">{category.icon || '◈'}</span>
            <span className="max-w-20 truncate text-[10px] font-semibold text-slate-700 group-hover:text-primary-700">{category.name}</span>
          </Link>
        ))}</div>
      ) : <p className="py-6 text-center text-xs text-slate-400">Categories will appear when the catalog is published.</p>}
    </section>
  );
}
