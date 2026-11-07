'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import SmartImage from '@/components/ui/SmartImage';
import VendorAvatar from '@/components/ui/VendorAvatar';
import { IMAGE_FALLBACKS } from '@/lib/imageUrl';
import MarketplaceIcon from './MarketplaceIcon';
import HeroAdBanners from './HeroAdBanners';
import type { HomeCategory, HomeLiveStream, HomeVendor, MarketplaceHomepageConfig } from './types';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

/**
 * "Shop by Category" rail beside the hero slider (desktop and tablet).
 * Every name, icon and subcategory comes from the live category tree that the
 * page loads from `/products/categories`; nothing is hardcoded here. Demo
 * placeholders (negative ids) are not catalogue departments and are skipped.
 */
export function CategorySidebar({ categories, loading = false }: { categories: HomeCategory[]; loading?: boolean }) {
  const [openId, setOpenId] = useState<number | null>(null);
  const departments = useMemo(() => categories.filter(category => category.id > 0).slice(0, 10), [categories]);
  return <aside aria-label="Shop by category" className="hidden min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:flex md:h-0 md:min-h-full">
    <h2 className="shrink-0 border-b border-slate-200 px-4 py-3 text-sm font-extrabold text-slate-900">Shop by Category</h2>
    <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
      {departments.length === 0 && (
        <li role={loading ? 'status' : undefined} className="px-2 py-2 text-xs text-slate-500">{loading ? 'Loading categories…' : 'No categories available yet.'}</li>
      )}
      {departments.map(category => {
        const expanded = openId === category.id;
        const panelId = `shop-category-${category.id}-subcategories`;
        const label = homepageCategoryLabel(category.name);
        const children = category.children ?? [];
        return <li key={category.id}>
          <div className="flex items-center gap-1 rounded-lg transition hover:bg-slate-50">
            <Link href={`/products?categoryId=${category.id}`} title={category.name} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-[12px] font-semibold text-slate-800 transition hover:text-primary-700">
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm">{category.icon || DEFAULT_CATEGORY_ICON}</span>
              <span className="min-w-0 flex-1 truncate">{label}</span>
            </Link>
            <button type="button" onClick={() => setOpenId(expanded ? null : category.id)} aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} aria-label={`${expanded ? 'Hide' : 'Show'} subcategories of ${category.name}`} className="mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-white hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500">
              <MarketplaceIcon name="chevronRight" className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-90' : ''}`}/>
            </button>
          </div>
          {expanded && <ul id={panelId} className="mb-1 ml-8 max-h-48 space-y-0.5 overflow-y-auto border-l border-slate-200 pl-2.5">
            {children.map(child => <li key={child.id}><Link href={`/products?categoryId=${child.id}`} title={child.name} className="block truncate rounded px-2 py-1 text-[11px] text-slate-600 transition hover:bg-slate-50 hover:text-primary-700">{child.name}</Link></li>)}
            <li><Link href={`/products?categoryId=${category.id}`} className="block rounded px-2 py-1 text-[11px] font-bold text-primary-700 transition hover:bg-slate-50">{children.length ? `All ${label}` : `Browse ${label}`}</Link></li>
          </ul>}
        </li>;
      })}
    </ul>
    <Link href="/categories" className="flex shrink-0 items-center gap-2 border-t border-slate-200 px-4 py-3 text-xs font-bold text-primary-700 transition hover:bg-slate-50"><MarketplaceIcon name="grid" className="h-4 w-4"/>View All Categories</Link>
  </aside>;
}

export interface HeroSlide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  image: string;
  active?: boolean;
  startAt?: string;
  endAt?: string;
}

const DEFAULT_SLIDES: HeroSlide[] = [
  { eyebrow: 'MEGA DEALS', heading: 'Big Deals.\nBigger Savings.', description: 'Shop top products from trusted vendors and save more today.', ctaText: 'Shop Now', ctaUrl: '/products?deals=1', image: '/images/marketplace-hero-purple.jpg' },
  { eyebrow: 'NEW SEASON', heading: 'Fresh Finds.\nEvery Day.', description: 'Discover new arrivals from verified sellers across the marketplace.', ctaText: 'New Arrivals', ctaUrl: '/products?sort=newest', image: '/images/marketplace-hero-new.jpg' },
  { eyebrow: 'TRUSTED VENDORS', heading: 'Shop Better.\nLive Smarter.', description: 'Secure checkout, buyer protection and reliable delivery worldwide.', ctaText: 'Explore WMPC', ctaUrl: '/products', image: '/images/marketplace-hero-live.jpg' },
];

function slideIsLive(slide: HeroSlide): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

