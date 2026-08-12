import Link from 'next/link';
import MarketplaceIcon, { type MarketplaceIconName } from './MarketplaceIcon';
import type { HomeCategory } from './types';

const TRUST: Array<{ icon: MarketplaceIconName; title: string; text: string; href: string }> = [
  { icon: 'truck', title: 'Fast Delivery', text: 'Across Nigeria', href: '/delivery' },
  { icon: 'shield', title: 'Secure Payments', text: '100% Protected', href: '/security' },
  { icon: 'wallet', title: 'Customer Wallet', text: 'Pay & Save More', href: '/wallet' },
  { icon: 'return', title: 'Easy Returns', text: '7-Day Return', href: '/returns' },
  { icon: 'support', title: 'Vendor Support', text: "We're Here to Help", href: '/customer-care' },
  { icon: 'quality', title: 'Quality Guarantee', text: 'Best Products Only', href: '/trust-reputation' },
];

export function TrustServiceBar() {
  return <section aria-label="Marketplace guarantees" className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"><div className="grid min-w-[760px] grid-cols-6 py-3">{TRUST.map((item, index) => <Link key={item.title} href={item.href} className={`flex items-center justify-center gap-3 px-4 ${index ? 'border-l border-slate-200' : ''}`}><MarketplaceIcon name={item.icon} className="h-7 w-7 shrink-0 text-violet-700"/><span><strong className="block text-[11px] text-slate-900">{item.title}</strong><span className="block text-[9px] text-slate-500">{item.text}</span></span></Link>)}</div></section>;
}

export function PopularCategories({ categories, loading = false }: { categories: HomeCategory[]; loading?: boolean }) {
  return <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-extrabold text-slate-900">Popular Categories</h2><Link href="/products" className="text-[10px] font-bold text-violet-700">View All</Link></div>{loading ? <div className="grid grid-cols-4 gap-4 min-[380px]:grid-cols-5 sm:grid-cols-8">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="text-center"><div className="mx-auto h-12 w-12 animate-pulse rounded-full bg-slate-100"/><div className="mx-auto mt-2 h-2 w-12 animate-pulse rounded bg-slate-100"/></div>)}</div> : categories.length ? <div className="grid grid-cols-4 gap-x-3 gap-y-5 min-[380px]:grid-cols-5 sm:grid-cols-8">{categories.slice(0, 8).map(category => <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className="group min-w-0 text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-slate-50 to-violet-50 text-2xl ring-1 ring-slate-100 transition group-hover:-translate-y-1 group-hover:ring-violet-300 sm:h-14 sm:w-14">{category.icon || '◈'}</span><span className="mt-2 block truncate text-[9px] font-semibold text-slate-700 group-hover:text-violet-700">{category.name}</span></Link>)}</div> : <div className="rounded-lg bg-slate-50 py-8 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</div>}</section>;
}
