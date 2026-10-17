'use client';

import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { EnterpriseBanner, EnterpriseCreator, EnterpriseService } from './types';

export function ServicesSection({ services, loading }: { services: EnterpriseService[]; loading: boolean }) {
  return (
    <section aria-label="Services near you" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-50 text-primary-700"><MarketplaceIcon name="support" className="h-4 w-4" /></span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Services Near You</h2>
            <p className="text-[10px] text-slate-500">Mechanics, cleaners, photographers, tutors and more — book trusted professionals.</p>
          </div>
        </div>
        <Link href="/services" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-primary-50">Explore Services</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-28 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : services.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {services.slice(0, 6).map(service => (
            <Link key={service.id} href={service.id > 0 ? `/products/${service.id}` : '/services'} className="group rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-center transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50/60">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl shadow-sm ring-1 ring-slate-100">{service.icon}</span>
              <strong className="mt-2 block truncate text-[11px] text-slate-900">{service.name}</strong>
              <span className="mt-0.5 block truncate text-[9px] text-slate-500">{service.provider}{service.location ? ` · ${service.location}` : ''}</span>
              <span className="mt-1.5 flex items-center justify-center gap-1 text-[9px]"><span className="flex text-amber-400">★★★★★</span><b>{service.rating.toFixed(1)}</b><span className="text-slate-400">({service.reviews})</span></span>
              <span className="mt-2 inline-block rounded-lg bg-primary-700 px-2.5 py-1 text-[9px] font-bold text-white opacity-0 transition group-hover:opacity-100">Book Now</span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Service providers will appear as they publish listings.</div>}
    </section>
  );
}

export function CreatorSection({ creators, loading }: { creators: EnterpriseCreator[]; loading: boolean }) {
  return (
    <section aria-label="Discover creators" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Discover Creators</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Follow creators, shop their picks and watch them live.</p>
        </div>
        <Link href="/creator" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-primary-50">Creator Marketplace</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-40 min-w-[200px] animate-pulse rounded-2xl bg-slate-100" />)}</div>
      ) : creators.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {creators.map(creator => (
            <div key={creator.id} className="min-w-[200px] snap-start rounded-2xl border border-slate-200 bg-gradient-to-b from-white to-primary-50/50 p-4 text-center transition hover:-translate-y-0.5 hover:shadow-lg">
              <span className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary-600 to-primary-500 text-lg font-black text-white ring-4 ring-white shadow-lg">{creator.avatar ? <img src={creator.avatar} alt="" className="h-full w-full object-cover" /> : creator.initials}</span>
              <h3 className="mt-2 truncate text-xs font-extrabold text-slate-900">{creator.name}{creator.verified && <span className="ml-1 text-emerald-600" title="Verified creator">✓</span>}</h3>
              <p className="truncate text-[9px] text-slate-400">@{creator.handle}</p>
              <p className="mt-1 line-clamp-2 min-h-7 text-[9px] leading-3.5 text-slate-500">{creator.bio || 'WMPC creator'}</p>
              {creator.featuredProduct && <p className="mt-1.5 truncate text-[9px] font-bold text-primary-700">{creator.featuredProduct.name} · ₦{Number(creator.featuredProduct.price).toLocaleString()}</p>}
              <p className="mt-1 text-[9px] font-semibold text-slate-500">{creator.followers >= 1000 ? `${(creator.followers / 1000).toFixed(1)}K` : creator.followers} followers</p>
              <Link href="/creator" className="mt-2.5 block rounded-lg bg-primary-700 py-1.5 text-[9px] font-extrabold text-white transition hover:bg-primary-900">Follow</Link>
            </div>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Creators will appear as the creator marketplace grows.</div>}
    </section>
  );
}