function toSlides(config?: MarketplaceHomepageConfig['hero']): HeroSlide[] {
  if (Array.isArray(config?.slides) && config.slides.length) {
    const slides = config.slides
      .map((item: any): HeroSlide => ({
        eyebrow: item.eyebrow || 'WMPC DEALS',
        heading: item.heading || 'Shop. Sell.\nSucceed.',
        description: item.description || '',
        ctaText: item.ctaText || 'Shop Now',
        ctaUrl: item.ctaUrl || '/products',
        image: item.image || '/images/marketplace-hero-purple.jpg',
        active: item.active,
        startAt: item.startAt,
        endAt: item.endAt,
      }))
      .filter(slideIsLive);
    if (slides.length) return slides;
  }
  if (config?.heading) {
    return [
      { eyebrow: config.eyebrow || 'MEGA DEALS', heading: config.heading.replace('. ', '.\n'), description: config.description || '', ctaText: config.ctaText || 'Shop Now', ctaUrl: config.ctaUrl || '/products', image: config.image || '/images/marketplace-hero-purple.jpg' },
      ...DEFAULT_SLIDES.slice(1),
    ];
  }
  return DEFAULT_SLIDES;
}

function HeroSkeleton() {
  return <section aria-label="Loading marketplace promotions" className="relative flex flex-col overflow-hidden rounded-xl border border-[#9CA3AF] wmpc-metallic-silver shadow-lg sm:min-h-[clamp(180px,30vh,260px)]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#F1F5F9] via-[#E5E7EB] to-[#A8B0BA]" /><div className="relative z-10 flex min-h-[200px] flex-1 flex-col justify-center gap-3 px-5 py-4 sm:min-h-[180px] sm:gap-4 sm:px-10"><div className="h-3 w-24 animate-pulse rounded bg-white/20" /><div className="h-8 w-64 max-w-full animate-pulse rounded bg-white/20 sm:h-10 sm:w-80" /><div className="h-3 w-48 animate-pulse rounded bg-white/15" /><div className="h-9 w-28 animate-pulse rounded-lg bg-white/25" /></div><div className="relative z-10 flex items-center justify-center gap-4 border-t border-white/10 bg-black/30 px-4 py-2.5"><div className="h-9 w-9 animate-pulse rounded-full bg-white/15" /><div className="h-1.5 w-16 animate-pulse rounded-full bg-white/15" /><div className="h-9 w-9 animate-pulse rounded-full bg-white/15" /></div></section>;
}

export function HeroCarousel({ config, loading = false }: { config?: MarketplaceHomepageConfig['hero']; loading?: boolean }) {
  const slides = useMemo(() => toSlides(config), [config]);
  const [index, setIndex] = useState(0);
  useEffect(() => {
    setIndex(0);
    if (slides.length <= 1) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % slides.length), 8000);
    return () => clearInterval(timer);
  }, [slides.length]);

  if (loading) return <HeroSkeleton />;
  const slide = slides[index];
  const previous = () => setIndex(value => (value - 1 + slides.length) % slides.length);
  const next = () => setIndex(value => (value + 1) % slides.length);

  return <section className="relative flex min-h-[200px] flex-col overflow-hidden rounded-xl border border-[#9CA3AF] wmpc-metallic-silver shadow-lg sm:min-h-[clamp(180px,30vh,260px)] md:h-full" aria-roledescription="carousel" aria-label="Marketplace promotions">
    <Image src={slide.image} alt={`${slide.heading.replace('\n', ' ')} — featured products on purple illuminated platforms`} fill priority sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 48vw" className="object-cover object-center"/>
    <div className="absolute inset-0 bg-gradient-to-r from-[#E5E7EB]/95 via-[#C0C0C0]/80 to-[#C0C0C0]/25 sm:to-transparent"/>
    <div className="relative z-10 flex flex-1 flex-col sm:flex-row">
      {/* Copy is a vertical flex stack at every width and the section only
          sets a minimum height: the CTA is an in-flow flex item (not an
          inline box, whose vertical margins are ignored, and never
          absolutely positioned), so it always sits below the wrapping
          description with the stack gap — however long the copy gets, the
          banner grows instead of the button colliding with the text. */}
      <div className="flex min-w-0 w-full flex-col justify-center gap-2 px-4 pb-4 pr-12 pt-4 sm:w-[58%] sm:gap-4 sm:px-10 sm:py-8">
        <p className="break-words text-[10px] font-extrabold tracking-[0.2em] text-[#374151] sm:text-xs">{slide.eyebrow}</p>
        <h1 className="whitespace-pre-line break-words text-lg font-black leading-[1.15] tracking-tight text-[#1F2937] min-[400px]:text-xl sm:text-3xl xl:text-4xl">{slide.heading}</h1>
        <p className="max-w-md break-words text-[11px] leading-5 text-[#4B5563] sm:text-sm sm:leading-6">{slide.description}</p>
        <Link href={slide.ctaUrl} className="mt-1 inline-flex w-fit max-w-full items-center self-start rounded-lg bg-white px-5 py-2.5 text-xs font-extrabold sm:mt-3 sm:px-6 sm:py-3 text-primary-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-[#E5E7EB]">{slide.ctaText}</Link>
      </div>
    </div>
    {/* Arrows sit over the artwork's right edge, vertically centred; the copy keeps
      clear of them so no wording is ever covered. */}
    <div className="absolute right-1 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1">
      {/* No disc: bare chevrons over the artwork. The button keeps a 24px hit
          area (WCAG 2.5.8 minimum) while the icon itself stays small; a soft
          drop shadow is what keeps the glyph legible on both the pale left
          half of the banner and the artwork on the right. */}
      <button onClick={previous} className="flex h-6 w-6 items-center justify-center text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] transition hover:scale-110 hover:text-white motion-reduce:transition-none" aria-label="Previous promotion"><MarketplaceIcon name="chevronLeft" className="h-3.5 w-3.5"/></button>
      <button onClick={next} className="flex h-6 w-6 items-center justify-center text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.65)] transition hover:scale-110 hover:text-white motion-reduce:transition-none" aria-label="Next promotion"><MarketplaceIcon name="chevronRight" className="h-3.5 w-3.5"/></button>
    </div>
    <div className="relative z-10 flex items-center justify-center gap-2 px-4 pb-2 pt-0.5 sm:pb-3">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show promotion ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-5 bg-[#232F3E]' : 'w-1.5 bg-slate-500/45'}`}/>)}</div>
  </section>;
}

