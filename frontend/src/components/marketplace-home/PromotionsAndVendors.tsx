'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import MarketplaceIcon from './MarketplaceIcon';
import type { HomeVendor } from './types';

type Promo = {
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  href: string;
  /** Premium material finish (`.promo-finish--*` in globals.css). Wins over `background`. */
  finish?: 'diamond' | 'silver' | 'gold';
  /** Tailwind gradient stops — only for cards without a premium finish. */
  background?: string;
  /** Description colour, tuned per finish so body copy keeps sufficient contrast. */
  bodyClass: string;
  accent: string;
  /** Emoji shown when a card has no artwork — and the fallback if artwork fails. */
  art: string;
  /**
   * Self-hosted circular artwork. These live in /public so they render without
   * a third-party fetch: the previous Unsplash URLs could not be fetched by the
   * image optimizer in restricted networks/CDNs, so the circles stayed empty.
   */
  artImage?: string;
  /** Describes the artwork for assistive technology. */
  artAlt?: string;
};

const PROMOS: Promo[] = [
  {
    eyebrow: 'LIVE', title: 'Go Live. Grow Faster.', text: 'Vendors, start your live show and reach more customers.',
    cta: 'Go Live Now', href: '/live', finish: 'diamond', bodyClass: 'text-slate-600', accent: 'bg-rose-600',
    art: '🎥', artImage: '/images/promotions/live-studio.jpg',
    artAlt: 'A live-streaming studio with a camera, ring light and phone broadcasting a show',
  },
  {
    eyebrow: 'DIGITAL', title: 'Sell Digital Products', text: 'Courses, Ebooks, Audios & more. Earn while you sleep.',
    cta: 'Start Selling', href: '/sell', finish: 'silver', bodyClass: 'text-slate-800', accent: 'bg-primary-700',
    art: '🎧', artImage: '/images/promotions/digital-products.jpg',
    artAlt: 'A tablet showing an ebook beside printed books, headphones and a download icon',
  },
  {
    eyebrow: 'RECURRING', title: 'Earn with Subscriptions', text: 'Offer plans your customers will love and pay for.',
    cta: 'Learn More', href: '/subscriptions', finish: 'gold', bodyClass: 'text-slate-900', accent: 'bg-primary-700', art: '🗓️',
  },
  {
    eyebrow: 'FINTECH', title: 'Customer Wallet', text: 'Pay, save and shop more. Your money, your control.',
    cta: 'View Wallet', href: '/wallet', background: 'from-[#E5E7EB] to-[#A8B0BA]', bodyClass: 'text-slate-600', accent: 'bg-amber-600', art: '👛',
  },
];

/**
 * The circular artwork for a promotional card.
 *
 * The circle keeps the original geometry (`h-28 w-28`, bottom-right, clipped by
 * `overflow-hidden rounded-full`). Artwork is rendered with next/image inside
 * that box; if the file cannot be loaded the card degrades to its emoji rather
 * than showing a broken-image icon or an empty ring.
 */
function PromoArtwork({ art, artImage, artAlt }: { art: string; artImage?: string; artAlt?: string }) {
  const [failed, setFailed] = useState(false);
  // A new source gets a fresh chance to load (cards are keyed by title, but the
  // guard keeps the component correct if artwork ever becomes dynamic).
  useEffect(() => {
    setFailed(false);
  }, [artImage]);

  const showImage = Boolean(artImage) && !failed;
  return (
    <div className="absolute -bottom-2 right-2 flex h-28 w-28 items-center justify-center overflow-hidden rounded-full bg-white/45 text-6xl drop-shadow-lg">
      {showImage ? (
        <Image
          src={artImage as string}
          alt={artAlt ?? ''}
          fill
          sizes="112px"
          loading="lazy"
          className="object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{art}</span>
      )}
    </div>
  );
}

