'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from './MarketplaceIcon';
import MarketplaceMediaSearch from './MarketplaceMediaSearch';
import type { HomeCategory } from './types';
import { formatNaira } from '@/lib/constants';
import BrandLogo from '@/components/brand/BrandLogo';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

function Brand() { return <BrandLogo />; }

export function LocationControl() {
  const [location, setLocation] = useState('Choose location');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    const stored = loadCustomerLocation();
    if (!stored?.city) return;
    const value = `${stored.city}${stored.country ? `, ${stored.country}` : ''}`;
    setLocation(value);
    setDraft(value);
  }, []);

  function save() {
    const value = draft.trim();
    const [city, ...countryParts] = value.split(',').map(part => part.trim());
    if (!city) return;
    saveCustomerLocation({ city, country: countryParts.join(', ') || undefined, source: 'manual' });
    setLocation(value);
    setEditing(false);
  }

  return <div className="relative">
    <button onClick={() => setEditing(value => !value)} className="flex items-center gap-2 text-left" aria-expanded={editing} aria-label={`Delivery location: ${location}`}>
      <MarketplaceIcon name="pin" className="h-5 w-5 text-slate-800" /><span><span className="block text-[10px] leading-none text-slate-500">Deliver to</span><strong className="block max-w-36 truncate text-xs text-slate-900">{location}</strong></span>
    </button>
    {editing && (
      <form onSubmit={event => { event.preventDefault(); save(); }} className="absolute left-0 top-full z-[70] mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
        <label className="text-xs font-semibold text-slate-700">Delivery city and country
          <input value={draft} onChange={event => setDraft(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500" />
        </label>
        <button type="submit" className="mt-2 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-bold text-white">Use location</button>
      </form>
    )}
  </div>;
}

export function MarketplaceSearch({ categories, compact = false }: { categories: HomeCategory[]; compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');

  function search(event?: React.FormEvent) {
    event?.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('categoryId', category);
    router.push(`/search?${params.toString()}`);
  }

  return <div className={compact ? 'w-full' : 'min-w-0 flex-1'}>
    {/* `relative` anchors the image/voice error popover; the bar itself keeps
        its own rounded corners on the end controls instead of clipping with
        overflow-hidden, so the popover can render below the field. */}
    <form onSubmit={search} className="relative flex h-11 rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-100">
      {!compact && <select aria-label="Search category" value={category} onChange={event => setCategory(event.target.value)} className="hidden w-32 rounded-l-lg border-r border-slate-200 bg-white px-3 text-xs font-semibold outline-none xl:block"><option value="">All Categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
      <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search for products, brands and more..." aria-label="Search marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none"/>
      {/* Image + voice search live inside the bar as icons. */}
      <MarketplaceMediaSearch appearance="icon" onTranscript={setQuery} />
      <button type="submit" aria-label="Search" className="flex w-12 shrink-0 items-center justify-center rounded-r-lg bg-violet-700 text-white transition hover:bg-violet-800"><MarketplaceIcon name="search"/></button>
    </form>
  </div>;
}

export default function MarketplaceHeader({ categories, walletBalance }: { categories: HomeCategory[]; walletBalance: number | null }) {
  const dispatch = useDispatch();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const count = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const name = user?.firstName || 'Guest';
  const avatar = user?.avatarUrl;

  useEffect(() => {
    if (!accountOpen) return;
    function onOutside(event: MouseEvent) { if (accountRef.current && !accountRef.current.contains(event.target as Node)) setAccountOpen(false); }
    function onEscape(event: KeyboardEvent) { if (event.key === 'Escape') setAccountOpen(false); }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, [accountOpen]);

  return <>
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto max-w-[1540px] px-3 sm:px-5 xl:px-8">
        {/* Mobile / tablet (< xl): brand and account actions on the first
            row, then the delivery location, search bar and wishlist heart on
            the next one, so the search field sits between "Deliver to" and the
            heart exactly as it does on the desktop row. On the narrowest
            phones the search field takes its own full-width line and keeps the
            heart at its end. */}
        <div data-testid="header-mobile" className="xl:hidden">
          <div className="flex items-center justify-between gap-3 py-2">
            <Brand/>
            <div className="flex items-center gap-1">
              <button onClick={() => dispatch(setCartOpen(true))} aria-label="Cart" className="relative p-2"><MarketplaceIcon name="cart"/>{count > 0 && <span className="absolute right-0 top-0 rounded-full bg-violet-700 px-1 text-[9px] font-bold text-white">{count}</span>}</button>
              {isAuthenticated ? <NotificationBell/> : <Link href="/login" aria-label="Notifications" className="p-2"><MarketplaceIcon name="bell"/></Link>}
              <Link href={isAuthenticated ? '/profile' : '/login'} aria-label={isAuthenticated ? 'My account' : 'Sign in'} className="ml-1 flex items-center gap-2 rounded-full p-1"><span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-xs font-bold text-violet-700">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover"/> : name[0]}</span><span className="hidden text-xs sm:block"><span className="block text-slate-500">Hi, {name}</span><strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong></span></Link>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-3">
            <div className="shrink-0"><LocationControl/></div>
            <div className="order-last flex w-full min-w-0 items-center gap-2 sm:order-none sm:w-auto sm:flex-1">
              <div className="min-w-0 flex-1"><MarketplaceSearch categories={categories} compact/></div>
              <Link href="/wishlist" aria-label="Wishlist" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-violet-300 hover:text-violet-700"><MarketplaceIcon name="heart"/></Link>
            </div>
          </div>
        </div>

        {/* Desktop (xl+): logo, "Deliver to", the search bar, then the
            wishlist heart and the cart/account actions — the search field is
            flanked by the location control and the heart. */}
        <div data-testid="header-desktop" className="hidden items-center gap-5 py-3 xl:flex">
          <Brand/>
          <div className="shrink-0"><LocationControl/></div>
          <div className="min-w-0 flex-1"><MarketplaceSearch categories={categories}/></div>
          <div className="flex shrink-0 items-center gap-4"><Link href="/wishlist" className="flex items-center gap-2 text-xs font-semibold"><MarketplaceIcon name="heart"/>Wishlist</Link><button onClick={() => dispatch(setCartOpen(true))} className="relative flex items-center gap-2 text-xs font-semibold"><MarketplaceIcon name="cart"/>Cart{count > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-violet-700 px-1.5 py-0.5 text-[9px] text-white">{count}</span>}</button><div className="relative" ref={accountRef}><button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover"/> : name[0]}</span><span className="text-left text-xs"><span className="block text-slate-500">Hi, {name}</span><strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong></span><MarketplaceIcon name="chevronDown" className="h-4 w-4"/></button>{accountOpen && <div className="absolute right-0 top-full z-[70] mt-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">{isAuthenticated ? <><Link href="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Profile</Link><Link href="/dashboard" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Dashboard</Link><Link href="/orders" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Orders</Link></> : <><Link href="/login" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Sign in</Link><Link href="/register" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Create account</Link></>}</div>}</div></div>
        </div>
      </div>
    </header>
    <MarketplaceNavigation walletBalance={walletBalance}/>
  </>;
}

export function MarketplaceNavigation({ walletBalance }: { walletBalance: number | null }) {
  const isAuthenticated = useIsAuthenticated();
  const links = [['Home','/'],['Shop','/products'],['Vendors','/store'],['Food','/food'],['Deals','/products?deals=1'],['Live','/live'],['Subscriptions','/subscriptions'],['Digital Products','/products?productType=DIGITAL'],['New Arrivals','/products?sort=newest'],['All pages','/all-pages']];
  return <nav aria-label="Marketplace navigation" className="hidden border-b border-slate-200 bg-white xl:block"><div className="mx-auto flex h-12 max-w-[1540px] items-center px-5 xl:px-8"><Link href="/products" className="mr-7 flex h-9 w-48 items-center justify-between rounded-lg bg-violet-700 px-4 text-xs font-bold text-white"><span className="flex items-center gap-2"><MarketplaceIcon name="menu" className="h-4 w-4"/>All Categories</span><MarketplaceIcon name="chevronDown" className="h-4 w-4"/></Link><div className="flex h-full min-w-0 flex-1 items-center gap-7 overflow-hidden">{links.map(([label,href], index) => <Link key={label} href={href} className={`relative flex h-full shrink-0 items-center text-xs font-bold ${index === 0 ? 'text-violet-700 after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:bg-violet-700' : 'text-slate-800 hover:text-violet-700'}`}>{label}{label === 'Subscriptions' && <span className="ml-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] text-white">HOT</span>}</Link>)}</div><div className="ml-4 flex shrink-0 items-center gap-5 border-l border-slate-200 pl-5">{isAuthenticated && walletBalance !== null && <Link href="/wallet" className="flex items-center gap-2 text-xs"><MarketplaceIcon name="wallet"/><span><strong className="block">Wallet</strong><span className="text-[10px] text-slate-500">{formatNaira(walletBalance ?? 0)}</span></span></Link>}<Link href="/orders" className="flex items-center gap-1 text-xs font-semibold"><MarketplaceIcon name="orders"/>Orders</Link><Link href="/messages" className="flex items-center gap-1 text-xs font-semibold"><MarketplaceIcon name="messages"/>Messages</Link><div className="flex items-center gap-1"><NotificationBell/></div></div></div></nav>;
}
