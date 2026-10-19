'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { usePrefersReducedMotion } from './ChristmasAtmosphere';
import { countdownTarget, liveSlides } from './campaign';
import type { ChristmasCampaignConfig, ChristmasHeroConfig, ChristmasHeroSlide } from './types';

/* ------------------------------------------------------------------ */
/* §14 + §15 + §16 — Christmas hero carousel & Mega Sale card          */
/* ------------------------------------------------------------------ */

const DEFAULT_SLIDES: ChristmasHeroSlide[] = [
  { eyebrow: 'WMPC CHRISTMAS — SEASON OF JOY', heading: 'Merry Christmas', subheading: '& Happy New Year!', description: 'Celebrate the season of joy with amazing deals, special offers and everything you love — all in one place.', ctaText: 'Shop Christmas Deals', ctaUrl: '/products?deals=1', image: '/images/christmas-hero-tree.jpg' },
  { eyebrow: 'LIMITED TIME ONLY', heading: 'Christmas Mega Sale', subheading: 'Up to 50% OFF', description: 'Thousands of festive deals from verified WMPC vendors — while stocks last.', ctaText: 'Shop the Sale', ctaUrl: '/products?deals=1', image: '/images/christmas-hero-sale.jpg' },
  { eyebrow: 'CHRISTMAS GIFT GUIDE', heading: 'Give the Perfect Gift', subheading: 'Discover gifts for everyone.', description: 'Curated gift collections for her, him, kids, parents and every budget.', ctaText: 'Explore Gift Guide', ctaUrl: '/search?q=christmas gifts', image: '/images/christmas-hero-gifts.jpg' },
  { eyebrow: 'HOME FOR CHRISTMAS', heading: 'Christmas Home Decor', subheading: 'Make your home magical.', description: 'Trees, lights, ornaments, wreaths and table settings from trusted sellers.', ctaText: 'Shop Decor', ctaUrl: '/search?q=christmas decorations', image: '/images/christmas-hero-decor.jpg' },
  { eyebrow: 'NEW YEAR CAMPAIGN', heading: 'New Year Deals', subheading: 'Start the new year with amazing savings.', description: 'Fresh-start savings across electronics, fashion, home and groceries.', ctaText: 'Shop New Year Deals', ctaUrl: '/products?deals=1', image: '/images/christmas-hero-newyear.jpg' },
];

function HeroSkeleton() {
  return (
    <section aria-label="Loading Christmas campaign" className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="h-[22rem] animate-pulse rounded-3xl bg-emerald-900/10 sm:h-[26rem]" />
      <div className="hidden h-[26rem] animate-pulse rounded-3xl bg-red-900/10 lg:block" />
    </section>
  );
}

export function ChristmasMegaSaleCard({ config }: { config?: ChristmasHeroConfig }) {
  const mega = config?.megaSale;
  if (mega?.enabled === false) return null;
  return (
    <aside
      aria-label="Christmas Mega Sale"
      className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br from-[#c1121f] via-[#9b0f1c] to-[#5c0a13] p-6 text-white shadow-2xl ring-1 ring-amber-300/30"
    >
      <span className="pointer-events-none absolute -right-8 -top-10 text-[9rem] leading-none text-white/5" aria-hidden="true">🎁</span>
      <span className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_top,rgba(255,209,102,0.35),transparent_70%)]" aria-hidden="true" />
      <div className="relative">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-amber-200 ring-1 ring-amber-300/40">
          🎄 WMPC Exclusive
        </span>
        <h2 className="mt-3 text-2xl font-black leading-tight tracking-tight">{mega?.title || 'Christmas Mega Sale'}</h2>
        <p className="mt-4 text-[11px] font-black uppercase tracking-[0.3em] text-amber-200">{mega?.kicker || 'UP TO'}</p>
        <p className="bg-gradient-to-b from-amber-200 to-amber-400 bg-clip-text text-6xl font-black leading-none tracking-tighter text-transparent drop-shadow-sm sm:text-7xl">
          {mega?.amount || '50% OFF'}
        </p>
        <p className="mt-3 text-xs font-semibold text-red-100">{mega?.note || 'Limited time only!'}</p>
      </div>
      <Link
        href={mega?.ctaUrl || '/products?deals=1'}
        className="relative mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 to-amber-500 px-6 py-3.5 text-sm font-black text-[#5c0a13] shadow-lg transition hover:-translate-y-0.5 hover:from-amber-200 hover:to-amber-400"
      >
        {mega?.ctaText || 'Shop Now'}<MarketplaceIcon name="arrowRight" className="h-4 w-4" />
      </Link>
      <div className="relative mt-3 flex items-center justify-center gap-3 text-[9px] font-bold text-red-100" aria-hidden="true">
        <span>🎅 Verified vendors</span><span>·</span><span>🚚 Free delivery ₦25k+</span>
      </div>
    </aside>
  );
}

