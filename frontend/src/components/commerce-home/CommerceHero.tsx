'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import type { CommerceHeroConfig } from './types';

interface Slide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  image: string;
}

const DEFAULT_SLIDES: Slide[] = [
  { eyebrow: 'BIG MARKETPLACE SALE', heading: 'Save More. Shop More.', description: 'Everything you need — products, services, food, local vendors and live shopping in one marketplace.', ctaText: 'Shop Now', ctaUrl: '/products', image: '/images/commerce-hero-deals.jpg' },
  { eyebrow: 'NEW SEASON FASHION', heading: 'Trending Styles. Trusted Sellers.', description: 'Discover fashion from verified vendors worldwide with buyer protection.', ctaText: 'Shop Fashion', ctaUrl: '/search?q=fashion', image: '/images/commerce-hero-fashion.jpg' },
  { eyebrow: 'HOME & LOCAL', heading: 'Everything For Home. Delivered.', description: 'Furniture, appliances, groceries and local services near you.', ctaText: 'Shop Home', ctaUrl: '/search?q=furniture', image: '/images/commerce-hero-local.jpg' },
];

function slideIsLive(slide: Slide & { active?: boolean; startAt?: string; endAt?: string }): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

function toSlides(config?: CommerceHeroConfig): Slide[] {
  if (Array.isArray(config?.slides) && config.slides.length) {
    const slides = config.slides
      .map((item: any): Slide => ({ eyebrow: item.eyebrow || 'BIG MARKETPLACE SALE', heading: item.heading || 'Save More. Shop More.', description: item.description || '', ctaText: item.ctaText || 'Shop Now', ctaUrl: item.ctaUrl || '/products', image: item.image || '/images/commerce-hero-deals.jpg' }))
      .filter(slideIsLive);
    if (slides.length) return slides;
  }
  if (config?.heading) {
    return [{ eyebrow: config.eyebrow || 'BIG MARKETPLACE SALE', heading: config.heading, description: config.description || '', ctaText: config.ctaText || 'Shop Now', ctaUrl: config.ctaUrl || '/products', image: config.image || '/images/commerce-hero-deals.jpg' }, ...DEFAULT_SLIDES.slice(1)];
  }
  return DEFAULT_SLIDES;
}

function HeroSkeleton() {
  return <section aria-label="Loading promotions" className="relative h-[240px] overflow-hidden rounded-2xl bg-slate-100 sm:h-[320px] lg:h-[360px]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-white to-slate-200" /></section>;
}

export function CommerceHero({ config, loading = false }: { config?: CommerceHeroConfig; loading?: boolean }) {
  const slides = useMemo(() => toSlides(config), [config]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef<number | null>(null);

  useEffect(() => {
    setIndex(0);
    if (paused || slides.length <= 1) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % slides.length), 7000);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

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
    <section
      className="relative overflow-hidden rounded-2xl bg-slate-950 shadow-lg"
      aria-roledescription="carousel"
      aria-label="Marketplace campaigns"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <Image src={slide.image} alt={`${slide.heading} — featured products from trusted WMPC sellers`} fill priority sizes="(max-width: 1024px) 100vw, 94vw" className="object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/45 to-transparent" />
      <div className="relative z-10 flex flex-col justify-center px-6 py-10 sm:px-10 sm:py-12 lg:px-14" style={{ minHeight: '240px' }}>
        <div className="min-w-0 max-w-full sm:max-w-lg">
          <p className="break-words text-[10px] font-black uppercase tracking-[0.25em] text-primary-300">{slide.eyebrow}</p>
          <h1 className="mt-2 break-words text-2xl font-black leading-[1.05] tracking-tight text-white sm:text-4xl lg:text-5xl">{slide.heading}</h1>
          <p className="mt-3 max-w-full break-words text-xs leading-5 text-slate-200 sm:max-w-md sm:text-sm">{slide.description}</p>
          <Link href={slide.ctaUrl} className="mt-6 inline-flex max-w-full items-center gap-2 rounded-xl bg-white px-7 py-3 text-sm font-extrabold text-slate-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-primary-50">{slide.ctaText}<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
        </div>
      </div>
      {/* Phones: controls sit in the flow below the copy. md+: they float in the
          top-right corner, clear of the text column. */}
      <div className="relative z-20 mt-1 flex items-center justify-center gap-3 px-6 pb-4 md:contents">
        <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} aria-label="Previous campaign" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 md:absolute md:right-[3.125rem] md:top-3 md:h-8 md:w-8 z-20"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
        <div className="z-20 flex items-center gap-2 md:absolute md:bottom-4 md:left-1/2 md:-translate-x-1/2">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-primary-400' : 'w-1.5 bg-white/50'}`} />)}</div>
        <button onClick={() => setIndex(value => (value + 1) % slides.length)} aria-label="Next campaign" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 md:absolute md:right-3 md:top-3 md:h-8 md:w-8 z-20"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
        <button onClick={() => setPaused(value => !value)} aria-label={paused ? 'Resume rotation' : 'Pause rotation'} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 md:absolute md:right-[5.5rem] md:top-3 md:h-8 md:w-8 z-20">{paused ? <MarketplaceIcon name="play" className="h-3.5 w-3.5" /> : <span className="flex gap-0.5"><span className="h-2.5 w-0.5 rounded bg-white" /><span className="h-2.5 w-0.5 rounded bg-white" /></span>}</button>
      </div>
    </section>
  );
}

