'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import MarketplaceIcon, { type MarketplaceIconName } from './MarketplaceIcon';
import type { HomeCategory } from './types';
import { formatNaira } from '@/lib/constants';

export function MobileCategoryScroller({ categories }: { categories: HomeCategory[] }) {
  const first = [{ id: 0, name: 'All Categories', slug: '', icon: '◈' }, ...categories];
  return <nav aria-label="Mobile categories" className="border-b border-slate-200 bg-white xl:hidden"><div className="flex snap-x gap-5 overflow-x-auto px-4 py-3">{first.slice(0, 10).map((category, index) => <Link key={category.id} href={index ? (category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`) : '/products'} className={`relative flex shrink-0 snap-start flex-col items-center gap-1 pb-2 text-[9px] font-semibold ${index === 0 ? 'text-violet-700 after:absolute after:bottom-0 after:h-0.5 after:w-full after:bg-violet-700' : 'text-slate-600'}`}><span className={`flex h-8 w-8 items-center justify-center rounded-full ${index === 0 ? 'bg-violet-100' : 'bg-slate-50'} text-base`}>{category.icon || '◈'}</span>{index === 0 ? 'All Categories' : category.name}</Link>)}</div></nav>;
}

export default function MobileBottomNavigation({ walletBalance }: { walletBalance: number | null }) {
  const pathname = usePathname();
  const items: Array<{ label: string; href: string; icon: MarketplaceIconName; sub?: string }> = [
    { label: 'Home', href: '/', icon: 'home' }, { label: 'Shop', href: '/products', icon: 'shop' },
    { label: 'Wallet', href: '/wallet', icon: 'wallet', sub: walletBalance === null ? 'Sign in' : formatNaira(walletBalance) },
    { label: 'Orders', href: '/orders', icon: 'orders' }, { label: 'Menu', href: '/dashboard', icon: 'menu' },
  ];
  return <nav aria-label="Mobile primary navigation" className="fixed inset-x-0 bottom-0 z-[80] border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur xl:hidden"><div className="grid h-16 grid-cols-5">{items.map(item => { const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href); return <Link key={item.label} href={item.href} className={`flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold ${active ? 'text-violet-700' : 'text-slate-500'}`}><MarketplaceIcon name={item.icon} className="h-5 w-5"/><span>{item.label}</span>{item.sub && <span className="max-w-20 truncate text-[7px] font-bold">{item.sub}</span>}</Link>; })}</div></nav>;
}
