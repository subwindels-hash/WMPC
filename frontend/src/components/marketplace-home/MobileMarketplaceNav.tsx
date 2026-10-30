'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { isAuthOnlyHref } from '@/lib/navigation';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import { usePathname } from 'next/navigation';
import MarketplaceIcon, { type MarketplaceIconName } from './MarketplaceIcon';
import type { HomeCategory } from './types';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';
import { formatNaira } from '@/lib/constants';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import MenuHeader from '@/components/layout/MenuHeader';

export function MobileCategoryScroller({ categories }: { categories: HomeCategory[] }) {
  // "All Categories" is a synthetic entry, not a catalog row, so it never had a
  // glyph from the icon map and rendered as the `◈` placeholder beside real
  // category icons. It now uses the same grid icon as the desktop
  // "All Categories" control.
  const first = [{ id: 0, name: 'All Categories', slug: '', icon: '' }, ...categories];
  return <nav aria-label="Mobile categories" className="border-b border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] xl:hidden"><div className="category-navigation-rail flex snap-x gap-5 overflow-x-auto px-4 py-3">{first.slice(0, 10).map((category, index) => <Link key={category.id} title={category.name} href={index ? (category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`) : '/products'} className={`relative flex shrink-0 snap-start flex-col items-center gap-1 whitespace-nowrap pb-2 text-[9px] font-semibold transition-colors ${index === 0 ? 'text-white after:absolute after:bottom-0 after:h-0.5 after:w-full after:bg-white' : 'text-[#DDDDDD] hover:text-white'}`}><span className={`flex h-8 w-8 items-center justify-center rounded-full ${index === 0 ? 'bg-[#37475A] ring-1 ring-white/40' : 'bg-[#131A22] ring-1 ring-[#3a4553]'} text-base text-white`}>{index === 0 ? <MarketplaceIcon name="grid" className="h-4 w-4"/> : category.icon || DEFAULT_CATEGORY_ICON}</span><span className="max-w-32 truncate">{index === 0 ? 'All Categories' : homepageCategoryLabel(category.name)}</span></Link>)}</div></nav>;
}

const MENU_LINKS: Array<{ label: string; href: string; icon: MarketplaceIconName }> = [
  { label: 'All Categories', href: '/products', icon: 'grid' },
  { label: 'Deals', href: '/products?deals=1', icon: 'star' },
  { label: 'Live Shopping', href: '/live', icon: 'play' },
  { label: 'Plans & pricing', href: '/plans', icon: 'quality' },
  { label: 'Subscriptions', href: '/subscriptions', icon: 'quality' },
  { label: 'Digital Products', href: '/products?productType=DIGITAL', icon: 'shop' },
  { label: 'Vendors', href: '/store', icon: 'user' },
  { label: 'Food vendors', href: '/food', icon: 'shop' },
  { label: 'Wallet', href: '/wallet', icon: 'wallet' },
  { label: 'Orders', href: '/orders', icon: 'orders' },
  { label: 'Messages', href: '/messages', icon: 'messages' },
  { label: 'Notifications', href: '/notification-center', icon: 'bell' },
  { label: 'Wishlist', href: '/wishlist', icon: 'heart' },
  { label: 'My Account', href: '/profile', icon: 'user' },
  { label: 'All pages', href: '/all-pages', icon: 'grid' },
];

export default function MobileBottomNavigation({ walletBalance }: { walletBalance: number | null }) {
  const isAuthenticated = useIsAuthenticated();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useExclusiveMenu('marketplace-menu', menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    if (!menuOpen) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [menuOpen]);

  useEffect(() => setMenuOpen(false), [pathname]);

  const items: Array<{ key: string; label: string; href?: string; icon: MarketplaceIconName; sub?: string }> = [
    { key: 'home', label: 'Home', href: '/', icon: 'home' }, { key: 'shop', label: 'Shop', href: '/products', icon: 'shop' },
    ...(isAuthenticated && walletBalance !== null ? [{ key: 'wallet', label: 'Wallet', href: '/wallet', icon: 'wallet' as MarketplaceIconName, sub: formatNaira(walletBalance) }] : [{ key: 'deals', label: 'Deals', href: '/deals', icon: 'star' as MarketplaceIconName }]),
    { key: 'orders', label: 'Orders', href: '/orders', icon: 'orders' }, { key: 'menu', label: 'Menu', icon: 'menu' },
  ];

  return <>
    {menuOpen && (
      <div className="fixed inset-0 z-[85] xl:hidden" role="dialog" aria-modal="true" aria-label="Marketplace menu">
        <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 h-full w-full bg-[#131A22]/60 backdrop-blur-sm" />
        <div className="absolute inset-x-0 bottom-0 max-h-[78vh] overflow-y-auto rounded-t-2xl border-t border-[#3a4553] bg-[#232F3E] pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-[#DDDDDD] shadow-[0_-12px_40px_rgba(19,26,34,0.5)]">
          {/* Shared header: the lockup is centred in its own layer, so the
              title and close button cannot shift it. */}
          <div className="sticky top-0 z-10">
            <MenuHeader title="Menu" onClose={() => setMenuOpen(false)} />
          </div>
          <div className="grid grid-cols-3 gap-1 p-3">
            {MENU_LINKS.filter(link => isAuthenticated || !isAuthOnlyHref(link.href)).map(link => (
              <Link key={link.label} href={link.href} onClick={() => setMenuOpen(false)} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center text-[10px] font-semibold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#37475A] text-white"><MarketplaceIcon name={link.icon} className="h-5 w-5"/></span>
                <span className="w-full truncate">{link.label}</span>
              </Link>
            ))}
          </div>
          <Link href={isAuthenticated ? '/profile' : '/login'} onClick={() => setMenuOpen(false)} className="mx-3 block rounded-xl border border-[#848688] bg-[#37475A] px-4 py-3 text-center text-xs font-bold text-white transition-colors hover:bg-[#485769]">
            {isAuthenticated ? 'My Account' : 'Sign in to WMPC'}
          </Link>
        </div>
      </div>
    )}
    <nav aria-label="Mobile primary navigation" className="fixed inset-x-0 bottom-0 z-[80] border-t border-[#3a4553] bg-[#232F3E] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(19,26,34,0.28)] xl:hidden [@media(hover:hover)_and_(pointer:fine)]:hidden"><div className="grid h-16 grid-cols-5">{items.map(item => {
      const active = item.key === 'menu' ? menuOpen : (item.href === '/' ? pathname === '/' : Boolean(item.href && pathname.startsWith(item.href)));
      const content = <>
        <MarketplaceIcon name={item.icon} className="h-5 w-5"/>
        <span>{item.label}</span>
        {item.sub && <span className="max-w-20 truncate text-[7px] font-bold">{item.sub}</span>}
      </>;
      return item.href ? (
        <Link key={item.key} href={item.href} className={`flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold transition-colors ${active ? 'bg-[#37475A]/60 text-white' : 'text-[#CCCCCC] hover:text-white'}`} aria-current={active ? 'page' : undefined}>{content}</Link>
      ) : (
        <button key={item.key} type="button" onClick={() => setMenuOpen(value => !value)} aria-expanded={menuOpen} aria-haspopup="dialog" className={`flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold transition-colors ${active ? 'bg-[#37475A]/60 text-white' : 'text-[#CCCCCC] hover:text-white'}`}>{content}</button>
      );
    })}</div></nav>
  </>;
}
