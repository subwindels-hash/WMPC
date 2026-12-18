'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSignOut } from '@/hooks/useSignOut';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import api from '@/lib/api';
import { transcribeWithBrowser } from '@/lib/voiceSearch';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import { formatNaira, formatPrice } from '@/lib/constants';
import type { EnterpriseService, EnterpriseStore } from './types';
import { BrandLockup } from '@/components/brand/BrandLogo';
import SmartImage from '@/components/ui/SmartImage';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

export function EnterpriseBrand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Windels Marketplace Community home">
      <BrandLockup className={compact ? 'h-8' : 'h-8 sm:h-9'} />
    </Link>
  );
}

export function EnterpriseLocation() {
  const stored = typeof window !== 'undefined' ? loadCustomerLocation() : null;
  const [location, setLocation] = useState(stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Choose location');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(location);
  function save() {
    const value = draft.trim();
    if (!value || value === 'Choose location') { setEditing(false); return; }
    const [city, country = ''] = value.split(',').map(part => part.trim());
    saveCustomerLocation({ city, country, source: 'manual' });
    setLocation(`${city}${country ? `, ${country}` : ''}`); setEditing(false);
  }
  return (
    <div className="relative">
      <button onClick={() => setEditing(value => !value)} className="flex items-center gap-1.5 text-left" aria-expanded={editing} aria-label={`Deliver to ${location}`}>
        <MarketplaceIcon name="pin" className="h-5 w-5 text-slate-800" />
        <span className="hidden lg:block">
          <span className="block text-[10px] leading-none text-slate-500">Deliver to</span>
          <strong className="block max-w-36 truncate text-xs text-slate-900">{location}</strong>
        </span>
      </button>
      {editing && (
        <div className="absolute left-0 top-full z-[75] mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <label className="text-xs font-semibold text-slate-700">Delivery city and country
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- this field is inside a popover the user has just deliberately opened, and focusing it is the reason they opened it. Autofocus is harmful when it moves focus unrequested on page load; here it prevents an extra tab for keyboard users rather than stealing focus from them. */}
            <input autoFocus value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => event.key === 'Enter' && save()} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500" />
          </label>
          <p className="mt-1.5 text-[10px] text-slate-400">Your location tailors availability, delivery estimates and nearby sellers.</p>
          <button onClick={save} className="mt-2 rounded-lg bg-primary-700 px-3 py-1.5 text-xs font-bold text-white">Use location</button>
        </div>
      )}
    </div>
  );
}

/** Natural-language hints: "under ₦150,000" → maxPrice. */
export function parseNaturalLanguage(text: string): Record<string, string> {
  const params: Record<string, string> = {};
  const under = text.match(/under\s*(?:₦|NGN|naira)?\s*([\d,]+)/i);
  if (under) params.maxPrice = under[1].replace(/,/g, '');
  const over = text.match(/(?:over|above|from)\s*(?:₦|NGN|naira)?\s*([\d,]+)/i);
  if (over) params.minPrice = over[1].replace(/,/g, '');
  const color = text.match(/\b(black|white|red|blue|green|brown|pink|purple|gold|silver|grey|gray|yellow|orange)\b/i);
  if (color) params.q = `${color[1]} ${text.replace(new RegExp(`\\b${color[1]}\\b`, 'i'), '')}`.trim().replace(/\s+/g, ' ');
  return params;
}

interface AutocompleteData {
  products: Array<{ id: number; name: string; price: string; image?: string }>;
  categories: HomeCategory[];
  stores: string[];
  services: string[];
  live: HomeLiveStream[];
  tags: string[];
}

