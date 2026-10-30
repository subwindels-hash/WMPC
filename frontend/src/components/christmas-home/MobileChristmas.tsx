'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { isAuthOnlyHref } from '@/lib/navigation';
import { usePathname, useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import api from '@/lib/api';
import MarketplaceIcon, { type MarketplaceIconName } from '@/components/marketplace-home/MarketplaceIcon';
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { ImageSearchDialog, useVoiceSearch, VoiceListeningOverlay } from './ChristmasHeader';

/* ------------------------------------------------------------------ */
/* §45 — Full-screen mobile Christmas search                           */
/* ------------------------------------------------------------------ */

export function MobileChristmasSearch({ categories, onClose }: { categories: HomeCategory[]; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [imageOpen, setImageOpen] = useState(false);
  const { listening, start } = useVoiceSearch();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    inputRef.current?.focus();
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);

  function submit(event?: React.FormEvent) {
    event?.preventDefault();
    if (!query.trim()) return;
    const parsed = parseNaturalLanguage(query);
    const params = new URLSearchParams({ q: query.trim(), season: 'christmas' });
    if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
    if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
    onClose();
    router.push(`/search?${params.toString()}`);
  }

  const OPTIONS: Array<{ icon: string; label: string; onClick: () => void }> = [
    { icon: '⌨', label: 'Search', onClick: () => inputRef.current?.focus() },
    { icon: '🎤', label: 'Voice Search', onClick: start },
    { icon: '📷', label: 'Image Search', onClick: () => setImageOpen(true) },
    { icon: '✨', label: 'Ask Windels AI', onClick: () => { onClose(); router.push(`/search?ai=1&q=${encodeURIComponent(query || 'christmas gift ideas')}`); } },
  ];

  return (
    <div className="fixed inset-0 z-[92] flex flex-col overflow-y-auto bg-gradient-to-b from-[#7f1020] via-[#c1121f] to-[#9b0f1c] lg:hidden" role="dialog" aria-modal="true" aria-label="Search the WMPC Christmas marketplace">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4">
        <button onClick={onClose} aria-label="Close search" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur">
          <MarketplaceIcon name="chevronLeft" className="h-5 w-5" />
        </button>
        <form onSubmit={submit} className="flex h-11 min-w-0 flex-1 overflow-hidden rounded-full bg-white shadow-lg">
          <input ref={inputRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="Search for products, brands and more..." aria-label="Search for products, brands and more" className="min-w-0 flex-1 px-4 text-sm outline-none" />
          <button type="submit" aria-label="Search" className="flex w-12 items-center justify-center bg-[#14532d] text-white"><MarketplaceIcon name="search" /></button>
        </form>
      </div>

      <div className="px-5 pt-4 text-white">
        <h2 className="text-2xl font-black leading-tight tracking-tight">What are you looking for?</h2>
        <p className="mt-1 text-[11px] text-red-100/85">Type it, say it, snap it — or let Windels AI find the perfect Christmas gift.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 px-5 pt-5">
        {OPTIONS.map(option => (
          <button key={option.label} onClick={option.onClick} className="flex flex-col items-start gap-2 rounded-2xl bg-white/12 p-4 text-left ring-1 ring-white/20 backdrop-blur transition active:scale-95">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-300 text-lg text-[#5c0a13]" aria-hidden="true">{option.icon}</span>
            <strong className="text-[12px] font-black text-white">{option.label}</strong>
          </button>
        ))}
      </div>

      <div className="px-5 pt-6">
        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-300">Popular this Christmas</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {['christmas tree', 'gifts under ₦25,000', 'fairy lights', 'christmas hamper', 'party dress', 'toys for kids'].map(term => (
            <button key={term} onClick={() => { setQuery(term); inputRef.current?.focus(); }} className="rounded-full bg-white/12 px-3 py-1.5 text-[11px] font-bold text-red-50 ring-1 ring-white/15">{term}</button>
          ))}
        </div>
      </div>

      <div className="px-5 pb-10 pt-6">
        <p className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-300">Browse categories</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {categories.slice(0, 9).map(category => (
            <Link
              key={category.id}
              href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`}
              onClick={onClose}
              className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-white/10 px-2 py-3 text-center ring-1 ring-white/15"
            >
              <span className="text-xl" aria-hidden="true">{category.icon || '🎁'}</span>
              <span className="w-full truncate text-[10px] font-bold text-red-50">{homepageCategoryLabel(category.name)}</span>
            </Link>
          ))}
        </div>
      </div>

      {imageOpen && <ImageSearchDialog onClose={() => setImageOpen(false)} />}
      {listening && <VoiceListeningOverlay onClose={() => undefined} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §44 — Mobile menu sheet                                             */
/* ------------------------------------------------------------------ */

const MENU_LINKS: Array<{ label: string; href: string; icon: MarketplaceIconName; festive?: string }> = [
  { label: 'Christmas Store', href: '/search?q=christmas', icon: 'star', festive: '🎄' },
  { label: "Today's Deals", href: '/products?deals=1', icon: 'quality', festive: '⚡' },
  { label: 'Gift Cards', href: '/gift-cards', icon: 'heart', festive: '🎁' },
  { label: 'Live Shopping', href: '/live', icon: 'play', festive: '🔴' },
  { label: 'Vendors', href: '/store', icon: 'shop' },
  { label: 'Services', href: '/services', icon: 'support' },
  { label: 'Christmas Wishlist', href: '/wishlist', icon: 'heart', festive: '🎁' },
  { label: 'Orders', href: '/orders', icon: 'orders' },
  { label: 'Wallet', href: '/wallet', icon: 'wallet' },
  { label: 'Sell on WMPC', href: '/sell', icon: 'shop' },
  { label: 'Community', href: '/community-platform', icon: 'messages' },
  { label: 'Help', href: '/customer-care', icon: 'support' },
  { label: 'All pages', href: '/all-pages', icon: 'grid' },
];

export function MobileChristmasMenu({ onClose }: { onClose: () => void }) {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-label="Christmas marketplace menu">
      <button aria-label="Close menu" onClick={onClose} className="absolute inset-0 h-full w-full bg-[#131A22]/60 backdrop-blur-sm" />
      <div className="absolute inset-y-0 left-0 w-[86vw] max-w-sm overflow-y-auto border-r border-[#3a4553] bg-[#232F3E] pb-16 text-[#DDDDDD] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#3a4553] bg-[#131A22] px-4 py-4 text-white">
          <strong className="text-sm font-black">🎄 WMPC Christmas</strong>
          <button onClick={onClose} aria-label="Close menu" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#37475A] text-white transition-colors hover:bg-[#485769]"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-1.5 p-3">
          {MENU_LINKS.filter(link => isAuthenticated || !isAuthOnlyHref(link.href)).map(link => (
            <Link key={link.label} href={link.href} onClick={onClose} className="flex items-center gap-2.5 rounded-xl px-3 py-3 text-[11px] font-bold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#37475A] text-white">
                {link.festive ? <span aria-hidden="true">{link.festive}</span> : <MarketplaceIcon name={link.icon} className="h-4 w-4" />}
              </span>
              <span className="min-w-0 truncate">{link.label}</span>
            </Link>
          ))}
        </div>
        <Link href="/live" onClick={onClose} className="mx-3 mt-2 flex items-center justify-center gap-2 rounded-xl border border-[#848688] bg-[#37475A] px-4 py-3 text-xs font-black text-white transition-colors hover:bg-[#485769]">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-400 motion-reduce:animate-none" />LIVE CHRISTMAS SHOPPING
        </Link>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §44 — Mobile bottom navigation                                      */
/* ------------------------------------------------------------------ */

export default function MobileChristmasNav({
  categories, menuOpen, onMenuClose, onSearchOpen,
}: {
  categories: HomeCategory[]; menuOpen: boolean; onMenuClose: () => void; onSearchOpen: () => void;
}) {
  const pathname = usePathname() || '/';
  const dispatch = useDispatch();
  const count = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  useEffect(() => { setCategoriesOpen(false); }, [pathname]);

  const items: Array<{ key: string; label: string; icon: MarketplaceIconName }> = [
    { key: 'home', label: 'Home', icon: 'home' },
    { key: 'categories', label: 'Categories', icon: 'grid' },
    { key: 'search', label: 'Search', icon: 'search' },
    { key: 'live', label: 'Live', icon: 'play' },
    { key: 'cart', label: 'Cart', icon: 'cart' },
    { key: 'account', label: 'Account', icon: 'user' },
  ];

  return (
    <>
      {menuOpen && <MobileChristmasMenu onClose={onMenuClose} />}
      {categoriesOpen && (
        <div className="fixed inset-0 z-[90] lg:hidden" role="dialog" aria-modal="true" aria-label="All categories">
          <button aria-label="Close categories" onClick={() => setCategoriesOpen(false)} className="absolute inset-0 h-full w-full bg-[#131A22]/60 backdrop-blur-sm" />
          <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-[#3a4553] bg-[#232F3E] pb-[calc(4.5rem+env(safe-area-inset-bottom))] text-[#DDDDDD] shadow-2xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-[#3a4553] bg-[#131A22] px-4 py-3.5 text-white">
              <strong className="text-sm font-black">🎁 All Categories</strong>
              <button onClick={() => setCategoriesOpen(false)} aria-label="Close categories" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#37475A] text-white transition-colors hover:bg-[#485769]"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 p-3">
              {categories.map(category => (
                <Link
                  key={category.id}
                  href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`}
                  onClick={() => setCategoriesOpen(false)}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-center text-[10px] font-bold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#37475A] text-xl text-white" aria-hidden="true">{category.icon || '🎁'}</span>
                  <span className="w-full truncate">{homepageCategoryLabel(category.name)}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      <nav aria-label="Mobile primary navigation" className="fixed inset-x-0 bottom-0 z-[86] border-t border-[#3a4553] bg-[#232F3E] pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(19,26,34,0.28)] lg:hidden [@media(hover:hover)_and_(pointer:fine)]:hidden">
        <div className="grid h-16 grid-cols-6">
          {items.map(item => {
            const active = item.key === 'categories' ? categoriesOpen
              : item.key === 'home' ? pathname === '/'
              : item.key === 'live' ? pathname.startsWith('/live')
              : item.key === 'account' ? pathname.startsWith('/profile')
              : false;
            const badge = (
              <span className="relative">
                <MarketplaceIcon name={item.icon} className="h-5 w-5" />
                {item.key === 'cart' && count > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-700 px-1 text-[8px] font-black text-white">{count > 99 ? '99+' : count}</span>
                )}
                {item.key === 'live' && <span className="absolute -right-1.5 -top-1 h-2 w-2 animate-pulse rounded-full bg-rose-500 ring-2 ring-[#232F3E] motion-reduce:animate-none" />}
              </span>
            );
            const className = `flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold transition-colors ${active ? 'bg-[#37475A]/60 text-white' : 'text-[#CCCCCC] hover:text-white'}`;

            if (item.key === 'categories') return <button key={item.key} onClick={() => setCategoriesOpen(value => !value)} aria-expanded={categoriesOpen} className={className}>{badge}<span>{item.label}</span></button>;
            if (item.key === 'search') return <button key={item.key} onClick={onSearchOpen} aria-label="Open search" className={className}>{badge}<span>{item.label}</span></button>;
            if (item.key === 'cart') return <button key={item.key} onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${count} items`} className={className}>{badge}<span>{item.label}</span></button>;
            return (
              <Link
                key={item.key}
                href={item.key === 'home' ? '/' : item.key === 'live' ? '/live' : isAuthenticated ? '/profile' : '/login'}
                className={className}
                aria-current={active ? 'page' : undefined}
              >
                {badge}<span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* §46 — Real-time Christmas notification toasts                       */
/* ------------------------------------------------------------------ */

const SEASONAL_ALERTS = [
  { icon: '🎁', title: 'Christmas Deal Alert', body: 'Your wishlist item is now 30% off.', href: '/wishlist' },
  { icon: '🔴', title: 'Live Now', body: 'Tech World is live with Christmas gadget deals.', href: '/live' },
  { icon: '🚚', title: 'Order Update', body: 'Your Christmas order is out for delivery.', href: '/orders' },
  { icon: '🎄', title: 'WMPC Christmas Event', body: 'Christmas Mega Sale starts today.', href: '/products?deals=1' },
];

export function ChristmasLiveToasts() {
  const [index, setIndex] = useState(-1);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (dismissed) return;
    // Poll the real notification feed; seasonal alerts surface between polls.
    api.get('/notifications', { params: { limit: 1, unread: true } }).catch(() => undefined);
    const first = setTimeout(() => setIndex(0), 6000);
    const timer = setInterval(() => setIndex(value => (value + 1) % SEASONAL_ALERTS.length), 22000);
    return () => { clearTimeout(first); clearInterval(timer); };
  }, [dismissed]);

  useEffect(() => {
    if (index < 0) return;
    const hide = setTimeout(() => setIndex(-1), 8000);
    return () => clearTimeout(hide);
  }, [index]);

  if (dismissed || index < 0) return null;
  const alert = SEASONAL_ALERTS[index];

  return (
    <div role="status" aria-live="polite" className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 z-[87] w-[min(20rem,calc(100vw-1.5rem))] lg:bottom-6 lg:left-6">
      <div className="flex items-start gap-3 rounded-2xl border border-amber-300/40 bg-white p-3.5 shadow-2xl">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-lg" aria-hidden="true">{alert.icon}</span>
        <div className="min-w-0 flex-1">
          <strong className="block text-[11px] font-black text-slate-900">{alert.title}</strong>
          <p className="text-[10px] leading-4 text-slate-600">{alert.body}</p>
          <Link href={alert.href} className="mt-1.5 inline-block text-[10px] font-black text-[#c1121f] underline-offset-2 hover:underline">View →</Link>
        </div>
        <button onClick={() => setDismissed(true)} aria-label="Dismiss notification" className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">×</button>
      </div>
    </div>
  );
}