export function ChristmasHero({ config, loading = false }: { config?: ChristmasHeroConfig; loading?: boolean }) {
  const reducedMotion = usePrefersReducedMotion();
  const slides = useMemo(() => {
    const scheduled = liveSlides(config?.slides);
    if (scheduled.length) return scheduled;
    if (config?.heading) return [config as ChristmasHeroSlide, ...DEFAULT_SLIDES.slice(1)];
    return DEFAULT_SLIDES;
  }, [config]);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStart = useRef<number | null>(null);

  useEffect(() => { setIndex(0); }, [slides.length]);

  useEffect(() => {
    if (paused || reducedMotion || slides.length <= 1) return;
    const timer = setInterval(() => setIndex(value => (value + 1) % slides.length), 7000);
    return () => clearInterval(timer);
  }, [paused, reducedMotion, slides.length]);

  if (loading) return <HeroSkeleton />;
  const slide = slides[Math.min(index, slides.length - 1)];

  function swipe(delta: number) {
    if (Math.abs(delta) < 48) return;
    setIndex(value => (value + (delta < 0 ? 1 : -1) + slides.length) % slides.length);
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]" aria-label="Christmas campaigns">
      <div
        className="relative min-h-[22rem] overflow-hidden rounded-3xl bg-[#07240f] shadow-2xl ring-1 ring-emerald-900/40 sm:min-h-[26rem]"
        aria-roledescription="carousel"
        aria-label="Christmas hero carousel"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onTouchStart={event => { touchStart.current = event.touches[0].clientX; }}
        onTouchEnd={event => { if (touchStart.current !== null) swipe(event.changedTouches[0].clientX - touchStart.current); touchStart.current = null; }}
      >
        {slide.video ? (
          <video
            src={slide.video}
            poster={slide.image}
            autoPlay={!reducedMotion}
            muted
            loop
            playsInline
            aria-label={`${slide.heading} campaign video`}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <Image
            src={slide.image || '/images/christmas-hero-tree.jpg'}
            alt={`${slide.heading ?? 'Merry Christmas'} — festive products from trusted WMPC sellers`}
            fill
            priority={index === 0}
            sizes="(max-width: 1024px) 100vw, 74vw"
            className="object-cover object-center"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#04170a]/95 via-[#07240f]/72 to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_28%,rgba(255,196,84,0.30),transparent_58%)]" aria-hidden="true" />

        <div className="relative z-10 flex min-h-[22rem] flex-col justify-center px-6 py-10 sm:min-h-[26rem] sm:px-10 lg:px-14">
          <div className="min-w-0 max-w-full sm:max-w-xl">
            <p className="inline-flex max-w-full items-center gap-2 break-words rounded-full bg-white/10 px-3 py-1 text-[9px] font-black uppercase tracking-[0.22em] text-amber-200 ring-1 ring-amber-300/30 backdrop-blur">
              {slide.eyebrow || 'WMPC CHRISTMAS'}
            </p>
            <h1 className="mt-4 break-words text-4xl font-black leading-[0.95] tracking-tight text-white drop-shadow-lg sm:text-6xl lg:text-7xl">
              {slide.heading || 'Merry Christmas'}
            </h1>
            {slide.subheading && (
              <p className="mt-2 bg-gradient-to-r from-amber-200 via-amber-300 to-amber-500 bg-clip-text text-xl font-black tracking-tight text-transparent sm:text-3xl">
                {slide.subheading}
              </p>
            )}
            {slide.description && (
              <p className="mt-4 max-w-md break-words text-xs leading-5 text-emerald-50/90 sm:text-sm sm:leading-6">{slide.description}</p>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href={slide.ctaUrl || '/products?deals=1'}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-[#c1121f] to-[#9b0f1c] px-7 py-3.5 text-sm font-black text-white shadow-xl ring-1 ring-amber-300/30 transition hover:-translate-y-0.5 hover:shadow-2xl"
              >
                {slide.ctaText || 'Shop Christmas Deals'}<MarketplaceIcon name="arrowRight" className="h-4 w-4" />
              </Link>
              {slide.ctaSecondaryText && (
                <Link href={slide.ctaSecondaryUrl || '/products'} className="inline-flex items-center gap-2 rounded-2xl border-2 border-white/35 px-6 py-3.5 text-sm font-black text-white backdrop-blur transition hover:bg-white/10">
                  {slide.ctaSecondaryText}
                </Link>
              )}
            </div>
          </div>
        </div>

        {slides.length > 1 && (
          <>
            {/* Phones: the controls sit under the copy, never on top of it.
                md+ has room to float them in the corners of the artwork. */}
            <div className="relative z-20 mt-1 flex items-center justify-center gap-3 px-6 pb-5 md:contents">
              <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} aria-label="Previous campaign" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 md:absolute md:right-[3.375rem] md:top-3 md:h-9 md:w-9 z-20"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
              <div className="z-20 flex items-center gap-2 md:absolute md:bottom-4 md:left-1/2 md:-translate-x-1/2">
                {slides.map((_, dot) => (
                  <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-7 bg-amber-300' : 'w-1.5 bg-white/50 hover:bg-white/80'}`} />
                ))}
              </div>
              <button onClick={() => setIndex(value => (value + 1) % slides.length)} aria-label="Next campaign" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 md:absolute md:right-3 md:top-3 md:h-9 md:w-9 z-20"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
              <button onClick={() => setPaused(value => !value)} aria-label={paused ? 'Resume carousel' : 'Pause carousel'} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60 md:absolute md:right-[6rem] md:top-3 md:h-9 md:w-9 z-20">
                {paused ? <MarketplaceIcon name="play" className="h-3.5 w-3.5" /> : <span className="flex gap-0.5" aria-hidden="true"><span className="h-2.5 w-0.5 rounded bg-white" /><span className="h-2.5 w-0.5 rounded bg-white" /></span>}
              </button>
            </div>
          </>
        )}
      </div>

      <ChristmasMegaSaleCard config={config} />
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §48 — Christmas countdown (dynamic; driven by the campaign dates)   */
/* ------------------------------------------------------------------ */

function useCampaignCountdown(target: string | null) {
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

export function ChristmasCountdown({ campaign }: { campaign?: ChristmasCampaignConfig }) {
  const target = countdownTarget(campaign);
  const left = useCampaignCountdown(target);
  if (!target || left === null) return null;

  const days = Math.floor(left / 86_400_000);
  const hours = Math.floor((left % 86_400_000) / 3_600_000);
  const minutes = Math.floor((left % 3_600_000) / 60_000);
  const seconds = Math.floor((left % 60_000) / 1000);
  const units: Array<[number, string]> = [[days, 'Days'], [hours, 'Hours'], [minutes, 'Minutes'], [seconds, 'Seconds']];
  const pad = (value: number) => String(value).padStart(2, '0');

  return (
    <section
      aria-label="Christmas campaign countdown"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#0b3d20] via-[#14532d] to-[#0b3d20] px-5 py-6 text-center text-white shadow-lg ring-1 ring-amber-300/25 sm:px-8"
    >
      <span className="pointer-events-none absolute -left-6 -top-8 text-8xl text-white/5" aria-hidden="true">🎄</span>
      <span className="pointer-events-none absolute -bottom-10 -right-6 text-8xl text-white/5" aria-hidden="true">🎁</span>
      <p className="relative text-[10px] font-black uppercase tracking-[0.28em] text-amber-300">🎅 Hurry — the season ends soon</p>
      <h2 className="relative mt-2 text-xl font-black tracking-tight sm:text-2xl">{campaign?.countdownLabel || 'Christmas Mega Sale Ends In'}</h2>
      <div className="relative mt-5 flex flex-wrap items-center justify-center gap-2 sm:gap-4" role="timer" aria-live="off" aria-label={`${days} days, ${hours} hours, ${minutes} minutes, ${seconds} seconds remaining`}>
        {units.map(([value, label], position) => (
          <span key={label} className="flex items-center gap-2 sm:gap-4">
            {position > 0 && <span className="text-xl font-black text-amber-300/60" aria-hidden="true">:</span>}
            <span className="flex min-w-[4.25rem] flex-col items-center rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15 backdrop-blur sm:min-w-[5.5rem] sm:px-4 sm:py-3">
              <b className="text-2xl font-black tabular-nums text-amber-200 sm:text-4xl">{pad(value)}</b>
              <span className="mt-0.5 text-[8px] font-black uppercase tracking-[0.18em] text-emerald-100/80 sm:text-[9px]">{label}</span>
            </span>
          </span>
        ))}
      </div>
      <Link href="/products?deals=1" className="relative mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 px-6 py-3 text-xs font-black text-[#5c0a13] shadow-lg transition hover:-translate-y-0.5">
        Shop Before It Ends<MarketplaceIcon name="arrowRight" className="h-4 w-4" />
      </Link>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §17 — Christmas benefits bar                                        */
/* ------------------------------------------------------------------ */

const BENEFITS: Array<{ icon: string; title: string; text: string }> = [
  { icon: '🚚', title: 'Free Delivery', text: 'On orders over ₦25,000' },
  { icon: '🔒', title: 'Secure Payments', text: '100% safe & secure' },
  { icon: '🛡️', title: 'Buyer Protection', text: 'Shop with confidence' },
  { icon: '🎁', title: 'Easy Returns', text: '7-day return policy' },
  { icon: '🎧', title: '24/7 Support', text: "We're here to help" },
];

export function ChristmasBenefits() {
  return (
    <section aria-label="Christmas shopping benefits" className="rounded-3xl border border-red-100 bg-white p-3 shadow-lg sm:p-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {BENEFITS.map(benefit => (
          <div key={benefit.title} className="flex items-center gap-2.5 rounded-2xl bg-gradient-to-br from-red-50/70 to-emerald-50/60 px-3 py-3 ring-1 ring-red-100/60">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-lg shadow-sm ring-1 ring-red-100" aria-hidden="true">{benefit.icon}</span>
            <span className="min-w-0">
              <strong className="block truncate text-[11px] font-black text-slate-900">{benefit.title}</strong>
              <span className="block truncate text-[9px] text-slate-500">{benefit.text}</span>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §18 — Christmas quick shopping cards                                */
/* ------------------------------------------------------------------ */

const QUICK_CARDS: Array<{ title: string; text: string; cta: string; href: string; emoji: string; image: string; tone: string }> = [
  { title: 'GIFTS FOR EVERYONE', text: 'Find the perfect gift for your loved ones.', cta: 'Shop Gifts', href: '/search?q=christmas gifts', emoji: '🎁', image: '/images/christmas-hero-gifts.jpg', tone: 'from-[#c1121f]/90 to-[#5c0a13]/95' },
  { title: 'CHRISTMAS DEALS', text: 'Amazing discounts just for you.', cta: 'Shop Deals', href: '/products?deals=1', emoji: '⚡', image: '/images/christmas-hero-sale.jpg', tone: 'from-[#9b0f1c]/90 to-[#3d0810]/95' },
  { title: 'DECORATE YOUR HOME', text: 'Make your home merry and bright.', cta: 'Shop Decor', href: '/search?q=christmas decorations', emoji: '🎄', image: '/images/christmas-hero-decor.jpg', tone: 'from-[#14532d]/90 to-[#04170a]/95' },
  { title: 'CHRISTMAS FASHION', text: 'Look your best this holiday season.', cta: 'Shop Fashion', href: '/search?q=christmas fashion', emoji: '🧣', image: '/images/christmas-hero-newyear.jpg', tone: 'from-[#7a4a10]/90 to-[#2b1704]/95' },
  { title: 'HOLIDAY ESSENTIALS', text: 'Everything you need for the holidays.', cta: 'Shop Now', href: '/search?q=holiday essentials', emoji: '✨', image: '/images/christmas-hero-tree.jpg', tone: 'from-[#0b3d20]/90 to-[#04170a]/95' },
];

export function ChristmasQuickCards() {
  return (
    <section aria-label="Christmas quick shopping" className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      {QUICK_CARDS.map((card, index) => (
        <Link
          key={card.title}
          href={card.href}
          className="group relative flex min-h-44 flex-col justify-end overflow-hidden rounded-2xl p-4 text-white shadow-lg ring-1 ring-white/10 transition hover:-translate-y-1 hover:shadow-2xl"
        >
          <Image src={card.image} alt="" fill loading="lazy" sizes="(max-width: 640px) 45vw, 19vw" className="object-cover transition duration-500 group-hover:scale-105" />
          <span className={`absolute inset-0 bg-gradient-to-t ${card.tone}`} aria-hidden="true" />
          <span className="relative">
            <span className="text-2xl" aria-hidden="true">{card.emoji}</span>
            <strong className="mt-1.5 block text-[11px] font-black uppercase leading-tight tracking-wide">{card.title}</strong>
            <span className="mt-1 block text-[10px] leading-4 text-white/80">{card.text}</span>
            <span className="mt-2.5 inline-flex items-center gap-1 rounded-full bg-amber-300 px-3 py-1.5 text-[9px] font-black text-[#5c0a13] transition group-hover:bg-amber-200">
              {card.cta}<MarketplaceIcon name="arrowRight" className="h-3 w-3" />
            </span>
          </span>
          {index === 0 && <span className="absolute right-2 top-2 rounded-full bg-amber-300 px-2 py-0.5 text-[8px] font-black text-[#5c0a13]">TOP PICK</span>}
        </Link>
      ))}
    </section>
  );
}
