'use client';

import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import type { HomeCategory } from '@/components/marketplace-home/types';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { B2BHeroConfig } from './types';
import CategorySidebar from '@/components/marketplace/CategorySidebar';
import { B2BHero } from './B2BHero';
import NigeriaServices from '@/components/marketplace-home/NigeriaServices';

export function categoryHref(category: HomeCategory) {
  return category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`;
}

export default function B2BSourcingHub({ categories, config, loading }: { categories: HomeCategory[]; config?: B2BHeroConfig; loading: boolean }) {
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  return (
    <section aria-label="Wholesale sourcing hub" className="grid gap-3 lg:grid-cols-[216px_minmax(0,1fr)_216px]">
      <aside className="relative z-30 hidden rounded-xl border border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] lg:block">
        <h2 className="flex items-center gap-2 rounded-t-xl border-b border-[#3a4553] bg-[#37475A] px-4 py-3 text-xs font-bold text-white"><MarketplaceIcon name="menu" className="h-4 w-4" />Source by category</h2>
        <div className="p-2.5">{loading ? <p role="status" className="p-2 text-xs text-[#CCCCCC]">Loading categories…</p> : <CategorySidebar shortLabels categories={categories} />}</div>

      </aside>
      <div className="flex min-w-0 flex-col gap-3">
        <B2BHero config={config} loading={loading} />
        <div className="grid grid-cols-2 gap-3">
          <Link href="/products" className="group flex items-center justify-between gap-2 rounded-xl border border-[#A8B0BA] bg-[#E5E7EB] p-4">
            <div><span className="text-[10px] font-semibold uppercase tracking-wider text-[#374151]">Source your next order</span><h2 className="mt-1 text-base font-bold">Product sourcing</h2><p className="mt-1 text-[11px] text-neutral-600">Stock up for your next big idea</p></div><span className="text-2xl text-[#374151] transition group-hover:translate-x-1" aria-hidden="true">↗</span>
          </Link>
          <Link href="/b2b" className="group flex items-center justify-between gap-2 rounded-xl border border-neutral-200 bg-white p-4">
            <div><span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Made for your business</span><h2 className="mt-1 text-base font-bold">Custom sourcing</h2><p className="mt-1 text-[11px] text-neutral-600">Tell suppliers what you need</p></div><span className="text-2xl text-orange-700 transition group-hover:translate-x-1" aria-hidden="true">↗</span>
          </Link>
        </div>
        <NigeriaServices />
      </div>
      <aside className="hidden flex-col rounded-xl border border-neutral-200 bg-white p-4 lg:flex">
        <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#A8B0BA] bg-[#E5E7EB] text-slate-700"><MarketplaceIcon name="user" className="h-6 w-6" /></span><div><p className="text-sm font-bold">Hello, {isAuthenticated ? user?.firstName || 'buyer' : 'welcome!'}</p><p className="mt-1 text-[11px] text-neutral-500">Let’s grow your business.</p></div></div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Link href={isAuthenticated ? '/profile' : '/login'} className="rounded-full bg-[#c54300] py-2.5 text-center text-xs font-bold text-white hover:bg-[#d94300]">{isAuthenticated ? 'My account' : 'Sign in'}</Link>
          <Link href={isAuthenticated ? '/orders' : '/register'} className="rounded-full border border-orange-200 bg-orange-50 py-2.5 text-center text-xs font-bold text-orange-800 hover:bg-orange-100">{isAuthenticated ? 'My orders' : 'Join free'}</Link>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2 border-b border-neutral-100 pb-4 text-center">
          {([['orders', 'Orders', '/orders'], ['heart', 'Favorites', '/wishlist'], ['messages', 'Messages', '/messages']] as const).map(([icon, label, href]) => <Link key={label} href={href} className="flex flex-col items-center gap-2 text-[10px] text-neutral-600 hover:text-orange-700"><MarketplaceIcon name={icon} className="h-5 w-5" />{label}</Link>)}
        </div>
        <div className="mt-4 rounded-lg border border-[#A8B0BA] bg-[#E5E7EB] p-3"><p className="flex items-center gap-1.5 text-xs font-bold text-[#374151]"><MarketplaceIcon name="shield" className="h-4 w-4" />Source with confidence</p><ul className="mt-3 space-y-2 text-[11px] text-neutral-600"><li>✓ Discover verified vendors</li><li>✓ Secure marketplace checkout</li><li>✓ Support when you need it</li></ul></div>
        <Link href="/vendor" className="mt-auto flex items-center justify-between pt-4 text-xs font-semibold">Have something to sell? <span className="text-orange-700" aria-hidden="true">→</span></Link>
      </aside>
    </section>
  );
}