function useGlobalSearchData(categories: HomeCategory[], streams: HomeLiveStream[], vendors: HomeVendor[], services: EnterpriseService[]) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<AutocompleteData>({ products: [], categories: [], stores: [], services: [], live: [], tags: [] });
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const voiceAbortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  useEffect(() => {
    function onOutside(event: MouseEvent) { if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false); }
    function onEscape(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, []);

  useEffect(() => () => { voiceAbortRef.current?.abort(); }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) { setOpen(false); setResults({ products: [], categories: [], stores: [], services: [], live: [], tags: [] }); return; }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      let products: AutocompleteData['products'] = [];
      try {
        const res = await api.get('/search/autocomplete', { params: { q } });
        products = (res.data?.data?.suggestions ?? []).filter((item: any) => item.type === 'product').map((item: any) => ({ id: item.id, name: item.label, price: item.price, image: item.image }));
      } catch { /* client-side fallback below */ }
      const needle = q.toLowerCase();
      const matchedCategories = categories.filter(category => category.name.toLowerCase().includes(needle)).slice(0, 4);
      const stores = vendors.filter(vendor => vendor.name.toLowerCase().includes(needle)).map(vendor => vendor.name).slice(0, 3);
      const svc = services.filter(service => service.name.toLowerCase().includes(needle) || service.provider.toLowerCase().includes(needle)).map(service => service.name).slice(0, 3);
      const live = streams.filter(stream => stream.status === 'LIVE' && stream.title.toLowerCase().includes(needle)).slice(0, 2);
      const tags = ([] as string[]);
      setResults({ products, categories: matchedCategories, stores, services: svc, live, tags });
      setOpen(true);
    }, 250);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, categories, streams, vendors, services]);

  function submit() {
    setOpen(false);
    const q = query.trim();
    if (!q) return router.push('/search');
    const params = new URLSearchParams();
    params.set('q', q);
    const parsed = parseNaturalLanguage(q);
    if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
    if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
    if (parsed.q) params.set('q', parsed.q);
    router.push(`/search?${params.toString()}`);
  }

  async function voice() {
    setVoiceError('');
    if (voiceAbortRef.current) {
      voiceAbortRef.current.abort();
      voiceAbortRef.current = null;
      setListening(false);
      return;
    }

    const controller = new AbortController();
    voiceAbortRef.current = controller;
    setListening(true);
    try {
      const result = await transcribeWithBrowser({ language: navigator.language || 'en-US', signal: controller.signal });
      if (controller.signal.aborted || voiceAbortRef.current !== controller) return;
      const transcript = result.text.trim();
      if (!transcript) {
        setVoiceError('No speech detected. Please try again or type your search.');
        return;
      }
      setQuery(transcript);
      setOpen(false);
      const params = new URLSearchParams();
      const parsed = parseNaturalLanguage(transcript);
      const clean = parsed.q ?? transcript;
      params.set('q', clean);
      if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
      if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
      params.set('mode', 'voice');
      params.set('voice', '1');
      router.push(`/search?${params.toString()}`);
    } catch (error) {
      if (controller.signal.aborted || voiceAbortRef.current !== controller) return;
      setVoiceError((error as { message?: string }).message || 'Voice search could not start. Please type your search instead.');
    } finally {
      if (voiceAbortRef.current === controller) {
        voiceAbortRef.current = null;
        setListening(false);
      }
    }
  }

  async function image(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageBusy(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const matches = response.data?.data?.matches ?? [];
      sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
      setOpen(false);
      router.push(matches.length ? `/products?image=1&match=${matches[0].product.id}` : '/products?image=1');
    } catch {
      window.alert('Image search failed. Please try another image.');
    } finally {
      setImageBusy(false);
      event.target.value = '';
    }
  }

  return { query, setQuery, open, setOpen, results, submit, voice, image, listening, voiceError, imageBusy, boxRef, fileRef };
}

