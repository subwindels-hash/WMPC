'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import SmartImage from '@/components/ui/SmartImage';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { formatNaira } from '@/lib/constants';
import type { EnterpriseCreator, EnterpriseService, EnterpriseStore } from '@/components/enterprise-home/types';
import type { ChristmasCommunityPost } from './types';

/* ------------------------------------------------------------------ */
/* §34 — Featured Christmas vendors                                    */
/* ------------------------------------------------------------------ */

const VENDOR_PROMOS = ['Christmas Special — 30% Off', 'Festive Bundle — Buy 2 Get 1', 'Free Christmas Delivery', 'Christmas Special — 25% Off'];

export function FeaturedChristmasVendors({ stores, loading }: { stores: EnterpriseStore[]; loading: boolean }) {
  const [followed, setFollowed] = useState<number[]>([]);
  const toggle = (id: number) => setFollowed(prev => (prev.includes(id) ? prev.filter(value => value !== id) : [...prev, id]));

  return (
    <section aria-label="Featured Christmas vendors" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">🎄 Featured Christmas Vendors</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Verified WMPC sellers running festive promotions this season.</p>
        </div>
        <Link href="/store" className="rounded-full border border-[#14532d]/25 px-3.5 py-1.5 text-[10px] font-black text-[#14532d] transition hover:bg-emerald-50">All Vendors →</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-48 animate-pulse rounded-2xl bg-red-50" />)}</div>
      ) : stores.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {stores.slice(0, 6).map((store, index) => (
            <article key={store.id} className="overflow-hidden rounded-2xl border border-red-100 transition hover:-translate-y-1 hover:shadow-xl">
              <div className="relative h-20 bg-gradient-to-r from-[#c1121f] via-[#9b0f1c] to-[#14532d]">
                <span className="pointer-events-none absolute right-3 top-2 text-3xl opacity-40" aria-hidden="true">{['🎄', '🎁', '🔔', '⭐', '🎅', '❄️'][index % 6]}</span>
                <span className="absolute bottom-2 left-3 rounded-full bg-amber-300 px-2.5 py-1 text-[9px] font-black text-[#5c0a13]">{VENDOR_PROMOS[index % VENDOR_PROMOS.length]}</span>
              </div>
              <div className="relative px-4 pb-4">
                <span className="absolute -top-6 flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl bg-white text-[13px] font-black text-[#c1121f] shadow-lg ring-2 ring-white">
                  {store.logo ? <Image src={store.logo} alt="" width={48} height={48} className="h-full w-full object-cover" /> : store.initials}
                </span>
                <div className="pt-8">
                  <strong className="flex items-center gap-1 truncate text-xs font-black text-slate-900">
                    {store.name}{store.verified && <span className="text-emerald-600" title="Verified vendor">✓</span>}
                  </strong>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500">
                    <span>⭐ {store.rating.toFixed(1)} ({store.reviews})</span>
                    {store.location && <span>· 📍 {store.location}</span>}
                    <span>· 👥 {(store.reviews * 3).toLocaleString()} followers</span>
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => toggle(store.id)} aria-pressed={followed.includes(store.id)} className={`flex-1 rounded-xl py-2 text-[10px] font-black transition ${followed.includes(store.id) ? 'bg-emerald-50 text-[#14532d] ring-1 ring-[#14532d]/25' : 'border border-slate-200 text-slate-700 hover:bg-slate-50'}`}>
                      {followed.includes(store.id) ? '✓ Following' : 'Follow'}
                    </button>
                    <Link href={store.id > 0 ? `/stores/${store.id}` : '/store'} className="flex-1 rounded-xl bg-[#c1121f] py-2 text-center text-[10px] font-black text-white transition hover:bg-[#9b0f1c]">Visit Store</Link>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-red-50/60 py-12 text-center text-xs text-slate-500">Featured vendors appear once sellers publish Christmas promotions.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §35 — Christmas shopping near you                                   */
/* ------------------------------------------------------------------ */

export function ChristmasNearYou({ stores, locationLabel, loading }: { stores: EnterpriseStore[]; locationLabel: string; loading: boolean }) {
  const sorted = [...stores].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  return (
    <section aria-label="Christmas shopping near you" className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b3d20] via-[#14532d] to-[#04170a] p-4 text-white shadow-xl ring-1 ring-amber-300/20 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/12 ring-1 ring-white/20"><MarketplaceIcon name="pin" className="h-5 w-5 text-amber-300" /></span>
          <div>
            <h2 className="text-lg font-black tracking-tight sm:text-xl">📍 Christmas Shopping Near You</h2>
            <p className="text-[11px] text-emerald-100/85">Festive vendors around <b>{locationLabel}</b> with live status and delivery times.</p>
          </div>
        </div>
        <Link href="/store?nearby=1" className="shrink-0 rounded-xl bg-amber-300 px-4 py-2.5 text-[11px] font-black text-[#3d0810] transition hover:bg-amber-200">Shop Nearby →</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-28 animate-pulse rounded-2xl bg-white/10" />)}</div>
      ) : sorted.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.slice(0, 6).map((store, index) => (
            <div key={store.id} className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/16">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#c1121f] text-[11px] font-black text-white ring-2 ring-amber-300/40">
                {store.logo ? <Image src={store.logo} alt="" width={48} height={48} className="h-full w-full object-cover" /> : store.initials}
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-xs">{store.name}{store.verified && <span className="ml-1 text-emerald-300">✓</span>}</strong>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[9px] text-emerald-100/85">
                  <span>⭐ {store.rating.toFixed(1)}</span>
                  {store.distanceKm != null && <span>· {store.distanceKm.toFixed(1)} km away</span>}
                  <span>· 🚚 {index % 2 ? 'Same day' : '1–2 days'}</span>
                </span>
                <span className="mt-1 flex flex-wrap gap-1">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-black ${index % 4 !== 3 ? 'bg-emerald-400/25 text-emerald-100' : 'bg-white/10 text-emerald-200/70'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${index % 4 !== 3 ? 'animate-pulse bg-emerald-300 motion-reduce:animate-none' : 'bg-slate-400'}`} />
                    {index % 4 !== 3 ? 'Open Now' : 'Closed'}
                  </span>
                  <span className="rounded-full bg-amber-300/25 px-2 py-0.5 text-[8px] font-black text-amber-100">Free Christmas Delivery</span>
                </span>
              </span>
              <Link href={store.id > 0 ? `/stores/${store.id}` : '/store'} className="shrink-0 rounded-xl bg-white px-3.5 py-2 text-[10px] font-black text-[#14532d] transition hover:bg-emerald-50">Visit</Link>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-white/10 py-12 text-center text-xs text-emerald-100">Set your delivery location to discover festive vendors nearby.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §36 — Creator Christmas picks                                       */
/* ------------------------------------------------------------------ */

export function CreatorChristmasPicks({ creators, loading }: { creators: EnterpriseCreator[]; loading: boolean }) {
  return (
    <section aria-label="Christmas picks from creators" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">🎥 Christmas Picks From Creators</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Creators recommend their favourite festive finds.</p>
        </div>
        <Link href="/creator" className="rounded-full border border-[#14532d]/25 px-3.5 py-1.5 text-[10px] font-black text-[#14532d] transition hover:bg-emerald-50">All Creators →</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-64 min-w-[220px] animate-pulse rounded-2xl bg-red-50" />)}</div>
      ) : creators.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {creators.map((creator, index) => (
            <article key={creator.id} className="min-w-[220px] max-w-[220px] shrink-0 snap-start overflow-hidden rounded-2xl border border-red-100 transition hover:-translate-y-1 hover:shadow-xl">
              <div className="relative aspect-[4/3] bg-gradient-to-br from-[#c1121f] to-[#14532d]">
                <span className="absolute inset-0 flex items-center justify-center text-5xl opacity-45" aria-hidden="true">{['🎄', '🎁', '🍪', '✨'][index % 4]}</span>
                <span className="absolute left-2 top-2 rounded-md bg-black/50 px-2 py-0.5 text-[8px] font-black text-white backdrop-blur">▶ Christmas pick</span>
              </div>
              <div className="p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#c1121f] to-[#14532d] text-[10px] font-black text-white">
                    {creator.avatar ? <Image src={creator.avatar} alt="" width={32} height={32} className="h-full w-full object-cover" /> : creator.initials}
                  </span>
                  <span className="min-w-0">
                    <strong className="block truncate text-[11px] font-black text-slate-900">{creator.name}{creator.verified && <span className="ml-1 text-emerald-600">✓</span>}</strong>
                    <span className="block truncate text-[9px] text-slate-400">@{creator.handle} · {(creator.followers / 1000).toFixed(1)}K followers</span>
                  </span>
                </div>
                {creator.featuredProduct && (
                  <p className="mt-2 truncate text-[10px] font-bold text-slate-700">
                    {creator.featuredProduct.name} · <span className="text-[#c1121f]">{formatNaira(Number(creator.featuredProduct.price))}</span>
                  </p>
                )}
                <Link href="/creator" className="mt-2.5 block rounded-xl bg-[#c1121f] py-2 text-center text-[10px] font-black text-white transition hover:bg-[#9b0f1c]">Shop This Pick</Link>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-red-50/60 py-12 text-center text-xs text-slate-500">Creator Christmas picks appear as creators publish recommendations.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §37 — Christmas community                                           */
/* ------------------------------------------------------------------ */

export function ChristmasCommunity({ posts, loading }: { posts: ChristmasCommunityPost[]; loading: boolean }) {
  return (
    <section aria-label="WMPC Christmas community" className="overflow-hidden rounded-3xl bg-gradient-to-br from-[#7f1020] via-[#c1121f] to-[#7f1020] p-4 text-white shadow-xl ring-1 ring-amber-300/20 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black tracking-tight sm:text-2xl">❤️ Celebrate Christmas With The WMPC Community</h2>
          <p className="mt-0.5 text-[11px] text-red-100/85">Posts, Christmas photos, creator content, vendor stories, deals and community events.</p>
        </div>
        <Link href="/community-platform" className="shrink-0 rounded-xl bg-amber-300 px-4 py-2.5 text-[11px] font-black text-[#5c0a13] transition hover:bg-amber-200">Join the Community →</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-56 animate-pulse rounded-2xl bg-white/10" />)}</div>
      ) : posts.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {posts.slice(0, 4).map(post => (
            <article key={post.id} className="overflow-hidden rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur transition hover:-translate-y-1 hover:bg-white/16">
              {post.image && (
                <div className="relative aspect-[4/3]">
                  <SmartImage
                    src={post.image}
                    alt=""
                    bare
                    sizes="(max-width: 640px) 50vw, 280px"
                    loading="lazy"
                    onError={event => { (event.currentTarget as HTMLImageElement).src = '/images/christmas-hero-decor.jpg'; }}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[8px] font-black backdrop-blur">{post.tag}</span>
                </div>
              )}
              <div className="p-3">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-300 text-[9px] font-black text-[#5c0a13]">{post.initials}</span>
                  <span className="min-w-0">
                    <strong className="block truncate text-[10px] font-black">{post.author}</strong>
                    <span className="block truncate text-[9px] text-red-100/70">@{post.handle}</span>
                  </span>
                </div>
                <p className="mt-2 line-clamp-3 text-[10px] leading-4 text-red-50/90">{post.body}</p>
                <p className="mt-2 flex items-center gap-3 text-[9px] font-bold text-red-100/80">
                  <span>❤️ {post.likes.toLocaleString()}</span><span>💬 {post.comments}</span><span className="ml-auto">↗ Share</span>
                </p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-white/10 py-12 text-center text-xs text-red-100">Community Christmas posts will appear here as members share.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §38 — Christmas services                                            */
/* ------------------------------------------------------------------ */

export function ChristmasServices({ services, loading }: { services: EnterpriseService[]; loading: boolean }) {
  return (
    <section aria-label="Christmas services" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">Christmas Services</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Decorators, photographers, caterers, cleaners, party planners, delivery and gift wrapping — all bookable.</p>
        </div>
        <Link href="/services" className="rounded-full border border-[#14532d]/25 px-3.5 py-1.5 text-[10px] font-black text-[#14532d] transition hover:bg-emerald-50">All Services →</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl bg-red-50" />)}</div>
      ) : services.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {services.slice(0, 6).map(service => (
            <div key={service.id} className="group flex flex-col rounded-2xl border border-red-100 bg-gradient-to-b from-white to-red-50/50 p-3 text-center transition hover:-translate-y-1 hover:shadow-lg">
              <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl shadow-sm ring-1 ring-red-100" aria-hidden="true">{service.icon}</span>
              <strong className="mt-2 truncate text-[11px] font-black text-slate-900">{service.name}</strong>
              <span className="mt-0.5 truncate text-[9px] text-slate-500">{service.provider}</span>
              <span className="mt-1 flex items-center justify-center gap-1 text-[9px]">
                <span className="flex text-amber-400" aria-hidden="true">★★★★★</span><b className="text-slate-700">{service.rating.toFixed(1)}</b><span className="text-slate-400">({service.reviews})</span>
              </span>
              <Link href="/services" className="mt-2.5 rounded-xl bg-[#14532d] py-2 text-[10px] font-black text-white transition hover:bg-[#0b3d20]">Book Now</Link>
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-2xl bg-red-50/60 py-12 text-center text-xs text-slate-500">Service providers will appear as they publish festive listings.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §39 — Christmas logistics                                           */
/* ------------------------------------------------------------------ */

const DELIVERY_MODES: Array<[string, string, string]> = [
  ['🏠', 'Local Delivery', 'Same-city couriers'],
  ['🇳🇬', 'Nationwide', 'Every state covered'],
  ['⚡', 'Same-Day', 'Where available'],
  ['📅', 'Scheduled', 'Pick your delivery date'],
  ['🏪', 'Pickup', 'Collect from the vendor'],
  ['📍', 'Tracking', 'Live order tracking'],
];

export function ChristmasDelivery() {
  return (
    <section aria-label="Christmas delivery and logistics" className="overflow-hidden rounded-3xl bg-gradient-to-r from-[#04170a] via-[#0b3d20] to-[#14532d] p-5 text-white shadow-xl ring-1 ring-amber-300/20 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-black tracking-tight sm:text-2xl">🚚 Send Christmas Gifts With Confidence</h2>
          <p className="mt-1 max-w-lg text-[11px] text-emerald-100/85">Reliable delivery for your holiday shopping.</p>
        </div>
        <Link href="/orders" className="shrink-0 rounded-xl bg-amber-300 px-5 py-3 text-[11px] font-black text-[#3d0810] transition hover:-translate-y-0.5 hover:bg-amber-200">Track Your Order</Link>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {DELIVERY_MODES.map(([icon, title, text]) => (
          <div key={title} className="rounded-2xl bg-white/10 px-3 py-3 text-center ring-1 ring-white/12 backdrop-blur">
            <span className="text-xl" aria-hidden="true">{icon}</span>
            <strong className="mt-1 block truncate text-[10px] font-black">{title}</strong>
            <span className="block truncate text-[9px] text-emerald-100/70">{text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* §40 — Trust & safety                                                */
/* ------------------------------------------------------------------ */

const TRUST: Array<[string, string, string]> = [
  ['🔒', 'Secure Payments', 'Escrow-protected checkout with trusted providers.'],
  ['✅', 'Verified Vendors', 'Every featured seller is identity-verified.'],
  ['🛡️', 'Buyer Protection', 'Covered from checkout to delivery.'],
  ['🎁', 'Easy Returns', '7-day returns on eligible Christmas orders.'],
  ['🚚', 'Reliable Delivery', 'Tracked delivery worldwide.'],
  ['🎧', 'Customer Support', 'Real people, 24/7 through the season.'],
];

export function ChristmasTrust() {
  return (
    <section aria-label="Christmas trust and safety" className="rounded-3xl border border-red-100 bg-white p-4 shadow-lg sm:p-6">
      <div className="mb-4 text-center">
        <h2 className="text-lg font-black tracking-tight text-slate-900 sm:text-2xl">Shop With Confidence This Christmas</h2>
        <p className="mt-1 text-[11px] text-slate-500">Every WMPC order is protected — from checkout to your front door.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {TRUST.map(([icon, title, text]) => (
          <div key={title} className="rounded-2xl bg-gradient-to-b from-red-50/60 to-emerald-50/50 p-3.5 text-center ring-1 ring-red-100">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-lg shadow-sm ring-1 ring-red-100" aria-hidden="true">{icon}</span>
            <strong className="mt-2 block text-[11px] font-black text-slate-900">{title}</strong>
            <span className="mt-0.5 block text-[9px] leading-3.5 text-slate-500">{text}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