export function PromotionalCards() {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const promos = PROMOS.filter((p) => isAuthenticated || p.href !== '/wallet');
  return <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{promos.map((promo, index) => <article key={promo.title} className={`relative min-h-36 overflow-hidden rounded-xl p-4 shadow-sm ring-1 ring-slate-300/70 ${promo.finish ? `promo-finish--${promo.finish}` : `bg-gradient-to-br ${promo.background ?? ''}`}`}><div className="relative z-10 max-w-[68%]"><span className={`rounded px-1.5 py-0.5 text-[8px] font-black text-white ${promo.accent}`}>{promo.eyebrow}</span><h3 className="mt-2 text-sm font-extrabold text-slate-900">{promo.title}</h3><p className={`mt-1 text-[9px] leading-4 ${promo.bodyClass}`}>{promo.text}</p><Link href={promo.href} className={`mt-3 inline-flex rounded-lg bg-white px-3 py-2 text-[9px] font-bold shadow-sm ${index === 0 ? 'text-rose-700' : 'text-primary-700'}`}>{promo.cta}</Link></div><PromoArtwork art={promo.art} artImage={promo.artImage} artAlt={promo.artAlt}/>{index === 0 && <span className="absolute right-3 top-3 rounded bg-rose-600 px-2 py-1 text-[9px] font-black text-white">LIVE</span>}</article>)}</section>;
}

function reviewLabel(count: number) { return count >= 1000 ? `${(count / 1000).toFixed(1)}K` : count.toLocaleString(); }
function VendorCard({ vendor }: { vendor: HomeVendor }) {
  const authenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  async function follow() {
    if (!authenticated) { window.location.href = '/login?next=/'; return; }
    if (vendor.id <= 0) { window.location.href = '/store'; return; }
    setBusy(true);
    try { if (following) await api.delete(`/show-love/vendors/${vendor.id}/follow`); else await api.post(`/show-love/vendors/${vendor.id}/follow`); setFollowing(value => !value); }
    finally { setBusy(false); }
  }
  return <div className="flex min-w-[235px] items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm"><Link href={vendor.id > 0 ? `/stores/${vendor.id}` : '/store'} className="flex min-w-0 flex-1 items-center gap-3"><span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-slate-900 to-primary-800 text-[10px] font-black text-white">{vendor.logo ? <Image src={vendor.logo} alt="" fill sizes="40px" className="object-cover"/> : vendor.initials}</span><span className="min-w-0"><strong className="block truncate text-[10px] text-slate-900">{vendor.name}</strong><span className="mt-1 flex items-center gap-1 text-[9px]"><MarketplaceIcon name="star" className="h-3 w-3 fill-amber-400 text-amber-400"/><b>{vendor.rating.toFixed(1)}</b><span className="text-slate-400">({reviewLabel(vendor.reviews)})</span></span></span></Link><button onClick={follow} disabled={busy} className={`rounded-full border px-3 py-1.5 text-[9px] font-bold ${following ? 'border-primary-700 bg-primary-700 text-white' : 'border-primary-200 text-primary-700 hover:bg-[#E5E7EB]'}`}>{following ? 'Following' : 'Follow'}</button></div>;
}

export function TopRatedVendors({ vendors, loading }: { vendors: HomeVendor[]; loading: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 280, behavior: 'smooth' });
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3 flex items-center justify-between"><div className="flex items-center gap-2"><h2 className="text-sm font-extrabold text-slate-900">Top Rated Vendors</h2><span className="hidden gap-1.5 sm:flex"><button onClick={() => scroll(-1)} aria-label="Scroll vendors left" className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="chevronLeft" className="h-3.5 w-3.5"/></button><button onClick={() => scroll(1)} aria-label="Scroll vendors right" className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="chevronRight" className="h-3.5 w-3.5"/></button></span></div><Link href="/store" className="text-[10px] font-bold text-primary-700">View All</Link></div>{loading ? <div className="flex gap-3 overflow-hidden">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-16 min-w-[235px] animate-pulse rounded-xl bg-slate-100"/>)}</div> : vendors.length ? <div ref={railRef} className="flex snap-x gap-3 overflow-x-auto pb-1 scroll-smooth">{vendors.map(vendor => <VendorCard key={vendor.id} vendor={vendor}/>)}</div> : <div className="rounded-lg bg-slate-50 py-10 text-center text-xs text-slate-500">Top vendors will appear after customer ratings are published.</div>}</section>;
}
