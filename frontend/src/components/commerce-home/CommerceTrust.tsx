'use client';

import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import MarketplaceIcon, { type MarketplaceIconName } from '@/components/marketplace-home/MarketplaceIcon';

const TRUST_ITEMS: Array<{ icon: string; title: string; text: string; href: string }> = [
  { icon: '✓', title: 'Verified Vendors', text: 'Identity-checked sellers', href: '/trust-reputation' },
  { icon: '🔒', title: 'Secure Payments', text: 'Escrow-protected checkout', href: '/security' },
  { icon: '🛡️', title: 'Buyer Protection', text: 'Help when things go wrong', href: '/trust-reputation' },
  { icon: '↩️', title: 'Return Policies', text: 'Clear, fair rules', href: '/returns' },
  { icon: '⭐', title: 'Seller Ratings', text: 'Real customer reviews', href: '/store' },
  { icon: '🚨', title: 'Marketplace Moderation', text: 'Fraud & listing checks', href: '/trust-reputation' },
  { icon: '📦', title: 'Delivery Tracking', text: 'Follow every order', href: '/orders' },
  { icon: '🆘', title: 'Customer Support', text: 'We are here to help', href: '/customer-care' },
];

export function CommerceTrust() {
  return (
    <section aria-label="Trust and safety" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 className="text-center text-lg font-black tracking-tight text-slate-900">Shop With Confidence on WMPC</h2>
      <p className="mx-auto mt-1 max-w-lg text-center text-[11px] text-slate-500">Every order is protected from click to delivery — so you can focus on finding what you love.</p>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {TRUST_ITEMS.map(item => (
          <Link key={item.title} href={item.href} className="group rounded-xl border border-slate-100 bg-slate-50/50 p-4 transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-primary-50/50">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-lg shadow-sm ring-1 ring-slate-100 transition group-hover:scale-110">{item.icon}</span>
            <strong className="mt-2.5 block text-[11px] text-slate-900">{item.title}</strong>
            <span className="mt-0.5 block text-[9px] leading-4 text-slate-500">{item.text}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

const DELIVERY: Array<{ icon: MarketplaceIconName; title: string; text: string }> = [
  { icon: 'truck', title: 'Same-Day Delivery', text: 'Where available' },
  { icon: 'orders', title: 'Scheduled Delivery', text: 'Pick your slot' },
  { icon: 'pin', title: 'Local Delivery', text: 'From nearby vendors' },
  { icon: 'quality', title: 'Nationwide Delivery', text: 'All 36 states + FCT' },
  { icon: 'shop', title: 'Vendor Delivery', text: 'Direct from the store' },
  { icon: 'home', title: 'Pickup', text: 'Collect in person' },
  { icon: 'search', title: 'Live Tracking', text: 'Every step of the way' },
];

export function CommerceDelivery() {
  return (
    <section aria-label="Delivery and logistics" className="overflow-hidden rounded-2xl bg-slate-950 p-5 text-white shadow-lg sm:p-6">
      <div className="grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-primary-300">WMPC Logistics</p>
          <h2 className="mt-2 text-xl font-black tracking-tight sm:text-2xl">Fast &amp; Reliable Delivery</h2>
          <p className="mt-2 max-w-xl text-xs leading-5 text-slate-300">Same-day where available, scheduled delivery, local vendor dispatch, nationwide shipping and pickup — tracked from checkout to your door.</p>
          <div className="mt-4 grid max-w-2xl grid-cols-2 gap-2 sm:grid-cols-4">
            {DELIVERY.map(item => (
              <span key={item.title} className="flex items-center gap-2 rounded-lg bg-white/8 px-3 py-2 text-[10px] font-semibold text-slate-200 ring-1 ring-white/10">
                <MarketplaceIcon name={item.icon} className="h-4 w-4 shrink-0 text-primary-300" />
                <span><strong className="block">{item.title}</strong><span className="text-[8px] text-slate-400">{item.text}</span></span>
              </span>
            ))}
          </div>
          <Link href="/delivery" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-[11px] font-extrabold text-slate-900 transition hover:bg-primary-50">Track a Delivery<MarketplaceIcon name="arrowRight" className="h-4 w-4" /></Link>
        </div>
        <div className="hidden rounded-2xl bg-white/5 p-6 text-center ring-1 ring-white/10 lg:block">
          <span className="text-4xl">🚚</span>
          <p className="mt-2 text-sm font-black">Nationwide Coverage</p>
          <p className="mt-1 text-[10px] text-slate-400">Same-day · Next-day · Scheduled · Pickup</p>
        </div>
      </div>
    </section>
  );
}

const PAYMENTS: Array<{ label: string; mark: string }> = [
  { label: 'Cards', mark: '💳' }, { label: 'Bank Transfer', mark: '🏦' }, { label: 'WMPC Wallet', mark: '₦' },
  { label: 'Gift Cards', mark: '🎁' }, { label: 'Paystack', mark: 'PS' }, { label: 'Flutterwave', mark: 'FW' },
];

export function CommercePayments() {
  const isAuthenticated = useIsAuthenticated();
  return (
    <section aria-label="Payment options" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <div>
        <strong className="block text-xs font-extrabold text-slate-900">Pay your way</strong>
        <span className="text-[10px] text-slate-500">Payment providers follow WMPC&apos;s configured gateway settings — admins enable or disable each one.</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {PAYMENTS.filter(payment => isAuthenticated || payment.label !== 'WMPC Wallet').map(payment => (
          <span key={payment.label} title={payment.label} className="flex h-9 min-w-12 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 px-2 text-[9px] font-black text-slate-600">
            {payment.mark}
          </span>
        ))}
        {isAuthenticated && <Link href="/wallet" className="ml-1 rounded-lg bg-primary-700 px-3 py-2 text-[10px] font-bold text-white transition hover:bg-primary-900">Top Up Wallet</Link>}
      </div>
    </section>
  );
}