export function DigitalMarketplace({ loading }: { loading: boolean }) {
  const items: Array<[string, string, string]> = [
    ['💿', 'Software', '/search?q=software'], ['🤖', 'AI Tools', '/ai-agents'], ['📄', 'Templates', '/search?q=templates'],
    ['🎓', 'Courses', '/search?q=courses'], ['📖', 'E-books', '/search?q=ebooks'], ['🎨', 'Design Assets', '/search?q=design assets'],
    ['🎵', 'Music', '/search?q=music'], ['⭐', 'Subscriptions', '/subscriptions'], ['💼', 'Freelance Services', '/services'],
  ];
  return (
    <section aria-label="Digital products and services" className="overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-primary-950 to-primary-950 p-5 text-white shadow-lg sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black tracking-tight">Digital Products &amp; Services</h2>
          <p className="mt-1 max-w-md text-[11px] text-primary-200">Software, AI tools, courses, e-books and freelance services — delivered instantly.</p>
        </div>
        <Link href="/products?productType=DIGITAL" className="rounded-xl bg-white px-5 py-2.5 text-[11px] font-extrabold text-primary-900 transition hover:bg-primary-50">Explore Digital Marketplace</Link>
      </div>
      {loading ? (
        <div className="mt-4 flex gap-3 overflow-hidden">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-16 min-w-28 animate-pulse rounded-xl bg-white/10" />)}</div>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-9">
          {items.map(item => (
            <Link key={item[1]} href={item[2]} className="group flex flex-col items-center gap-1.5 rounded-xl bg-white/8 px-2 py-3 text-center ring-1 ring-white/10 transition hover:bg-white/15">
              <span className="text-xl">{item[0]}</span>
              <span className="w-full truncate text-[9px] font-bold text-primary-100">{item[1]}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function FeaturedVendors({ banners, loading }: { banners: EnterpriseBanner[]; loading: boolean }) {
  return (
    <section aria-label="Featured vendors" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Featured Vendors</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Promoted placements from verified WMPC sellers.</p>
        </div>
        <Link href="/store" className="rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-primary-50">Advertise Your Store</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: 2 }).map((_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl bg-slate-100" />)}</div>
      ) : banners.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {banners.slice(0, 2).map((banner, index) => (
            <Link key={banner.id} href={banner.href} className="group relative overflow-hidden rounded-2xl bg-gradient-to-r from-primary-700 to-primary-800 p-5 text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
              <span className="absolute -right-6 -top-6 text-8xl text-white/10 transition group-hover:scale-110">{index === 0 ? '🏪' : '🎉'}</span>
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[8px] font-black uppercase tracking-widest backdrop-blur">Sponsored</span>
              <h3 className="mt-2 max-w-[75%] text-sm font-extrabold leading-snug">{banner.title}</h3>
              <p className="mt-1 max-w-[75%] text-[10px] text-primary-100">{banner.subtitle}</p>
              <span className="mt-3 inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[9px] font-extrabold text-primary-800 transition group-hover:bg-primary-50">Visit Store<MarketplaceIcon name="arrowRight" className="h-3 w-3" /></span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Vendors can purchase featured placements from the Seller Center.</div>}
    </section>
  );
}

export function GiftCardSection() {
  return (
    <section aria-label="Gift cards" className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 p-6 text-white shadow-lg sm:p-8">
      <div className="relative z-10 max-w-lg">
        <p className="text-[9px] font-black uppercase tracking-[0.25em] text-primary-200">WMPC Gift Cards</p>
        <h2 className="mt-2 text-2xl font-black leading-tight sm:text-3xl">Give Something They&apos;ll Love.</h2>
        <p className="mt-2 max-w-md text-xs leading-5 text-primary-100">Digital gift cards with custom amounts, scheduled delivery and a personal message — redeemable across the whole marketplace.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/gift-cards" className="rounded-xl bg-white px-6 py-3 text-xs font-extrabold text-primary-800 shadow-lg transition hover:-translate-y-0.5 hover:bg-primary-50">Buy a Gift Card</Link>
          <Link href="/gift-cards" className="rounded-xl border-2 border-white/40 px-6 py-3 text-xs font-extrabold text-white backdrop-blur transition hover:bg-white/10">Redeem a Card</Link>
        </div>
      </div>
      <div className="pointer-events-none absolute -right-8 -top-10 rotate-12 rounded-2xl bg-white/10 p-4 backdrop-blur-sm sm:right-10 sm:top-6">
        <div className="flex h-32 w-52 flex-col justify-between rounded-xl bg-gradient-to-br from-amber-300 via-primary-400 to-primary-500 p-3 shadow-2xl sm:h-36 sm:w-56">
          <span className="text-[10px] font-black uppercase tracking-widest text-white/90">WMPC Gift Card</span>
          <span className="text-xl font-black text-white drop-shadow">₦25,000</span>
          <span className="text-[8px] font-bold uppercase tracking-widest text-white/80">Windels Marketplace Community</span>
        </div>
      </div>
    </section>
  );
}
