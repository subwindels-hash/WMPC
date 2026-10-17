'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSignOut } from '@/hooks/useSignOut';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import api from '@/lib/api';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory, HomeLiveStream, HomeVendor } from '@/components/marketplace-home/types';
import type { EnterpriseService } from '@/components/enterprise-home/types';
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';

export function CommerceBrand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Windels Marketplace Community home">
      <span className={`flex ${compact ? 'h-9 w-11' : 'h-10 w-12'} items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 text-lg font-black text-white shadow-sm`}>
        <span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span>
      </span>
      <span className="min-w-0">
        <strong className={`block truncate font-extrabold tracking-tight text-slate-900 ${compact ? 'text-base' : 'text-lg'}`}>WINDELS<span className="text-violet-700"> MARKETPLACE</span></strong>
        <span className="block truncate text-[9px] font-medium text-slate-500">Shop Everything. Discover More. Connect With Everyone.</span>
      </span>
    </Link>
  );
}

export function CommerceLocation() {
  const stored = typeof window !== 'undefined' ? loadCustomerLocation() : null;
  const [location, setLocation] = useState(stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Abuja, Nigeria');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(location);
  function save() {
    const value = draft.trim() || 'Abuja, Nigeria';
    const [city, country = 'Nigeria'] = value.split(',').map(part => part.trim());
    saveCustomerLocation({ city, country, source: 'manual' });
    setLocation(value); setEditing(false);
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
            <input autoFocus value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => event.key === 'Enter' && save()} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500" />
          </label>
          <p className="mt-1.5 text-[10px] text-slate-400">Controls availability, delivery estimates and nearby sellers.</p>
          <button onClick={save} className="mt-2 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-bold text-white">Use location</button>
        </div>
      )}
    </div>
  );
}

/** Full-screen mobile search experience: speak / image / type / ask AI. */
export function MobileSearchOverlay({ categories, onClose }: { categories: HomeCategory[]; onClose: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onEscape);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onEscape); document.body.style.overflow = ''; };
  }, [onClose]);

  function go(params: URLSearchParams) {
    onClose();
    router.push(`/search?${params.toString()}`);
  }
  function submit() {
    if (!query.trim()) return;
    const params = new URLSearchParams();
    params.set('q', query.trim());
    const parsed = parseNaturalLanguage(query);
    if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
    if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
    go(params);
  }
  function voice() {
    const win = window as any;
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) { window.alert('Voice search is not supported in this browser.'); return; }
    const recognition = new Recognition();
    recognition.lang = 'en-NG';
    recognition.onresult = (event: any) => {
      const transcript: string = event.results[0][0].transcript;
      setListening(false);
      const params = new URLSearchParams();
      params.set('q', (parseNaturalLanguage(transcript).q ?? transcript).trim());
      const parsed = parseNaturalLanguage(transcript);
      if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
      if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
      params.set('voice', '1');
      api.post('/search/voice', { webSpeechText: transcript }).catch(() => undefined);
      go(params);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
    setListening(true);
  }
  async function image(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const form = new FormData();
      form.append('image', file);
      const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const matches = response.data?.data?.matches ?? [];
      sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
      onClose();
      router.push(matches.length ? `/search?image=1&match=${matches[0].product.id}` : '/search?image=1');
    } catch {
      window.alert('Image search failed. Please try another image.');
      event.target.value = '';
    }
  }

  return (
    <div className="fixed inset-0 z-[92] flex flex-col bg-white lg:hidden" role="dialog" aria-modal="true" aria-label="Search Windels Marketplace">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <button onClick={onClose} aria-label="Close search" className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600"><MarketplaceIcon name="chevronLeft" className="h-5 w-5" /></button>
        <form onSubmit={event => { event.preventDefault(); submit(); }} className="flex h-11 min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm focus-within:border-violet-500">
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- this field is inside a popover the user has just deliberately opened, and focusing it is the reason they opened it. Autofocus is harmful when it moves focus unrequested on page load; here it prevents an extra tab for keyboard users rather than stealing focus from them. */}
          <input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="What are you looking for?" aria-label="Search the marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none" />
          <button type="submit" aria-label="Search" className="flex w-12 items-center justify-center bg-violet-700 text-white"><MarketplaceIcon name="search" /></button>
        </form>
      </div>
      <div className="grid grid-cols-3 gap-2 p-4">
        <button onClick={voice} className={`flex flex-col items-center gap-2 rounded-2xl border border-slate-200 py-4 text-[11px] font-bold ${listening ? 'animate-pulse border-rose-300 bg-rose-50 text-rose-600' : 'text-slate-700'}`}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-50 text-violet-700"><MarketplaceIcon name="mic" className="h-5 w-5" /></span>
          {listening ? 'Listening…' : 'Speak'}
        </button>
        <button onClick={() => fileRef.current?.click()} className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 py-4 text-[11px] font-bold text-slate-700">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-50 text-violet-700"><MarketplaceIcon name="camera" className="h-5 w-5" /></span>
          Search by image
        </button>
        <button onClick={() => go(new URLSearchParams('ai=1&q=' + encodeURIComponent(query || 'what should I buy today?')))} className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 py-4 text-[11px] font-bold text-slate-700">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-50 text-violet-700">✨</span>
          Ask Windels AI
        </button>
      </div>
      <div className="px-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Popular searches</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {['phones under ₦300,000', 'office chair', 'solar inverter', 'sneakers', 'wedding photographer'].map(search => (
            <button key={search} onClick={() => { setQuery(search); }} className="rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-violet-100 hover:text-violet-800">{search}</button>
          ))}
        </div>
      </div>
      <div className="mt-4 px-4">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Browse categories</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {categories.slice(0, 9).map(category => (
            <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={onClose} className="flex items-center gap-2 rounded-xl border border-slate-100 px-3 py-2.5 text-[11px] font-semibold text-slate-700">
              <span>{category.icon || '◈'}</span><span className="truncate">{category.name}</span>
            </Link>
          ))}
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={image} className="hidden" />
    </div>
  );
}