const QUICK_CARDS: Array<{ icon: string; title: string; text: string; cta: string; href: string; className: string }> = [
  { icon: '⚡', title: 'Deals of the Day', text: "Shop today's biggest savings.", cta: 'Shop Deals', href: '/products?deals=1', className: 'from-amber-100 to-orange-50 text-orange-900' },
  { icon: '📱', title: 'Electronics', text: 'Upgrade your technology.', cta: 'Shop Electronics', href: '/search?q=electronics', className: 'from-primary-100 to-primary-50 text-primary-900' },
  { icon: '👗', title: 'Fashion', text: 'Discover trending styles.', cta: 'Shop Fashion', href: '/search?q=fashion', className: 'from-primary-100 to-primary-50 text-primary-900' },
  { icon: '📍', title: 'Local Vendors', text: 'Shop businesses near you.', cta: 'Explore Nearby', href: '/store', className: 'from-emerald-100 to-teal-50 text-emerald-900' },
];

export function QuickCategoryCards() {
  return (
    <section aria-label="Quick shopping" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {QUICK_CARDS.map(card => (
        <Link key={card.title} href={card.href} className={`group flex items-center gap-3 rounded-2xl bg-gradient-to-br ${card.className} p-4 ring-1 ring-white/60 transition hover:-translate-y-0.5 hover:shadow-lg`}>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/80 text-2xl shadow-sm transition group-hover:scale-110">{card.icon}</span>
          <span className="min-w-0">
            <strong className="block truncate text-xs font-extrabold">{card.title}</strong>
            <span className="mt-0.5 block truncate text-[10px] opacity-75">{card.text}</span>
            <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-black underline-offset-2 group-hover:underline">{card.cta}<MarketplaceIcon name="arrowRight" className="h-3 w-3" /></span>
          </span>
        </Link>
      ))}
    </section>
  );
}

export function CommerceCategoryGrid({ categories, loading }: { categories: HomeCategory[]; loading: boolean }) {
  return (
    <section aria-label="Shop by category" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-extrabold text-slate-900">Shop by Category</h2>
        <Link href="/products" className="text-[10px] font-bold text-primary-700">View All</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">{Array.from({ length: 12 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : categories.length ? (
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {categories.slice(0, 12).map((category, index) => (
            <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className={`group rounded-xl p-3.5 text-center ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md ${index % 2 ? 'bg-gradient-to-b from-slate-50 to-primary-50/60' : 'bg-gradient-to-b from-primary-50/60 to-slate-50'}`}>
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-2xl shadow-sm ring-1 ring-slate-100 transition group-hover:scale-110">{category.icon || '◈'}</span>
              <strong className="mt-2 block truncate text-[10px] font-bold text-slate-800 group-hover:text-primary-700">{category.name}</strong>
              <span className="mt-0.5 block text-[8px] text-slate-400">{index % 3 === 0 ? 'Top deals' : index % 3 === 1 ? 'Trusted sellers' : 'New arrivals'}</span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</div>}
    </section>
  );
}
