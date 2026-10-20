'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { isAuthOnlyHref } from '@/lib/navigation';
import { usePathname, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import MarketplaceIcon, { type MarketplaceIconName } from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { B2BBrand } from './B2BHeader';

const MENU_LINKS: Array<{ label: string; href: string; icon: MarketplaceIconName }> = [
  { label: 'Products', href: '/products', icon: 'shop' },
  { label: 'Vendors', href: '/store', icon: 'user' },
  { label: 'Sourcing workspace', href: '/b2b', icon: 'grid' },
  { label: 'Deals', href: '/deals', icon: 'star' },
  { label: 'New Arrivals', href: '/products?sort=newest', icon: 'plus' },
  { label: 'Livestream', href: '/live', icon: 'play' },
  { label: 'Services', href: '/services', icon: 'support' },
  { label: 'RFQ', href: '/b2b', icon: 'messages' },
  { label: 'Wallet', href: '/wallet', icon: 'wallet' },
  { label: 'Notifications', href: '/notification-center', icon: 'bell' },
  { label: 'My Account', href: '/profile', icon: 'home' },
  { label: 'All pages', href: '/all-pages', icon: 'grid' },
];

/** Keep keyboard focus in either mobile modal and restore its trigger on close. */
function useDialogFocus() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const elements = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not([data-backdrop]), a[href], input, select, textarea, [tabindex="0"]') ?? []);
    elements()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const list = elements(); const first = list[0]; const last = list[list.length - 1];
      if (event.shiftKey && (document.activeElement === first || !ref.current?.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !ref.current?.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => { document.removeEventListener('keydown', trap); previous?.focus(); };
  }, []);
  return ref;
}

function MenuSheet({ onClose }: { onClose: () => void }) {
  const dialogRef = useDialogFocus();
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div ref={dialogRef} className="fixed inset-0 z-[110] lg:hidden" role="dialog" aria-modal="true" aria-label="Marketplace menu">
      <button data-backdrop aria-label="Close menu" onClick={onClose} className="absolute inset-0 h-full w-full bg-[#131A22]/60 backdrop-blur-sm" />
      <div className="absolute inset-y-0 left-0 w-[86vw] max-w-sm overflow-y-auto border-r border-[#3a4553] bg-[#232F3E] pb-10 text-[#DDDDDD] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#3a4553] bg-[#131A22] px-4 py-3 text-white">
          <B2BBrand />
          <button onClick={onClose} aria-label="Close menu" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#37475A] text-white transition-colors hover:bg-[#485769]"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-1 p-3">
          {MENU_LINKS.filter(link => isAuthenticated || !isAuthOnlyHref(link.href)).map(link => (
            <Link key={link.label} href={link.href} onClick={onClose} className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#37475A] text-white"><MarketplaceIcon name={link.icon} className="h-4 w-4" /></span>
              <span className="min-w-0 leading-tight">{link.label}</span>
            </Link>
          ))}
        </div>
        <Link href="/live" onClick={onClose} className="mx-3 mt-2 flex items-center justify-center gap-2 rounded-xl border border-[#848688] bg-[#37475A] px-4 py-3 text-xs font-extrabold text-white transition-colors hover:bg-[#485769]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" />LIVE SHOPPING
        </Link>
      </div>
    </div>
  );
}

