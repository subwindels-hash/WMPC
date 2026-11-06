'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { formatMoney } from './preferences';
import type { SourcingHeroConfig } from './types';

// Category sidebar departments with fly-out submenu columns.
const DEPARTMENTS: Array<{ label: string; icon: string; columns: Array<{ heading: string; items: Array<[string, string]> }>; href: string }> = [
  { label: 'Fashion', icon: '👗', href: '/search?q=fashion', columns: [{ heading: "Women's Fashion", items: [['Dresses', '/search?q=dresses'], ['Tops', '/search?q=tops'], ['Jeans', '/search?q=jeans'], ['Skirts', '/search?q=skirts'], ['Activewear', '/search?q=activewear']] }, { heading: "Men's Fashion", items: [['Shirts', '/search?q=shirts'], ['Trousers', '/search?q=trousers'], ['Jackets', '/search?q=jackets'], ['Suits', '/search?q=suits']] }, { heading: 'Accessories', items: [['Bags', '/search?q=bags'], ['Jewelry', '/search?q=jewelry'], ['Watches', '/search?q=watches'], ['Belts', '/search?q=belts']] }] },
  { label: 'Electronics', icon: '📱', href: '/search?q=electronics', columns: [{ heading: 'Devices', items: [['Phones', '/search?q=phones'], ['Computers', '/search?q=computers'], ['Tablets', '/search?q=tablets'], ['Cameras', '/search?q=cameras']] }, { heading: 'Audio & TV', items: [['Audio', '/search?q=audio'], ['TVs', '/search?q=tv']] }, { heading: 'Accessories', items: [['Chargers', '/search?q=chargers'], ['Cases', '/search?q=cases']] }] },
  { label: 'Home & Living', icon: '🏠', href: '/search?q=home', columns: [{ heading: 'Home', items: [['Furniture', '/search?q=furniture'], ['Kitchen', '/search?q=kitchen'], ['Home Decor', '/search?q=home decor'], ['Bedding', '/search?q=bedding'], ['Lighting', '/search?q=lighting'], ['Appliances', '/search?q=appliances'], ['Garden', '/search?q=garden']] }] },
  { label: 'Beauty & Personal Care', icon: '💄', href: '/search?q=beauty', columns: [{ heading: 'Beauty', items: [['Skincare', '/search?q=skincare'], ['Hair', '/search?q=haircare'], ['Makeup', '/search?q=makeup'], ['Fragrance', '/search?q=fragrance'], ['Personal Care', '/search?q=personal care']] }] },
  { label: 'Automotive', icon: '🚗', href: '/search?q=automotive', columns: [{ heading: 'Automotive', items: [['Cars', '/search?q=cars'], ['Motorcycles', '/search?q=motorcycles'], ['Auto Parts', '/search?q=auto parts'], ['Accessories', '/search?q=car accessories'], ['Tires', '/search?q=tires'], ['Tools', '/search?q=tools']] }] },
  { label: 'Agriculture', icon: '🐄', href: '/animal-livestock', columns: [{ heading: 'Agriculture', items: [['Farm Equipment', '/search?q=farm equipment'], ['Seeds', '/search?q=seeds'], ['Fertilizer', '/search?q=fertilizer'], ['Livestock', '/animal-livestock'], ['Animal Feed', '/search?q=animal feed'], ['Agricultural Supplies', '/search?q=agriculture']] }] },
  { label: 'Industrial', icon: '🏭', href: '/search?q=industrial', columns: [{ heading: 'Industrial', items: [['Machinery', '/search?q=machinery'], ['Tools', '/search?q=tools'], ['Manufacturing Equipment', '/search?q=manufacturing'], ['Safety Equipment', '/search?q=safety equipment'], ['Electrical Equipment', '/search?q=electrical']] }] },
  { label: 'Food & Grocery', icon: '🍲', href: '/search?q=food', columns: [{ heading: 'Food & Grocery', items: [['Food', '/search?q=food'], ['Beverages', '/search?q=beverages'], ['Snacks', '/search?q=snacks'], ['Agricultural Produce', '/search?q=produce']] }] },
  { label: 'Sports', icon: '⚽', href: '/search?q=sports', columns: [{ heading: 'Sports', items: [['Fitness', '/search?q=fitness'], ['Sports Equipment', '/search?q=sports equipment'], ['Outdoor', '/search?q=outdoor']] }] },
  { label: 'Office', icon: '💼', href: '/search?q=office', columns: [{ heading: 'Office', items: [['Stationery', '/search?q=stationery'], ['Office Equipment', '/search?q=office equipment'], ['Furniture', '/search?q=office furniture'], ['Printing', '/search?q=printing']] }] },
  { label: 'Construction', icon: '🧱', href: '/search?q=construction', columns: [{ heading: 'Construction', items: [['Building Materials', '/search?q=building materials'], ['Plumbing', '/search?q=plumbing'], ['Electrical', '/search?q=electrical'], ['Hardware', '/search?q=hardware'], ['Construction Equipment', '/search?q=construction equipment']] }] },
  { label: 'Services', icon: '🛠️', href: '/services', columns: [{ heading: 'Services', items: [['Professional Services', '/services'], ['Logistics', '/delivery'], ['Repairs', '/search?q=repairs'], ['Digital Services', '/search?q=digital services'], ['Business Services', '/search?q=business services']] }] },
  { label: 'Animals & Pets', icon: '🐶', href: '/animal-livestock', columns: [{ heading: 'Animals & Pets', items: [['Pets', '/search?q=pets'], ['Animal Supplies', '/search?q=animal supplies'], ['Livestock', '/animal-livestock'], ['Farm Animals', '/animal-livestock']] }] },
];