export function GlobalSearch({ categories, streams, vendors, services, compact = false }: { categories: HomeCategory[]; streams: HomeLiveStream[]; vendors: HomeVendor[]; services: EnterpriseService[]; compact?: boolean }) {
  const { query, setQuery, open, setOpen, results, submit, voice, image, listening, voiceError, imageBusy, boxRef, fileRef } = useGlobalSearchData(categories, streams, vendors, services);
  const hasResults = Boolean(results.products.length || results.categories.length || results.stores.length || results.services.length || results.live.length);
  const suggestPrice = (label: string) => (
    <button key={`s-${label}`} onClick={() => { setQuery(label); }} className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-600 hover:bg-[#E5E7EB]">
      <span className="text-primary-700">↗</span>“{label}”
    </button>
  );

  return (
    <div ref={boxRef} className={`relative ${compact ? 'w-full' : 'min-w-0 flex-1'}`} role="search">
      <form onSubmit={event => { event.preventDefault(); submit(); }} className={`flex ${compact ? 'h-11' : 'h-12'} overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-100`}>
        <input value={query} onChange={event => setQuery(event.target.value)} onFocus={() => query.trim() && setOpen(true)} placeholder="Search products, services, stores, brands, vendors, creators and more..." aria-label="Search the marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={imageBusy} className="flex w-11 items-center justify-center text-slate-500 transition hover:text-primary-700" title="Search by image" aria-label="Search by image">{imageBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-200 border-t-primary-700" /> : <MarketplaceIcon name="camera" className="h-5 w-5" />}</button>
        <button type="button" onClick={voice} aria-pressed={listening} className={`flex w-11 items-center justify-center transition ${listening ? 'animate-pulse text-rose-600' : 'text-slate-500 hover:text-primary-700'}`} title={listening ? 'Stop voice search' : 'Search by voice'} aria-label={listening ? 'Stop voice search' : 'Search by voice'}><MarketplaceIcon name="mic" className="h-5 w-5" /></button>
        <button type="submit" className="flex w-14 items-center justify-center bg-primary-700 text-white transition hover:bg-primary-900" aria-label="Search"><MarketplaceIcon name="search" className="h-5 w-5" /></button>
      </form>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={image} className="hidden" />
      {listening && (
        <div className="absolute left-1/2 top-full z-[80] mt-2 flex -translate-x-1/2 items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xl" role="status">
          <span className="flex gap-0.5">{['●', '●', '●'].map((dot, index) => <span key={index} className="animate-bounce text-rose-500" style={{ animationDelay: `${index * 120}ms` }}>{dot}</span>)}</span>Listening… speak your search
        </div>
      )}
      {voiceError && <p role="alert" className="absolute left-0 top-full z-[80] mt-2 w-full rounded-lg border border-rose-100 bg-rose-50 p-3 text-xs leading-5 text-rose-700 shadow-lg">{voiceError}</p>}
      {open && query.trim() && (
        <div className="absolute inset-x-0 top-full z-[80] mt-2 max-h-[26rem] overflow-y-auto rounded-xl border border-slate-200 bg-white py-2 shadow-2xl" role="listbox" aria-label="Search suggestions">
          {!hasResults && <p className="px-4 py-6 text-center text-xs text-slate-400">Searching the marketplace…</p>}
          {results.products.length > 0 && (
            <section>
              <p className="px-3 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">Products</p>
              {results.products.map(item => (
                <button key={item.id} onClick={() => { setOpen(false); setQuery(''); }} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-[#E5E7EB]">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-sm">{item.image ? <SmartImage src={item.image} alt="" className="h-full w-full object-cover" /> : '🛍️'}</span>
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">{item.name}</span>
                  <span className="text-[10px] font-bold text-primary-700">{formatNaira(Number(item.price))}</span>
                  <Link href={`/products/${item.id}`} className="text-[10px] font-bold text-primary-700 hover:underline">Open</Link>
                </button>
              ))}
            </section>
          )}
          {results.categories.length > 0 && (
            <section className="mt-1 border-t border-slate-100 pt-1">
              <p className="px-3 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">Categories</p>
              {results.categories.map(category => (
                <Link key={category.id} title={category.name} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB]"><span>{category.icon || DEFAULT_CATEGORY_ICON}</span>{homepageCategoryLabel(category.name)}</Link>
              ))}
            </section>
          )}
          {results.stores.length > 0 && (
            <section className="mt-1 border-t border-slate-100 pt-1">
              <p className="px-3 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">Stores</p>
              {results.stores.map(name => (
                <Link key={name} href={`/search?q=${encodeURIComponent(name)}`} onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB]"><MarketplaceIcon name="shop" className="h-4 w-4 text-primary-700" />{name}</Link>
              ))}
            </section>
          )}
          {results.services.length > 0 && (
            <section className="mt-1 border-t border-slate-100 pt-1">
              <p className="px-3 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">Services</p>
              {results.services.map(name => (
                <Link key={name} href={`/search?q=${encodeURIComponent(name)}`} onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB]">🔧{name}</Link>
              ))}
            </section>
          )}
          {results.live.length > 0 && (
            <section className="mt-1 border-t border-slate-100 pt-1">
              <p className="px-3 pb-1 text-[9px] font-black uppercase tracking-widest text-rose-500">🔴 Live now</p>
              {results.live.map(stream => (
                <Link key={stream.id} href={stream.id > 0 ? `/stream/${stream.id}` : '/live'} onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB]"><span className="rounded bg-rose-600 px-1.5 py-0.5 text-[8px] font-black text-white">LIVE</span>{stream.title}</Link>
              ))}
            </section>
          )}
          <section className="mt-1 border-t border-slate-100 pt-2">
            <p className="px-3 pb-1 text-[9px] font-black uppercase tracking-widest text-slate-400">Suggestions</p>
            {suggestPrice(`${query.trim()} under ${formatPrice(500000, 'NGN')}`)}
            {suggestPrice(`highly rated ${query.trim()}`)}
          </section>
        </div>
      )}
    </div>
  );
}

