'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import MenuHeader from '@/components/layout/MenuHeader';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import api from '@/lib/api';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from './MarketplaceIcon';
import MarketplaceMediaSearch from './MarketplaceMediaSearch';
import type { HomeCategory } from './types';
import { formatNaira } from '@/lib/constants';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import SmartImage from '@/components/ui/SmartImage';

export function LocationControl() {
  const locationLabelId = useId();
  const locationValueId = useId();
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
    <button onClick={() => setEditing(value => !value)} className="flex items-center gap-2 text-left" aria-expanded={editing} aria-labelledby={`${locationLabelId} ${locationValueId}`}>
      <MarketplaceIcon name="pin" className="h-5 w-5 text-slate-800" /><span><span id={locationLabelId} className="sr-only">Delivery location:</span><span aria-hidden="true" className="block text-[10px] leading-none text-slate-500">Deliver to</span><strong id={locationValueId} className="block max-w-36 truncate text-xs text-slate-900">{location}</strong></span>
    </button>
    {editing && (
      <form onSubmit={event => { event.preventDefault(); save(); }} className="absolute left-0 top-full z-[70] mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
        <label className="text-xs font-semibold text-slate-700">Delivery city and country
          <input value={draft} onChange={event => setDraft(event.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500" />
        </label>
        <button type="submit" className="mt-2 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-bold text-white">Use location</button>
      </form>
    )}
  </div>;
}

export function MarketplaceSearch({ categories, compact = false }: { categories: HomeCategory[]; compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [focused, setFocused] = useState(false);
  const [vendorSuggestions, setVendorSuggestions] = useState<Array<{ id: number; label: string; is_verified?: boolean; store_url?: string }>>([]);
  const [productSuggestions, setProductSuggestions] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const q = query.trim();
    if (!q) {
      setVendorSuggestions([]);
      setProductSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      Promise.resolve(api?.get?.('/search/autocomplete', { params: { q } }))
        .then((res: any) => {
          if (cancelled) return;
          const v = Array.isArray(res?.data?.data?.vendors) ? res.data.data.vendors : [];
          const sampleV: any[] = [];
          const seen = new Set(v.map((item: { id: number }) => item.id));
          const p = [...(res?.data?.data?.suggestions ?? []), ...(res?.data?.data?.tags ?? [])]
            .map((item: { label?: string }) => item?.label)
            .filter(Boolean) as string[];
          setVendorSuggestions([...v, ...sampleV.filter((item) => !seen.has(item.id))].slice(0, 5));
          setProductSuggestions(p.slice(0, 5));
        })
        .catch(() => undefined);
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setFocused(false);
      }
    }
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  function search(event?: React.FormEvent, overrideQuery?: string) {
    event?.preventDefault();
    setFocused(false);
    const q = (overrideQuery ?? query).trim();
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (category) params.set('categoryId', category);
    router.push(`/search?${params.toString()}`);
  }

  const showDropdown = focused && query.trim().length > 0 && (vendorSuggestions.length > 0 || productSuggestions.length > 0);

  return <div ref={containerRef} className={`relative ${compact ? 'w-full' : 'min-w-0 flex-1'}`}>
    {/* `relative` anchors the image/voice error popover; the bar itself keeps
        its own rounded corners on the end controls instead of clipping with
        overflow-hidden, so the popover can render below the field. */}
    <form onSubmit={search} className="relative flex h-11 rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-100">
      {!compact && (
        <div className="relative hidden shrink-0 items-center border-r border-slate-200 xl:flex">
          <select aria-label="Search category" value={category} onChange={event => setCategory(event.target.value)} className="h-full max-w-[10rem] cursor-pointer appearance-none truncate rounded-l-lg bg-white pl-3 pr-7 text-xs font-semibold text-slate-700 outline-none">
            <option value="">All Categories</option>
            {categories.map(item => <option key={item.id} value={item.id}>{homepageCategoryLabel(item.name)}</option>)}
          </select>
          <MarketplaceIcon name="chevronDown" className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-500" />
        </div>
      )}
      <input value={query} onFocus={() => setFocused(true)} onChange={event => { setQuery(event.target.value); setFocused(true); }} placeholder="Search for products, vendors, brands and more..." aria-label="Search marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none"/>
      {/* Image + voice search live inside the bar as icons. */}
      <MarketplaceMediaSearch appearance="icon" onTranscript={setQuery} />
      <button type="submit" aria-label="Search" className="flex w-12 shrink-0 items-center justify-center rounded-r-lg bg-primary-700 text-white transition hover:bg-primary-900"><MarketplaceIcon name="search"/></button>
    </form>
    {showDropdown && (
      <div className="absolute inset-x-0 top-full z-[95] mt-1 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
        {vendorSuggestions.length > 0 && (
          <div className="mb-1">
            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Vendor Stores</p>
            {vendorSuggestions.map(vendor => (
              <Link
                key={vendor.id}
                href={vendor.store_url || `/stores/${vendor.id}`}
                onClick={() => setFocused(false)}
                className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-[#E5E7EB] hover:text-primary-800"
              >
                <span className="truncate">🏪 {vendor.label}{vendor.is_verified ? ' · ✓ Verified' : ''}</span>
                <span className="shrink-0 text-[10px] font-bold text-primary-700">Visit store →</span>
              </Link>
            ))}
          </div>
        )}
        {productSuggestions.length > 0 && (
          <div>
            <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Products</p>
            {productSuggestions.map((label, idx) => (
              <button
                key={`${label}-${idx}`}
                type="button"
                onClick={() => {
                  setQuery(label);
                  search(undefined, label);
                }}
                className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
              >
                🛍️ {label}
              </button>
            ))}
          </div>
        )}
      </div>
    )}
  </div>;
}

export interface HeaderOverrides { navLinks?: Array<{ label: string; url: string }>; logoUrl?: string; showSearch?: boolean; showWishlist?: boolean; showNotifications?: boolean; searchPosition?: 'inline' | 'above' | 'below'; showCart?: boolean; showAccount?: boolean; navBackground?: string }

export default function MarketplaceHeader({ categories, walletBalance, overrides = {} }: { categories: HomeCategory[]; walletBalance: number | null; overrides?: HeaderOverrides }) {
  const showSearch = overrides.showSearch !== false;
  const showWishlist = overrides.showWishlist !== false;
  const showNotifications = overrides.showNotifications !== false;
  const showCart = overrides.showCart !== false;
  const showAccount = overrides.showAccount !== false;
  const position = overrides.searchPosition ?? 'inline';
  const inlineSearch = showSearch && position === 'inline';
  const searchRow = showSearch && position !== 'inline'
    ? <div data-testid="header-search-row" className="py-2.5"><MarketplaceSearch categories={categories}/></div>
    : null;
  const dispatch = useDispatch();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const count = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  useExclusiveMenu('account', accountOpen, () => setAccountOpen(false));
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
        {/* Mobile / tablet (< xl): "Deliver to", the search bar and the
            wishlist heart on one line, followed by cart, notifications and the
            profile icon. On phones the search field drops to its own
            full-width line and keeps the heart at its end. The header itself
            carries no logo — the global menu above already shows the brand. */}
        {position === 'above' && searchRow}
        <div data-testid="header-mobile" className="xl:hidden">
          <div className="flex flex-wrap items-center gap-2 py-2.5">
            <div className="shrink-0"><LocationControl/></div>
            <div className={inlineSearch ? 'order-last flex w-full min-w-0 items-center gap-2 sm:order-none sm:w-auto sm:flex-1' : 'ml-auto flex items-center gap-2'}>
              <div className="min-w-0 flex-1">{inlineSearch && <MarketplaceSearch categories={categories} compact/>}</div>
              {showWishlist && <Link href="/wishlist" aria-label="Wishlist" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-primary-300 hover:text-primary-700"><MarketplaceIcon name="heart"/></Link>}
            </div>
            <div className="ml-auto flex items-center gap-1 sm:ml-0">
              {showCart && <button onClick={() => dispatch(setCartOpen(true))} aria-label="Cart" className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-100"><MarketplaceIcon name="cart"/>{count > 0 && <span className="absolute right-0 top-0 rounded-full bg-primary-700 px-1 text-[9px] font-bold text-white">{count}</span>}</button>}
              {showNotifications && (isAuthenticated ? <NotificationBell/> : <Link href="/login" aria-label="Notifications" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-100"><MarketplaceIcon name="bell"/></Link>)}
              {showAccount && <Link href={isAuthenticated ? '/profile' : '/login'} aria-label={isAuthenticated ? 'My profile' : 'Sign in'} title={isAuthenticated ? 'My profile' : 'Sign in'} className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary-100 text-xs font-bold text-primary-700 ring-1 ring-slate-200">{avatar ? <SmartImage src={avatar} alt="" className="h-full w-full object-cover" /> : isAuthenticated ? name[0] : <MarketplaceIcon name="user"/>}</Link>}
            </div>
          </div>
        </div>

        {/* Desktop (xl+): "Deliver to", search bar, wishlist heart, cart,
            notifications and the profile icon — no logo, and no "Hi, Guest"
            text: the profile control is the avatar/user icon beside the bell. */}
        <div data-testid="header-desktop" className="hidden items-center gap-5 py-3 xl:flex">
          <div className="shrink-0"><LocationControl/></div>
          <div className="min-w-0 flex-1">{inlineSearch && <MarketplaceSearch categories={categories}/>}</div>
          <div className="flex shrink-0 items-center gap-4">{showWishlist && <Link href="/wishlist" className="flex items-center gap-2 text-xs font-semibold"><MarketplaceIcon name="heart"/>Wishlist</Link>}{showCart && <button onClick={() => dispatch(setCartOpen(true))} className="relative flex items-center gap-2 text-xs font-semibold"><MarketplaceIcon name="cart"/>Cart{count > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-primary-700 px-1.5 py-0.5 text-[9px] text-white">{count}</span>}</button>}{showNotifications && (isAuthenticated ? <NotificationBell/> : <Link href="/login" aria-label="Notifications" className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 transition hover:bg-slate-100"><MarketplaceIcon name="bell"/></Link>)}{showAccount && <div className="relative" ref={accountRef}><button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" aria-label="Account menu" title="Account" className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-primary-100 text-xs font-bold text-primary-700 ring-1 ring-slate-200">{avatar ? <SmartImage src={avatar} alt="" className="h-full w-full object-cover" /> : isAuthenticated ? name[0] : <MarketplaceIcon name="user"/>}</button>{accountOpen && <div role="menu" aria-label="Account" className="absolute right-0 top-full z-[70] mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"><MenuHeader onClose={() => setAccountOpen(false)} closeLabel="Close account menu" tone="light" /><div className="p-2">{isAuthenticated ? <><Link href="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Profile</Link><Link href="/dashboard" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Dashboard</Link><Link href="/orders" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Orders</Link></> : <><Link href="/login" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Sign in</Link><Link href="/register" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Create account</Link></>}</div></div>}</div>}</div>
        </div>
        {position === 'below' && searchRow}
      </div>
    </header>
    <MarketplaceNavigation walletBalance={walletBalance} background={overrides.navBackground}/>
  </>;
}

export function MarketplaceNavigation({ walletBalance, background }: { walletBalance: number | null; background?: string }) {
  const isAuthenticated = useIsAuthenticated();
  const defaults = [['Home','/'],['Shop','/products'],['Vendors','/store'],['Food Vendors','/food-vendors'],['Services','/professional-services'],['Deals','/products?deals=1'],['Live','/live'],['Plans & pricing','/plans'],['Subscriptions','/subscriptions'],['Digital Products','/products?productType=DIGITAL'],['New Arrivals','/products?sort=newest'],['All pages','/all-pages']];
  return <nav aria-label="Marketplace navigation" style={background ? { backgroundColor: background } : undefined} className="hidden border-b border-[#3a4553] bg-[#232F3E] text-white xl:block"><div className="mx-auto flex h-12 max-w-[1540px] items-center px-5 xl:px-8"><Link href="/products" className="mr-6 flex h-9 w-48 items-center justify-between rounded-md border border-[#848688]/60 bg-[#37475A] px-4 text-xs font-bold text-white transition-colors hover:border-white hover:bg-[#485769]"><span className="flex items-center gap-2"><MarketplaceIcon name="menu" className="h-4 w-4"/>All Categories</span><MarketplaceIcon name="chevronDown" className="h-4 w-4"/></Link><div className="flex h-full min-w-0 flex-1 items-center gap-5 overflow-hidden">{defaults.map(([label,href], index) => <Link key={label} href={href} className={`relative flex h-full shrink-0 items-center px-2 text-xs font-bold transition-colors ${index === 0 ? 'text-white after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:bg-white' : 'text-[#DDDDDD] hover:bg-[#37475A] hover:text-white'}`}>{label}{label === 'Subscriptions' && <span className="ml-1 rounded-full bg-rose-700 px-1.5 py-0.5 text-[8px] text-white">HOT</span>}</Link>)}</div><div className="ml-4 flex shrink-0 items-center gap-5 border-l border-[#3a4553] pl-5 text-[#DDDDDD]">{isAuthenticated && walletBalance !== null && <Link href="/wallet" className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs text-white hover:underline"><MarketplaceIcon name="wallet"/><span className="shrink-0"><strong className="block whitespace-nowrap">Wallet</strong><span className="block whitespace-nowrap text-[10px] text-[#CCCCCC]">{formatNaira(walletBalance ?? 0)}</span></span></Link>}<Link href="/orders" className="flex items-center gap-1 text-xs font-semibold text-[#DDDDDD] hover:text-white"><MarketplaceIcon name="orders"/>Orders</Link><Link href="/messages" className="flex items-center gap-1 text-xs font-semibold text-[#DDDDDD] hover:text-white"><MarketplaceIcon name="messages"/>Messages</Link></div></div></nav>;
}