export function CommerceSearch({ categories, compact = false }: { categories: HomeCategory[]; compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [listening, setListening] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function submit() {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('categoryId', category);
    router.push(`/search?${params.toString()}`);
  }
  function voice() {
    const win = window as any;
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) { window.alert('Voice search is not supported in this browser.'); return; }
    const recognition = new Recognition();
    recognition.lang = 'en-NG';
    recognition.onresult = (event: any) => {
      const transcript: string = event.results[0][0].transcript;
      setListening(false);
      const params = new URLSearchParams();
      params.set('q', transcript);
      const parsed = parseNaturalLanguage(transcript);
      if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
      if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
      params.set('voice', '1');
      api.post('/search/voice', { webSpeechText: transcript }).catch(() => undefined);
      router.push(`/search?${params.toString()}`);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
    setListening(true);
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
      router.push(matches.length ? `/search?image=1&match=${matches[0].product.id}` : '/search?image=1');
    } catch {
      window.alert('Image search failed. Please try another image.');
    } finally {
      setImageBusy(false);
      event.target.value = '';
    }
  }

  return (
    <div className={`${compact ? 'w-full' : 'min-w-0 flex-1'}`} role="search">
      <form onSubmit={event => { event.preventDefault(); submit(); }} className={`flex ${compact ? 'h-11' : 'h-12'} overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-100`}>
        {!compact && (
          <select aria-label="Search category" value={category} onChange={event => setCategory(event.target.value)} className="hidden w-36 shrink-0 border-r border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 outline-none md:block">
            <option value="">All Categories</option>
            {categories.slice(0, 14).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        )}
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search Windels Marketplace…" aria-label="Search the marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none" />
        {!compact && (
          <>
            <button type="button" onClick={() => fileRef.current?.click()} disabled={imageBusy} title="Search by image" aria-label="Search by image" className="flex w-11 items-center justify-center text-slate-500 transition hover:text-violet-700">{imageBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-200 border-t-violet-700" /> : <MarketplaceIcon name="camera" className="h-5 w-5" />}</button>
            <button type="button" onClick={voice} title="Search by voice" aria-label="Search by voice" className={`flex w-11 items-center justify-center transition ${listening ? 'animate-pulse text-rose-600' : 'text-slate-500 hover:text-violet-700'}`}><MarketplaceIcon name="mic" className="h-5 w-5" /></button>
          </>
        )}
        <button type="submit" aria-label="Search" className="flex w-14 items-center justify-center bg-violet-700 text-white transition hover:bg-violet-800"><MarketplaceIcon name="search" /></button>
      </form>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={image} className="hidden" />
    </div>
  );
}

export default function CommerceHeader({ data, onMenuOpen }: { data: { categories: HomeCategory[]; streams: HomeLiveStream[]; vendors: HomeVendor[]; services: EnterpriseService[]; walletBalance: number | null; locationLabel: string }; onMenuOpen?: () => void }) {
  const signOut = useSignOut();
  const dispatch = useDispatch();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const count = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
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
    ['My Account', '/profile'], ['My Orders', '/orders'], ['Wishlist', '/wishlist'], ['Saved Items', '/wishlist'],
    ['Addresses', '/profile'], ['Payment Methods', '/wallet'], ['Gift Cards', '/gift-cards'], ['Wallet', '/wallet'],
    ['Subscriptions', '/subscriptions'], ['Notifications', '/notification-center'], ['Seller Dashboard', '/vendor'],
    ['Creator Dashboard', '/creator'], ['Settings', '/profile'], ['Help & Support', '/customer-care'],
  ];

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-5 xl:px-8">
        {onMenuOpen && <button onClick={onMenuOpen} aria-label="Open menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 lg:hidden"><MarketplaceIcon name="menu" className="h-5 w-5" /></button>}
        <CommerceBrand compact />
        <div className="order-3 flex w-full min-w-0 items-center gap-3 md:order-none md:w-auto md:flex-1">
          <div className="hidden min-w-0 flex-1 md:block"><CommerceSearch categories={data.categories} /></div>
          <button onClick={() => setMobileSearchOpen(true)} aria-label="Open search" className="flex h-11 flex-1 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-400 shadow-sm md:hidden">
            <MarketplaceIcon name="search" className="h-4 w-4" />Search Windels Marketplace…
          </button>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 md:ml-0">
          <CommerceLocation />
          <div className="hidden sm:block"><NotificationBell /></div>
          <Link href="/wishlist" aria-label="Wishlist" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="heart" className="h-5 w-5 text-slate-700" /></Link>
          <button onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${count} items`} className="relative rounded-lg p-2 hover:bg-slate-100">
            <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-700 px-1 text-[9px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
          </button>
          <div className="relative" ref={accountRef}>
            <button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : name[0]}</span>
              <span className="hidden text-left text-xs lg:block">
                <span className="block text-slate-500">Hello, {isAuthenticated ? name : 'sign in'}</span>
                <strong>{isAuthenticated ? 'Account' : 'Sign In'}</strong>
              </span>
              <MarketplaceIcon name="chevronDown" className="hidden h-4 w-4 text-slate-400 lg:block" />
            </button>
            {accountOpen && (
              <div className="absolute right-0 top-full z-[85] mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl" role="menu">
                {isAuthenticated ? (
                  <>
                    {accountLinks.map(([label, href]) => <Link key={label} href={href} role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700">{label}</Link>)}
                    <button onClick={() => { void signOut(); }} className="mt-1 block w-full rounded-lg border-t border-slate-100 px-3 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50">Sign Out</button>
                  </>
                ) : (
                  <>
                    <Link href="/login" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-violet-50">Sign in</Link>
                    <Link href="/register" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-violet-50">Create account</Link>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      {mobileSearchOpen && <MobileSearchOverlay categories={data.categories} onClose={() => setMobileSearchOpen(false)} />}
    </header>
  );
}