function CategoriesSheet({ categories, onClose }: { categories: HomeCategory[]; onClose: () => void }) {
  const dialogRef = useDialogFocus();
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div ref={dialogRef} className="fixed inset-0 z-[110] lg:hidden" role="dialog" aria-modal="true" aria-label="Categories">
      <button data-backdrop aria-label="Close categories" onClick={onClose} className="absolute inset-0 h-full w-full bg-[#131A22]/60 backdrop-blur-sm" />
      <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-[#3a4553] bg-[#232F3E] pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-[#DDDDDD] shadow-2xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-[#3a4553] bg-[#131A22] px-4 py-3 text-white">
          <strong className="text-sm font-extrabold text-white">All Categories</strong>
          <button onClick={onClose} aria-label="Close categories" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#37475A] text-white transition-colors hover:bg-[#485769]"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-1 p-3">
          {categories.map(category => (
            <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={onClose} className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center text-[10px] font-semibold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#37475A] text-xl text-white">{category.icon || '◈'}</span>
              <span className="w-full truncate">{category.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function MobileB2BNav({ categories, menuOpen, onMenuClose }: { categories: HomeCategory[]; menuOpen: boolean; onMenuClose: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useDispatch();
  const count = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  useEffect(() => { setCategoriesOpen(false); }, [pathname]);

  const items: Array<{ key: string; label: string; icon: MarketplaceIconName; ai?: boolean }> = [
    { key: 'home', label: 'Home', icon: 'home' },
    { key: 'categories', label: 'Categories', icon: 'grid' },
    { key: 'live', label: 'Live', icon: 'play' },
    { key: 'ai', label: 'AI Search', icon: 'search', ai: true },
    { key: 'cart', label: 'Cart', icon: 'cart' },
    { key: 'account', label: 'Account', icon: 'user' },
  ];

  return (
    <>
      {menuOpen && <MenuSheet onClose={onMenuClose} />}
      {categoriesOpen && <CategoriesSheet categories={categories} onClose={() => setCategoriesOpen(false)} />}
      <nav aria-label="Mobile primary navigation" className="fixed inset-x-0 bottom-0 z-[84] border-t border-[#3a4553] bg-[#232F3E] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(19,26,34,0.28)] lg:hidden">
        <div className="grid h-16 grid-cols-6">
          {items.map(item => {
            const active = item.key === 'categories' ? categoriesOpen
              : item.key === 'home' ? pathname === '/'
              : item.key === 'live' ? pathname.startsWith('/live')
              : item.key === 'ai' ? pathname.startsWith('/search')
              : item.key === 'account' ? pathname.startsWith('/profile') || pathname.startsWith('/account')
              : false;
            if (item.key === 'categories') {
              return <button key={item.key} onClick={() => setCategoriesOpen(value => !value)} aria-expanded={categoriesOpen} className={`flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold transition-colors ${active ? 'bg-[#37475A]/60 text-white' : 'text-[#CCCCCC] hover:text-white'}`}><MarketplaceIcon name={item.icon} className="h-5 w-5" /><span>{item.label}</span></button>;
            }
            if (item.key === 'ai') {
              return (
                <button key={item.key} onClick={() => router.push('/search?ai=1')} aria-label="AI search" className={`relative flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold transition-colors ${active ? 'text-white' : 'text-[#CCCCCC] hover:text-white'}`}>
                  <span className="flex h-10 w-10 -translate-y-1 items-center justify-center rounded-full border border-[#848688] bg-[#37475A] text-white shadow-lg">✨</span>
                  <span className="-mt-1.5">{item.label}</span>
                </button>
              );
            }
            if (item.key === 'cart') {
              return <button key={item.key} onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${count} items`} className={`relative flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold transition-colors ${active ? 'bg-[#37475A]/60 text-white' : 'text-[#CCCCCC] hover:text-white'}`}><span className="relative"><MarketplaceIcon name={item.icon} className="h-5 w-5" />{count > 0 && <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-700 px-1 text-[8px] font-bold text-white">{count > 99 ? '99+' : count}</span>}</span><span>{item.label}</span></button>;
            }
            return <Link key={item.key} href={item.key === 'home' ? '/' : item.key === 'live' ? '/live' : isAuthenticated ? '/profile' : '/login'} className={`flex flex-col items-center justify-center gap-0.5 text-[9px] font-semibold transition-colors ${active ? 'bg-[#37475A]/60 text-white' : 'text-[#CCCCCC] hover:text-white'}`} aria-current={active ? 'page' : undefined}>{item.key === 'live' && <span className="relative"><MarketplaceIcon name={item.icon} className="h-5 w-5" /><span className="absolute -right-1.5 -top-1 h-2 w-2 animate-pulse rounded-full bg-rose-500 ring-2 ring-[#232F3E]" /></span>}{item.key !== 'live' && <MarketplaceIcon name={item.icon} className="h-5 w-5" />}<span>{item.label}</span></Link>;
          })}
        </div>
      </nav>
    </>
  );
}