function viewerCount(count: number) { return count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}K` : String(count || 0); }
function LiveVendorCard({ stream }: { stream: HomeLiveStream }) {
  const profile = stream.vendor?.vendor_profile;
  const vendorName = profile?.business_name?.trim() || 'WMPC Vendor';
  const vendorId = stream.vendor?.id;
  const watchHref = stream.id > 0 ? `/stream/${stream.id}` : '/live';
  const storeHref = vendorId && vendorId > 0 ? `/stores/${vendorId}` : null;
  const vendor = <>
    <VendorAvatar name={vendorName} logoUrl={profile?.logo_url} size={16} alt="" className="h-4 w-4 bg-[#232F3E] text-[6px] font-black text-white"/>
    <span className="truncate">By {vendorName}</span>
  </>;
  return <article data-live-vendor-card="" className="group relative flex min-w-[270px] items-center gap-2 lg:min-w-0">
    <div className="relative h-[73px] w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100">
      {/* `thumbnail_url` is derived by the API from the vendor's own imagery
          (storefront cover → featured product photo → logo). */}
      <SmartImage src={stream.thumbnail_url ?? ''} fallbackSrc={IMAGE_FALLBACKS.liveThumbnail} alt="" bare sizes="112px" className="object-cover transition group-hover:scale-105"/>
      <span className="absolute left-1 top-1 rounded bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white">LIVE</span>
      <span className="absolute right-1 top-1 rounded bg-black/65 px-1.5 py-0.5 text-[8px] font-bold text-white">● {viewerCount(stream.viewer_count)}</span>
    </div>
    <div className="min-w-0 flex-1">
      {/* Stretched link: the whole card opens the stream, while the vendor
          link below sits above it (z-10) — no nested anchors. */}
      <h3 className="line-clamp-2 text-[11px] font-bold leading-4 text-slate-900"><Link href={watchHref} className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary-500">{stream.title}</Link></h3>
      {storeHref
        ? <Link href={storeHref} className="relative z-10 mt-0.5 flex w-fit max-w-full items-center gap-1 text-[9px] text-slate-500 hover:text-primary-700 hover:underline">{vendor}</Link>
        : <p className="mt-0.5 flex max-w-full items-center gap-1 text-[9px] text-slate-500">{vendor}</p>}
      <span className="mt-1 inline-flex items-center gap-1 text-[9px] font-bold text-primary-700">Watch Now <MarketplaceIcon name="arrowRight" className="h-3 w-3"/></span>
    </div>
  </article>;
}

export function LiveNow({ streams, loading = false, unavailable = false }: { streams: HomeLiveStream[]; loading?: boolean; unavailable?: boolean }) {
  const live = streams.filter(stream => stream.status === 'LIVE').slice(0, 3);
  return <section className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
    <div className="flex items-center justify-between px-1 pb-2"><h2 className="text-sm font-extrabold text-slate-900">Live Now</h2><Link href="/live" className="text-[10px] font-bold text-primary-700">See All</Link></div>
    {loading
      ? <div className="space-y-2">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="flex gap-2"><div className="h-[73px] w-28 animate-pulse rounded-lg bg-slate-100"/><div className="flex-1 space-y-2 py-2"><div className="h-2.5 animate-pulse rounded bg-slate-100"/><div className="h-2 w-2/3 animate-pulse rounded bg-slate-100"/><div className="h-2 w-1/2 animate-pulse rounded bg-slate-100"/></div></div>)}</div>
      : live.length
        ? <div className="flex gap-3 overflow-x-auto pb-1 lg:block lg:space-y-2 lg:overflow-visible">{live.map(stream => <LiveVendorCard key={stream.id} stream={stream}/>)}</div>
        // When the live catalogue could not be loaded say so — never fill the
        // section with sample vendors that do not exist.
        : <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg bg-[#E5E7EB] px-4 text-center" {...(unavailable ? { role: 'status' } : {})}><span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-primary-700 shadow-sm"><MarketplaceIcon name="play"/></span><p className="mt-3 text-xs font-bold text-slate-800">{unavailable ? 'Live sessions are temporarily unavailable' : 'No one is live right now'}</p><Link href="/live" className="mt-2 text-[10px] font-bold text-primary-700">{unavailable ? 'Open live shopping' : 'See upcoming streams'}</Link></div>}
  </section>;
}

export function VendorSubscriptions({ vendors }: { vendors: HomeVendor[] }) {
  return <section style={{ background: "linear-gradient(135deg,#8c6908 0%,#b8860b 14%,#d4af37 32%,#f7e084 52%,#d4af37 74%,#b8860b 88%,#7a5a06 100%)" }} className="hidden min-h-[322px] overflow-hidden rounded-xl border border-[#b8860b]/60 p-4 shadow-lg shadow-amber-900/20 xl:flex xl:flex-col"><p className="text-[10px] font-black uppercase tracking-[0.22em] text-[#3b2a05]">Top Vendor Subscriptions</p><h2 className="mt-2 text-2xl font-black leading-tight text-[#2b1f06]">Support. Save.<br/>Succeed.</h2><p className="mt-2 text-[10px] leading-4 text-[#3b2a05]">Subscribe to your favorite vendors and enjoy exclusive perks.</p><Link href="/subscriptions" className="mt-4 w-fit rounded-lg bg-[#2b1f06] px-4 py-2 text-[10px] font-bold text-[#f7e084] hover:bg-[#3b2a05]">Explore Subscriptions</Link><div className="relative mt-auto flex flex-1 items-center justify-center"><div className="absolute h-20 w-20 rotate-6 rounded-2xl bg-[#2b1f06] shadow-xl shadow-amber-900/50"><div className="absolute -left-3 -top-3 h-7 w-7 rounded-lg bg-[#b8860b]"/><div className="absolute -right-3 bottom-0 h-7 w-7 rounded-lg bg-[#b8860b]"/></div><span className="relative -mt-8 text-6xl drop-shadow-[0_2px_4px_rgba(139,105,8,0.6)]">♛</span></div><div className="flex items-center gap-2 overflow-hidden">{vendors.slice(0, 4).map(vendor => <Link key={vendor.id} href={vendor.id > 0 ? `/stores/${vendor.id}` : '/store'} className="min-w-0 flex-1 text-center"><VendorAvatar name={vendor.name} logoUrl={vendor.logo} size={32} className="mx-auto h-8 w-8 border-2 border-white bg-[#2b1f06] text-[9px] font-bold text-[#f7e084] shadow"/><span className="mt-1 block truncate text-[8px] font-semibold text-[#2b1f06]">{vendor.name}</span></Link>)}</div></section>;
}

export default function MarketplaceHero({ categories, streams, streamsUnavailable = false, vendors, config, loading = false, between }: { categories: HomeCategory[]; streams: HomeLiveStream[]; streamsUnavailable?: boolean; vendors: HomeVendor[]; config?: MarketplaceHomepageConfig['hero']; loading?: boolean; between?: ReactNode }) {
  // Row 1: categories beside the slider. `between` (full width) sits under the slider,
  // before Live Now and Vendor subscriptions in row 3.
  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
    {/* Columns: phones stack. The tablet band (md) is proportional — 2fr of
        slider to 1fr of sponsored ads — because a fixed 280px column claimed
        38% of a 768px row and left the hero cramped and the ads oversized.
        lg/xl keep the previous fixed 320px / 360px columns, so the desktop
        arrangement is unchanged. `minmax(0, …)` on both tracks stops the
        cards' intrinsic width from forcing the row wider than its container. */}
    <div className="grid w-full min-w-0 gap-3 md:grid-cols-[176px_minmax(0,1fr)] md:items-stretch xl:grid-cols-[248px_minmax(0,1fr)]"><CategorySidebar categories={categories} loading={loading}/><div className="grid w-full min-w-0 gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] md:items-stretch lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_360px]"><HeroCarousel config={config} loading={loading}/><HeroAdBanners/></div></div>
    {between}
    <LiveNow streams={streams} loading={loading} unavailable={streamsUnavailable}/>
    <VendorSubscriptions vendors={vendors}/>
  </div>;
}
