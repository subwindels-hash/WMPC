import Link from 'next/link';
import MarketplaceIcon, { type MarketplaceIconName } from './MarketplaceIcon';
import CategoryRail, { CategoryRailSkeleton } from '@/components/marketplace/CategoryRail';
import type { HomeCategory } from './types';

const TRUST: Array<{ icon: MarketplaceIconName; title: string; text: string; href: string }> = [
  { icon: 'truck', title: 'Fast Delivery', text: 'Worldwide', href: '/delivery' },
  { icon: 'shield', title: 'Secure Payments', text: '100% Protected', href: '/security' },
  { icon: 'wallet', title: 'Flexible Payments', text: 'Cards & Bank Transfer', href: '/help' },
  { icon: 'return', title: 'Easy Returns', text: '7-Day Return', href: '/returns' },
  { icon: 'support', title: 'Vendor Support', text: "We're Here to Help", href: '/customer-care' },
  { icon: 'quality', title: 'Quality Guarantee', text: 'Best Products Only', href: '/trust-reputation' },
];

export function TrustServiceBar() {
  return <section aria-label="Marketplace guarantees" className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"><div className="grid min-w-[760px] grid-cols-6 py-3">{TRUST.map((item, index) => <Link key={item.title} href={item.href} className={`flex items-center justify-center gap-3 px-4 ${index ? 'border-l border-slate-200' : ''}`}><MarketplaceIcon name={item.icon} className="h-7 w-7 shrink-0 text-primary-700"/><span><strong className="block text-[11px] text-slate-900">{item.title}</strong><span className="block text-[9px] text-slate-500">{item.text}</span></span></Link>)}</div></section>;
}

/**
 * Popular Categories — one straight horizontal row at every breakpoint.
 *
 * It used to be a 4 → 5 → 8 column grid, so the departments wrapped onto two or
 * three lines and a long name could change the panel's height. It now shares
 * `CategoryRail` with the department bar and the product-catalogue chips: every
 * tile is a fixed width on a single non-wrapping track, labels stay on one line
 * (shortened, then ellipsised), and the row scrolls horizontally by swipe,
 * wheel, keyboard, scrollbar or chevron. Icons are transparent SVG, not photos.
 *
 * `dense` keeps the compact sidebar geometry (smaller tile + icon) while still
 * scrolling on one line.
 */
export function PopularCategories({ categories, loading = false, dense = false }: { categories: HomeCategory[]; loading?: boolean; dense?: boolean }) {
  const size = dense ? 'sm' as const : 'md' as const;
  return (
    <section className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="whitespace-nowrap text-sm font-extrabold text-slate-900">Popular Categories</h2>
        <Link href="/categories" className="shrink-0 whitespace-nowrap text-[10px] font-bold text-primary-700">View All</Link>
      </div>
      <div className="my-auto -mx-1">
        {loading
          ? <CategoryRailSkeleton count={dense ? 4 : 8} size={size} variant="light" />
          : <CategoryRail items={categories} variant="light" size={size} ariaLabel="Popular categories" className="px-1" />}
      </div>
    </section>
  );
}