export default function EnterpriseHeader({ data, onMenuOpen }: { data: { categories: HomeCategory[]; streams: HomeLiveStream[]; vendors: HomeVendor[]; services: EnterpriseService[]; walletBalance: number | null; locationLabel: string }; onMenuOpen?: () => void }) {
  const signOut = useSignOut();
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

  const accountLinks: Array<[string, string]> = [
    ['My Account', '/profile'], ['Orders', '/orders'], ['Wishlist', '/wishlist'], ['Messages', '/messages'],
    ['Notifications', '/notification-center'], ['Wallet', '/wallet'], ['Gift Cards', '/gift-cards'],
    ['Saved Addresses', '/profile'], ['Seller Center', '/vendor'], ['Creator Center', '/creator'], ['Settings', '/profile'],
  ];

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-5 xl:px-8">
        {onMenuOpen && <button onClick={onMenuOpen} aria-label="Open menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 lg:hidden"><MarketplaceIcon name="menu" className="h-5 w-5" /></button>}
        <EnterpriseBrand compact />
        <div className="order-3 flex w-full min-w-0 items-center gap-3 md:order-none md:w-auto md:flex-1">
          <GlobalSearch categories={data.categories} streams={data.streams} vendors={data.vendors} services={data.services} compact />
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
          <EnterpriseLocation />
          <Link href="/wishlist" aria-label="Wishlist" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="heart" className="h-5 w-5 text-slate-700" /></Link>
          <NotificationBell />
          <button onClick={() => dispatch(setCartOpen(true))} aria-label="Open cart" className="relative rounded-lg p-2 hover:bg-slate-100">
            <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-700 px-1 text-[9px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
          </button>
          <div className="relative" ref={accountRef}>
            <button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <SmartImage src={avatar} alt="" className="h-full w-full object-cover" /> : name[0]}</span>
              <span className="hidden text-left text-xs lg:block"><span className="block text-slate-500">Hi, {name}</span><strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong></span>
              <MarketplaceIcon name="chevronDown" className="hidden h-4 w-4 text-slate-400 lg:block" />
            </button>
            {accountOpen && (
              <div className="absolute right-0 top-full z-[85] mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl" role="menu">
                {isAuthenticated ? (
                  <>
                    {accountLinks.map(([label, href]) => <Link key={label} href={href} role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#E5E7EB] hover:text-primary-700">{label}</Link>)}
                    <button onClick={() => { void signOut(); }} className="mt-1 block w-full rounded-lg border-t border-slate-100 px-3 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50">Sign Out</button>
                  </>
                ) : (
                  <>
                    <Link href="/login" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB]">Sign in</Link>
                    <Link href="/register" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#E5E7EB]">Create account</Link>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
