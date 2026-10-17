'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import MarketplaceIcon, { type MarketplaceIconName } from '@/components/marketplace-home/MarketplaceIcon';
import type { EnterpriseDiscoverItem, EnterpriseReview } from './types';

const CONFIDENCE: Array<{ icon: MarketplaceIconName; title: string; text: string; href: string }> = [
  { icon: 'shield', title: 'Secure Payments', text: 'Every eligible transaction is protected.', href: '/security' },
  { icon: 'truck', title: 'Fast Delivery', text: 'Track orders from purchase to delivery.', href: '/delivery' },
  { icon: 'quality', title: 'Verified Sellers', text: 'Discover trusted businesses and creators.', href: '/trust-reputation' },
  { icon: 'return', title: 'Easy Returns', text: 'Hassle-free returns where applicable.', href: '/returns' },
  { icon: 'support', title: 'Customer Support', text: 'Get help when you need it.', href: '/customer-care' },
];

export function ShopWithConfidence() {
  return (
    <section aria-label="Shop with confidence" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-center text-lg font-black tracking-tight text-slate-900">Shop with Confidence</h2>
      <p className="mx-auto mt-1 max-w-md text-center text-[11px] text-slate-500">Everything you need, from people and businesses you can trust.</p>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {CONFIDENCE.map(item => (
          <Link key={item.title} href={item.href} className="group rounded-xl border border-slate-100 bg-slate-50/50 p-4 text-center transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50/60">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-primary-700 shadow-sm ring-1 ring-slate-100 transition group-hover:scale-110"><MarketplaceIcon name={item.icon} className="h-5 w-5" /></span>
            <strong className="mt-2.5 block text-[11px] text-slate-900">{item.title}</strong>
            <span className="mt-0.5 block text-[9px] leading-4 text-slate-500">{item.text}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const SAFETY: Array<[string, string]> = [
  ['✓', 'Verified sellers'], ['🔒', 'Secure checkout'], ['🛡️', 'Buyer protection'], ['⭐', 'Seller ratings'],
  ['💬', 'Customer reviews'], ['📦', 'Order tracking'], ['🚨', 'Fraud monitoring'], ['🆘', 'Marketplace support'],
];

export function ShopSafely() {
  return (
    <section aria-label="Shop safely on WMPC" className="overflow-hidden rounded-2xl bg-slate-950 p-5 text-white shadow-lg sm:p-6">
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-primary-300">Trust &amp; Safety</p>
          <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">Shop Safely on WMPC</h2>
          <p className="mt-2 max-w-xl text-xs leading-5 text-slate-300">Escrow-protected payments, verified sellers, monitored transactions and a support team that has your back — every step of the way.</p>
          <div className="mt-4 grid max-w-xl grid-cols-2 gap-2 sm:grid-cols-4">
            {SAFETY.map(item => (
              <span key={item[1]} className="flex items-center gap-2 rounded-lg bg-white/8 px-3 py-2 text-[10px] font-semibold text-slate-200 ring-1 ring-white/10"><span className="text-emerald-400">{item[0]}</span>{item[1]}</span>
            ))}
          </div>
          <Link href="/trust-reputation" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-[11px] font-extrabold text-slate-900 transition hover:bg-primary-50">Learn about buyer protection<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
        </div>
        <div className="hidden flex-col items-center gap-3 rounded-2xl bg-white/5 p-6 ring-1 ring-white/10 lg:flex">
          <span className="text-4xl">🛡️</span>
          <strong className="text-sm font-black">100% Protected</strong>
          <span className="text-[10px] text-slate-300">Escrow · Dispute resolution · Verified vendors</span>
        </div>
      </div>
    </section>
  );
}

const PAYMENTS: Array<{ label: string; mark: string }> = [
  { label: 'Paystack', mark: 'PS' }, { label: 'Flutterwave', mark: 'FW' }, { label: 'Stripe', mark: 'ST' },
  { label: 'WMPC Wallet', mark: '₦' }, { label: 'Bank Transfer', mark: 'BT' }, { label: 'USSD', mark: 'US' },
];

export function PaymentOptions() {
  const isAuthenticated = useIsAuthenticated();
  return (
    <section aria-label="Payment options" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div>
        <strong className="block text-xs font-extrabold text-slate-900">Pay your way</strong>
        <span className="text-[10px] text-slate-500">Approved payment processors with WMPC settlement rules.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {PAYMENTS.filter(payment => isAuthenticated || payment.label !== 'WMPC Wallet').map(payment => (
          <span key={payment.label} title={payment.label} className="flex h-9 w-14 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-[9px] font-black uppercase text-slate-600">
            {payment.mark}
          </span>
        ))}
        {isAuthenticated && <Link href="/wallet" className="ml-1 rounded-lg bg-primary-700 px-3 py-2 text-[10px] font-bold text-white transition hover:bg-primary-900">Top Up Wallet</Link>}
      </div>
    </section>
  );
}

export function ReviewsSection({ reviews, loading }: { reviews: EnterpriseReview[]; loading: boolean }) {
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });
  return (
    <section aria-label="Customer reviews" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">What Customers Are Saying</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Real reviews from verified WMPC shoppers.</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button onClick={() => scroll(-1)} aria-label="Scroll reviews left" className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="chevronLeft" className="h-4 w-4" /></button>
          <button onClick={() => scroll(1)} aria-label="Scroll reviews right" className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="chevronRight" className="h-4 w-4" /></button>
        </div>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="h-40 min-w-[300px] animate-pulse rounded-2xl bg-slate-100" />)}</div>
      ) : reviews.length ? (
        <div ref={railRef} className="flex snap-x gap-3 overflow-x-auto pb-1 scroll-smooth">
          {reviews.map(review => (
            <figure key={review.id} className="min-w-[300px] snap-start rounded-2xl border border-slate-100 bg-gradient-to-b from-white to-primary-50/40 p-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary-600 to-primary-700 text-xs font-black text-white">{review.initials}</span>
                <span className="min-w-0">
                  <figcaption className="truncate text-xs font-extrabold text-slate-900">{review.author}</figcaption>
                  {review.verified && <span className="flex items-center gap-1 text-[9px] font-bold text-emerald-600">✓ Verified purchase</span>}
                </span>
              </div>
              <span className="mt-2.5 flex text-sm text-amber-400">{[1, 2, 3, 4, 5].map(star => <span key={star} className={star <= review.rating ? '' : 'opacity-25'}>★</span>)}</span>
              <blockquote className="mt-2 line-clamp-4 text-[11px] leading-5 text-slate-600">“{review.body}”</blockquote>
              <p className="mt-3 truncate border-t border-slate-100 pt-2 text-[9px] font-semibold text-slate-400">{review.productName}</p>
            </figure>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Customer reviews will appear as orders are completed.</div>}
    </section>
  );
}

export function DiscoverSection({ items, loading }: { items: EnterpriseDiscoverItem[]; loading: boolean }) {
  return (
    <section aria-label="Discover and learn" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Discover</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Buying guides, seller stories and marketplace news.</p>
        </div>
        <Link href="/blog" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-primary-50">Visit the Blog</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-32 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : items.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map(item => (
            <Link key={item.id} href={item.href} className="group rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-white hover:shadow-lg">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg shadow-sm ring-1 ring-slate-100 transition group-hover:scale-110">{item.icon}</span>
              <p className="mt-2.5 text-[9px] font-black uppercase tracking-widest text-primary-600">{item.kind}</p>
              <h3 className="mt-1 line-clamp-2 text-xs font-extrabold leading-4 text-slate-900 group-hover:text-primary-700">{item.title}</h3>
              {item.description && <p className="mt-1 line-clamp-2 text-[9px] leading-4 text-slate-500">{item.description}</p>}
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Guides and stories will appear as they are published.</div>}
    </section>
  );
}