export function CategorySidebar() {
  const [hovered, setHovered] = useState<number | null>(null);
  const current = hovered !== null ? DEPARTMENTS[hovered] : null;
  return (
    <aside className="relative z-30 hidden rounded-xl border border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] lg:block" aria-label="All categories" onMouseLeave={() => setHovered(null)}>
      <h2 className="rounded-t-xl border-b border-[#3a4553] bg-[#37475A] px-4 py-3 text-xs font-extrabold text-white">All Categories</h2>
      <ul className="py-1.5">
        {DEPARTMENTS.map((department, index) => (
          <li key={department.label} onMouseEnter={() => setHovered(index)}>
            <Link href={department.href} className="flex items-center gap-2.5 px-4 py-2 text-[11px] font-semibold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">
              <span className="text-base">{department.icon}</span>
              <span className="min-w-0 flex-1 truncate">{homepageCategoryLabel(department.label)}</span>
              <MarketplaceIcon name="chevronRight" className="h-3.5 w-3.5 shrink-0 text-[#CCCCCC]" />
            </Link>
          </li>
        ))}
      </ul>
      {current && (
        <div className="absolute left-full top-0 z-[85] ml-2 flex min-h-full w-[560px] gap-6 rounded-xl border border-[#3a4553] bg-[#232F3E] p-5 text-[#DDDDDD] shadow-2xl" role="menu" aria-label={`${current.label} categories`}>
          {current.columns.map(column => (
            <div key={column.heading} className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase tracking-widest text-white">{column.heading}</p>
              <ul className="mt-2 space-y-1.5">
                {column.items.map(([label, href]) => (
                  <li key={label}><Link href={href} className="text-[11px] font-medium text-[#DDDDDD] transition hover:text-white hover:underline">{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
          <div className="flex w-28 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-[#3a4553] bg-[#131A22] p-3 text-center text-white">
            <span className="text-2xl">{current.icon}</span>
            <span className="text-[9px] font-black uppercase tracking-widest text-[#DDDDDD]">New Arrivals · Best Sellers · Wholesale Deals</span>
            <Link href={current.href} className="rounded-lg border border-[#848688] bg-[#37475A] px-3 py-1.5 text-[9px] font-bold text-white transition-colors hover:bg-[#485769]">Shop {homepageCategoryLabel(current.label)}</Link>
          </div>
        </div>
      )}
    </aside>
  );
}

interface Slide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  image: string;
}

const DEFAULT_SLIDES: Slide[] = [
  { eyebrow: 'WINDELS MARKETPLACE MEGA SALE', heading: 'Millions of products. Incredible prices.', description: 'Wholesale, retail, live shopping and verified sellers — one marketplace community.', ctaText: 'Shop Now', ctaUrl: '/products', image: '/images/sourcing-hero-sale.jpg' },
  { eyebrow: 'WHOLESALE DIRECT', heading: 'Buy more. Save more.', description: 'Bulk prices, minimum order quantities and verified suppliers across supported markets.', ctaText: 'Explore Wholesale', ctaUrl: '/products?wholesale=1', image: '/images/sourcing-hero-wholesale.jpg' },
  { eyebrow: 'LIVE SHOPPING IS NOW ON WMPC', heading: 'Watch. Discover. Buy.', description: 'Join live shows from verified sellers and creators — shop while you watch.', ctaText: 'Watch Live', ctaUrl: '/live', image: '/images/sourcing-hero-live.jpg' },
  { eyebrow: 'LOCAL SELLERS. GLOBAL SHOPPING.', heading: 'Source locally. Reach globally.', description: 'Find local manufacturers, regional suppliers and international sourcing opportunities.', ctaText: 'Shop Near You', ctaUrl: '/store', image: '/images/sourcing-hero-wholesale.jpg' },
];

function slideIsLive(slide: Slide & { active?: boolean; startAt?: string; endAt?: string }): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

function toSlides(config?: SourcingHeroConfig): Slide[] {
  if (Array.isArray(config?.slides) && config.slides.length) {
    const slides = config.slides
      .map((item: any): Slide => ({ eyebrow: item.eyebrow || 'WINDELS MARKETPLACE MEGA SALE', heading: item.heading || 'Millions of products. Incredible prices.', description: item.description || '', ctaText: item.ctaText || 'Shop Now', ctaUrl: item.ctaUrl || '/products', image: item.image || '/images/sourcing-hero-sale.jpg' }))
      .filter(slideIsLive);
    if (slides.length) return slides;
  }
  if (config?.heading) {
    return [{ eyebrow: config.eyebrow || 'WINDELS MARKETPLACE MEGA SALE', heading: config.heading, description: config.description || '', ctaText: config.ctaText || 'Shop Now', ctaUrl: config.ctaUrl || '/products', image: config.image || '/images/sourcing-hero-sale.jpg' }, ...DEFAULT_SLIDES.slice(1)];
  }
  return DEFAULT_SLIDES;
}

function HeroSkeleton() {
  return <section aria-label="Loading promotions" className="relative min-h-[340px] overflow-hidden rounded-xl bg-slate-100"><div className="absolute inset-0 animate-pulse bg-gradient-to-r from-slate-200 via-white to-slate-200" /></section>;
}

export function SourcingCarousel({ config, loading = false }: { config?: SourcingHeroConfig; loading?: boolean }) {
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
      className="relative flex flex-col overflow-hidden rounded-xl border border-[#9CA3AF] wmpc-metallic-silver shadow-lg"
      aria-roledescription="carousel"
      aria-label="Marketplace campaigns"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <Image src={slide.image} alt={`${slide.heading} — WMPC marketplace promotion`} fill priority sizes="(max-width: 1024px) 100vw, 56vw" className="object-cover object-center" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#E5E7EB]/95 via-[#C0C0C0]/80 to-[#C0C0C0]/25" />
      <div className="relative z-10 flex min-h-[300px] w-full min-w-0 max-w-full flex-1 flex-col justify-center px-6 pb-6 pr-14 pt-10 sm:max-w-[70%] sm:px-10 sm:pr-14">
        <p className="break-words text-[10px] font-black uppercase tracking-[0.22em] text-[#374151]">{slide.eyebrow}</p>
        <h1 className="mt-2 break-words text-xl font-black leading-[1.15] tracking-tight text-[#1F2937] sm:text-2xl xl:text-3xl">{slide.heading}</h1>
        <p className="mt-3 max-w-md break-words text-xs leading-5 text-[#4B5563] sm:text-sm">{slide.description}</p>
        <Link href={slide.ctaUrl} className="mt-5 inline-flex w-fit max-w-full items-center self-start rounded-xl bg-white px-6 py-3 text-xs font-extrabold text-slate-900 shadow-lg transition hover:-translate-y-0.5 hover:bg-[#E5E7EB]">{slide.ctaText}</Link>
      </div>
      {/* Arrows sit over the artwork's right edge, vertically centred, clear of the copy column. */}
      <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col gap-2">
        <button onClick={() => setIndex(value => (value - 1 + slides.length) % slides.length)} aria-label="Previous campaign" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
        <button onClick={() => setIndex(value => (value + 1) % slides.length)} aria-label="Next campaign" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
        <button onClick={() => setPaused(value => !value)} aria-label={paused ? 'Resume rotation' : 'Pause rotation'} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-[#1F2937] shadow-sm backdrop-blur transition hover:bg-white">{paused ? <MarketplaceIcon name="play" className="h-3.5 w-3.5" /> : <span className="flex gap-0.5"><span className="h-2.5 w-0.5 rounded bg-[#232F3E]" /><span className="h-2.5 w-0.5 rounded bg-[#232F3E]" /></span>}</button>
      </div>
      <div className="relative z-10 flex items-center justify-center gap-2 px-4 pb-4 pt-1">{slides.map((_, dot) => <button key={dot} onClick={() => setIndex(dot)} aria-label={`Show campaign ${dot + 1}`} aria-current={dot === index ? 'true' : undefined} className={`h-1.5 rounded-full transition-all ${dot === index ? 'w-6 bg-[#232F3E]' : 'w-1.5 bg-slate-500/45'}`} />)}</div>
    </section>
  );
}

export function AccountPanel({ walletBalance }: { walletBalance: number | null }) {
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const name = user?.firstName || 'Guest';
  return (
    <aside className="hidden min-h-[340px] rounded-xl border border-slate-200 bg-white p-4 shadow-sm xl:flex xl:flex-col" aria-label="Account panel">
      {isAuthenticated ? (
        <>
          <p className="text-xs font-extrabold text-slate-900">Welcome back, {name}</p>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            {[['My Orders', '/orders'], ['Wishlist', '/wishlist'], ['Messages', '/messages'], ['Coupons', '/vendor/coupons'], ['Wallet', '/wallet'], ['Followed Sellers', '/store'], ['Recently Viewed', '/products']].map(([label, href]) => (
              <Link key={label} href={href} className="rounded-lg bg-slate-50 px-2.5 py-2 text-[10px] font-semibold text-slate-700 transition hover:bg-[#E5E7EB] hover:text-primary-700">{label}</Link>
            ))}
          </div>
          <p className="mt-4 border-t border-slate-100 pt-3 text-[9px] font-black uppercase tracking-widest text-slate-400">Orders</p>
          <div className="mt-2 space-y-1.5">
            {[['To Pay', '/orders'], ['Processing', '/orders'], ['Shipped', '/orders'], ['Delivered', '/orders'], ['Returns', '/orders']].map(([label, href], index) => (
              <Link key={label} href={href} className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-50">
                {label}<span className="rounded-full bg-slate-100 px-1.5 text-[8px] font-bold text-slate-500">{index === 0 ? walletBalance !== null ? '—' : 'Sign in' : '—'}</span>
              </Link>
            ))}
          </div>
        </>
      ) : (
        <div className="flex flex-1 flex-col justify-center text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#A8B0BA] wmpc-metallic-silver text-2xl">👋</span>
          <h2 className="mt-3 text-sm font-extrabold text-slate-900">Welcome to Windels Marketplace Community</h2>
          <p className="mt-1 text-[10px] text-slate-500">Sign in to get personalized recommendations and exclusive deals.</p>
          <div className="mt-4 space-y-2">
            <Link href="/login" className="block rounded-lg bg-primary-700 py-2.5 text-xs font-extrabold text-white transition hover:bg-primary-900">Sign In</Link>
            <Link href="/register" className="block rounded-lg border-2 border-primary-200 py-2.5 text-xs font-extrabold text-primary-700 transition hover:bg-[#E5E7EB]">Create Account</Link>
            <Link href="/vendor" className="block rounded-lg border-2 border-slate-200 py-2.5 text-xs font-extrabold text-slate-700 transition hover:bg-slate-50">Become a Seller</Link>
          </div>
          <ul className="mt-4 space-y-1.5 text-left">
            {['Secure checkout', 'Seller protection', 'Personalized recommendations', 'Exclusive deals'].map(benefit => (
              <li key={benefit} className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500"><span className="text-emerald-600">✓</span>{benefit}</li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}

export default function SourcingHero({ config, walletBalance, loading = false }: { config?: SourcingHeroConfig; walletBalance: number | null; loading?: boolean }) {
  return (
    <div className="grid gap-3 lg:grid-cols-[215px_minmax(0,1fr)] xl:grid-cols-[215px_minmax(0,1fr)_270px]">
      <CategorySidebar />
      <SourcingCarousel config={config} loading={loading} />
      <AccountPanel walletBalance={walletBalance} />
    </div>
  );
}

export function QuickServices() {
  const services: Array<[string, string, string]> = [
    ['✓', 'Verified Sellers', '/store'], ['📦', 'Wholesale Deals', '/products?wholesale=1'], ['⚡', 'Flash Sales', '/products?deals=1'],
    ['🚚', 'Free/Low-Cost Shipping', '/delivery'], ['🔒', 'Secure Payments', '/security'], ['🛡️', 'Buyer Protection', '/trust-reputation'],
    ['🆕', 'New Arrivals', '/products?sort=newest'], ['📍', 'Local Sellers', '/store'], ['🔴', 'Livestream Shopping', '/live'], ['🏪', 'Become a Seller', '/vendor'],
  ];
  return (
    <section aria-label="Quick services" className="rounded-xl border border-slate-200 bg-white px-2 py-3 shadow-sm">
      <div className="grid grid-cols-5 gap-1 lg:grid-cols-10">
        {services.map(([icon, label, href]) => (
          <Link key={label} href={href} className="group flex min-w-0 flex-col items-center gap-1 rounded-lg px-1 py-2 text-center transition hover:bg-[#E5E7EB]">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-slate-50 to-[#E5E7EB] text-lg ring-1 ring-slate-200 transition group-hover:ring-slate-400">{icon}</span>
            <span className="w-full truncate text-[9px] font-semibold text-slate-700 group-hover:text-primary-700">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function PromoBannerStrip() {
  return (
    <section aria-label="Marketplace promotion" className="relative overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver px-5 py-6 text-[#1F2937] shadow-lg sm:px-8">
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-[#374151]">Weekend Sale · Back to School · Vendor Festival</p>
          <h2 className="mt-1.5 text-xl font-black tracking-tight sm:text-2xl">Marketplace promotions, managed by admins</h2>
          <p className="mt-1 max-w-md text-[11px] text-[#4B5563]">Scheduled campaigns from the WMPC announcement &amp; promotion engine appear here.</p>
        </div>
        <Link href="/products?deals=1" className="rounded-xl bg-[#232F3E] px-6 py-3 text-xs font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#37475A]">See All Promotions</Link>
      </div>
      <span className="pointer-events-none absolute -bottom-10 -right-6 text-[10rem] text-white/35">%</span>
    </section>
  );
}

export function WalletHint({ balance }: { balance: number | null }) {
  if (balance === null) return null;
  return <span className="sr-only">Wallet balance {formatMoney(balance)}</span>;
}
