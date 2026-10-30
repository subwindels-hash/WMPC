
import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';
import Link from 'next/link';
import MarketplaceIcon, { type MarketplaceIconName } from './MarketplaceIcon';
import type { HomeCategory } from './types';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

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
 * Popular Categories — two presentations:
 *  - full width (mobile / tablet): 4 → 5 → 8 column responsive grid.
 *  - dense (desktop sidebar column): compact 4-column grid so eight circular
 *    category icons fit the ~300px sidebar without squashing.
 */
export function PopularCategories({ categories, loading = false, dense = false }: { categories: HomeCategory[]; loading?: boolean; dense?: boolean }) {
  const gridClass = dense
    ? 'grid grid-cols-4 gap-x-2 gap-y-4'
    : 'grid grid-cols-4 gap-x-3 gap-y-5 min-[380px]:grid-cols-5 sm:grid-cols-8';
  const circleClass = dense
    ? 'mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-slate-50 to-[#E5E7EB] text-xl ring-1 ring-slate-200 transition group-hover:-translate-y-1 group-hover:ring-slate-400'
    : 'mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-slate-50 to-[#E5E7EB] text-2xl ring-1 ring-slate-200 transition group-hover:-translate-y-1 group-hover:ring-slate-400 sm:h-14 sm:w-14';
  const labelClass = dense
    ? 'mt-1.5 block truncate text-[8px] font-semibold text-slate-700 group-hover:text-primary-700'
    : 'mt-2 block truncate text-[9px] font-semibold text-slate-700 group-hover:text-primary-700';
  // "All Categories" is a destination, not a catalog row, so it carries no
  // glyph of its own — it gets the same grid icon as the header control. It
  // leads the list exactly the way it does in the mobile scroller, so both
  // breakpoints present the same set of tiles.
  const ALL_CATEGORIES = { id: 0, name: 'All Categories', slug: '', icon: '' };
  const tiles = [ALL_CATEGORIES, ...categories].slice(0, 8);
  return <section className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-extrabold text-slate-900">Popular Categories</h2><Link href="/categories" className="text-[10px] font-bold text-primary-700">View All</Link></div>{loading ? <div className={gridClass}>{Array.from({ length: 8 }).map((_, i) => <div key={i} className="text-center"><div className="mx-auto h-12 w-12 animate-pulse rounded-full bg-slate-100"/><div className="mx-auto mt-2 h-2 w-12 animate-pulse rounded bg-slate-100"/></div>)}</div> : categories.length ? <div className={`my-auto ${gridClass}`}>{tiles.map(category => <Link key={category.id} title={category.name} href={category.id > 0 ? `/products?categoryId=${category.id}` : category.id === 0 ? '/products' : `/search?q=${encodeURIComponent(category.name)}`} className="group min-w-0 text-center"><span className={circleClass}>{category.id === 0 ? <MarketplaceIcon name="grid" className={dense ? 'h-4 w-4' : 'h-5 w-5'}/> : category.icon || DEFAULT_CATEGORY_ICON}</span><span className={labelClass}>{homepageCategoryLabel(category.name)}</span></Link>)}</div> : <div className="rounded-lg bg-slate-50 py-8 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</div>}</section>;
}
