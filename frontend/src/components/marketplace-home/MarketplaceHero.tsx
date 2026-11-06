'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import SmartImage from '@/components/ui/SmartImage';
import VendorAvatar from '@/components/ui/VendorAvatar';
import { IMAGE_FALLBACKS } from '@/lib/imageUrl';
import MarketplaceIcon from './MarketplaceIcon';
import HeroAdBanners from './HeroAdBanners';
import CategorySidebar from './CategorySidebar';
import type { HomeCategory, HomeLiveStream, HomeVendor, MarketplaceHomepageConfig } from './types';

export { default as CategorySidebar } from './CategorySidebar';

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
  return <section aria-label="Loading marketplace promotions" className="relative flex min-h-[200px] flex-col overflow-hidden rounded-xl border border-[#9CA3AF] wmpc-metallic-silver shadow-lg sm:min-h-[220px] md:h-full md:min-h-[270px] xl:min-h-[300px]"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-[#F1F5F9] via-[#E5E7EB] to-[#A8B0BA] motion-reduce:animate-none" /><div className="relative z-10 flex flex-1 flex-col justify-center gap-1 px-2.5 py-2.5 pr-8 sm:gap-1.5 sm:px-5 sm:py-3.5 sm:pr-14"><div className="h-2.5 w-16 max-w-full animate-pulse rounded bg-white/20 motion-reduce:animate-none sm:w-20" /><div className="h-5 w-full max-w-[14rem] animate-pulse rounded bg-white/20 motion-reduce:animate-none sm:h-7 sm:max-w-[18rem]" /><div className="h-3 w-full max-w-[11rem] animate-pulse rounded bg-white/15 motion-reduce:animate-none" /><div className="mt-1 h-7 w-20 animate-pulse rounded-lg bg-white/25 motion-reduce:animate-none sm:h-8 sm:w-24" /></div><div className="relative z-10 flex items-center justify-center gap-1.5 px-3 pb-1 pt-0"><div className="h-1.5 w-5 animate-pulse rounded-full bg-white/20 motion-reduce:animate-none" /><div className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/15 motion-reduce:animate-none" /><div className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/15 motion-reduce:animate-none" /></div></section>;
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

  return <section className="relative flex min-h-[200px] flex-col overflow-hidden rounded-xl border border-[#9CA3AF] wmpc-metallic-silver shadow-lg sm:min-h-[220px] md:h-full md:min-h-[270px] xl:min-h-[300px]" aria-roledescription="carousel" aria-label="Marketplace promotions">
    <Image src={slide.image} alt={`${slide.heading.replace('\n', ' ')} — featured products on purple illuminated platforms`} fill priority sizes="(max-width: 639px) 62vw, (max-width: 767px) 74vw, (max-width: 1023px) 74vw, (max-width: 1279px) 79vw, 80vw" className="object-cover object-[70%_center]"/>
    <div className="absolute inset-0 bg-gradient-to-r from-[#E5E7EB]/95 via-[#C0C0C0]/80 to-[#C0C0C0]/25 sm:to-transparent"/>
    <div className="relative z-10 flex flex-1 flex-col sm:flex-row">
      {/* Copy is a vertical flex stack at every width and the section only
          sets a minimum height: the CTA is an in-flow flex item (not an
          inline box, whose vertical margins are ignored, and never
          absolutely positioned), so it always sits below the wrapping
          description with the stack gap — however long the copy gets, the
          banner grows instead of the button colliding with the text. */}
      <div className="flex min-w-0 w-full flex-col justify-center gap-1 px-2.5 py-2.5 pr-8 min-[420px]:w-[78%] min-[420px]:gap-1.5 min-[420px]:px-3.5 min-[420px]:pr-9 sm:w-[68%] sm:py-3 sm:pr-12 md:w-[56%] md:gap-1.5 md:px-5 md:py-3.5 md:pr-14 xl:px-6">
        <p className="break-words text-[8px] font-extrabold tracking-[0.16em] text-[#374151] min-[420px]:text-[9px] md:text-[10px] md:tracking-[0.18em]">{slide.eyebrow}</p>
        <h1 className="whitespace-pre-line break-words text-sm font-black leading-[1.15] tracking-tight text-[#1F2937] min-[420px]:text-lg sm:text-xl md:text-xl xl:text-2xl">{slide.heading}</h1>
        <p className="max-w-sm break-words text-[10px] leading-[1.35] text-[#4B5563] min-[420px]:text-[11px] min-[420px]:leading-[1.35] md:text-xs md:leading-[1.4]">{slide.description}</p>
        <Link href={slide.ctaUrl} className="mt-0.5 inline-flex w-fit max-w-full items-center self-start rounded-lg bg-white px-3 py-1.5 text-[10px] font-extrabold text-primary-900 shadow-md transition hover:-translate-y-0.5 hover:bg-[#E5E7EB] min-[420px]:text-[11px] md:mt-0.5 md:px-3.5 md:py-1.5 md:text-xs">{slide.ctaText}</Link>
      </div>
    </div>
    {/* Arrows sit over the artwork's right edge, vertically centred; the copy keeps
      clear of them so no wording is ever covered. */}
    <div className="absolute right-1 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-1 sm:right-1.5 sm:gap-1.5">
      <button onClick={previous} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white sm:h-8 sm:w-8" aria-label="Previous promotion"><MarketplaceIcon name="chevronLeft" className="h-3 w-3 sm:h-3.5 sm:w-3.5"/></button>
      <button onClick={next} className="flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white sm:h-8 sm:w-8" aria-label="Next promotion"><MarketplaceIcon name="chevronRight" className="h-3 w-3 sm:h-3.5 sm:w-3.5"/></button>
    </div>
    <div className="relative z-10 flex items-center justify-center gap-1.5 px-3 pb-1 pt-0">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show promotion ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className="flex h-5 w-5 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><span className={`h-1.5 rounded-full transition-all motion-reduce:transition-none ${dot === index ? 'w-5 bg-[#232F3E]' : 'w-1.5 bg-slate-500/45'}`}/></button>)}</div>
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

/** Shared sidebar/slider track — see the inline-style note in the render. */
const HERO_ROW_COLUMNS = 'clamp(112px, 23%, 320px) minmax(0, 1fr)';

export default function MarketplaceHero({ categories, categoriesUnavailable = false, onRetryCategories, streams, streamsUnavailable = false, vendors, config, loading = false, between }: {
  categories: HomeCategory[];
  categoriesUnavailable?: boolean;
  onRetryCategories?: () => void;
  streams: HomeLiveStream[];
  streamsUnavailable?: boolean;
  vendors: HomeVendor[];
  config?: MarketplaceHomepageConfig['hero'];
  loading?: boolean;
  between?: ReactNode;
}) {
  return <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2.5">
    {/* One row at every width: categories on the left, slider on the right.
        The slider determines the shared row height and the absolutely
        positioned sidebar fills it, so a long catalog scrolls its own list
        instead of stretching the row.

        The column track is an INLINE style on purpose. A Tailwind
        `grid-cols-[...]` utility only exists once the matching stylesheet
        loads; a stale cached CSS bundle (the service worker serves static
        assets stale-while-revalidate) left the markup with a class the sheet
        did not define, so the row fell back to one column and the catalog
        stacked above the slider. An inline track ships with the HTML and
        cannot drift from the stylesheet.

        One fluid clamp replaces the old per-breakpoint widths: ~23% of the
        row, never below 112px (phones) or above 320px (ultra-wide). */}
    <div
      data-testid="homepage-hero-row"
      className="grid w-full min-w-0 items-stretch gap-2 sm:gap-2.5"
      style={{ display: 'grid', gridTemplateColumns: HERO_ROW_COLUMNS }}
    >
      <div className="relative min-w-0">
        <CategorySidebar categories={categories} loading={loading && categories.length === 0} unavailable={categoriesUnavailable} onRetry={onRetryCategories}/>
      </div>
      <div className="min-w-0"><HeroCarousel config={config} loading={loading}/></div>
    </div>
    {/* Keep both existing sponsored banners, below the reference-style category
        + slider row rather than stealing width from either of them. */}
    <HeroAdBanners layout="row"/>
    {between}
    <LiveNow streams={streams} loading={loading} unavailable={streamsUnavailable}/>
    <VendorSubscriptions vendors={vendors}/>
  </div>;
}
