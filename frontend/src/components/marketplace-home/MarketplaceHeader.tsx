'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import api from '@/lib/api';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from './MarketplaceIcon';
import type { HomeCategory } from './types';
import { formatNaira } from '@/lib/constants';

function Brand() {
  return <Link href="/" className="group flex items-center gap-2" aria-label="Windels Marketplace Community home">
    <span className="relative flex h-9 w-12 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 text-lg font-black text-white shadow-sm">
      <span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span>
    </span>
    <span className="min-w-0"><strong className="block truncate text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">Windels<span className="text-violet-700"> Marketplace</span></strong><span className="block text-[10px] font-medium tracking-wide text-slate-500">Shop. Sell. Succeed.</span></span>
  </Link>;
}

function LocationControl() {
  const stored = typeof window !== 'undefined' ? loadCustomerLocation() : null;
  const [location, setLocation] = useState(stored?.city ? `${stored.city}${stored.country ? `, ${stored.country}` : ''}` : 'Lagos, Nigeria');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(location);
  function save() {
    const value = draft.trim() || 'Lagos, Nigeria';
    const [city, country = 'Nigeria'] = value.split(',').map(part => part.trim());
    saveCustomerLocation({ city, country, source: 'manual' }); setLocation(value); setEditing(false);
  }
  return <div className="relative">
    <button onClick={() => setEditing(value => !value)} className="flex items-center gap-2 text-left" aria-expanded={editing} aria-label={`Delivery location: ${location}`}>
      <MarketplaceIcon name="pin" className="h-5 w-5 text-slate-800"/><span><span className="block text-[10px] leading-none text-slate-500">Deliver to</span><strong className="block max-w-36 truncate text-xs text-slate-900">{location}</strong></span>
    </button>
    {editing && <div className="absolute left-0 top-full z-[70] mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl"><label className="text-xs font-semibold text-slate-700">Delivery city and country<input autoFocus value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => event.key === 'Enter' && save()} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-violet-500"/></label><button onClick={save} className="mt-2 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-bold text-white">Use location</button></div>}
  </div>;
}

export function MarketplaceSearch({ categories, compact = false }: { categories: HomeCategory[]; compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [listening, setListening] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function search(event?: React.FormEvent) {
    event?.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('categoryId', category);
    router.push(`/search?${params.toString()}`);
  }
  function voice() {
    const win = window as any; const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) { window.alert('Voice search is not supported in this browser.'); return; }
    const recognition = new Recognition(); recognition.lang = 'en-NG'; recognition.interimResults = false;
    recognition.onresult = (event: any) => { const value = event.results[0][0].transcript; setQuery(value); setListening(false); router.push(`/search?q=${encodeURIComponent(value)}&voice=1`); };
    recognition.onerror = recognition.onend = () => setListening(false); recognition.start(); setListening(true);
  }
  async function image(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return; setImageBusy(true);
    try { const form = new FormData(); form.append('image', file); const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } }); const matches = response.data?.data?.matches ?? []; sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches)); router.push(matches.length ? `/search?image=1&match=${matches[0].product.id}` : '/search?image=1'); }
    catch { window.alert('Image search failed. Please try another image.'); } finally { setImageBusy(false); event.target.value = ''; }
  }

  return <div className={compact ? 'w-full' : 'min-w-0 flex-1'}>
    <form onSubmit={search} className="flex h-11 overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-100">
      {!compact && <select aria-label="Search category" value={category} onChange={event => setCategory(event.target.value)} className="hidden w-32 border-r border-slate-200 bg-white px-3 text-xs font-semibold outline-none xl:block"><option value="">All Categories</option>{categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>}
      <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search for products, brands and more..." aria-label="Search marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none"/>
      <button type="submit" aria-label="Search" className="flex w-12 items-center justify-center bg-violet-700 text-white transition hover:bg-violet-800"><MarketplaceIcon name="search"/></button>
    </form>
    <div className={`mt-2 flex gap-2 ${compact ? '' : 'xl:hidden'}`}>
      <button onClick={() => fileRef.current?.click()} disabled={imageBusy} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"><MarketplaceIcon name="camera" className="h-4 w-4"/>{imageBusy ? 'Searching…' : 'Image Search'}</button>
      <button onClick={voice} className={`flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold ${listening ? 'text-rose-600' : 'text-slate-700'}`}><MarketplaceIcon name="mic" className="h-4 w-4"/>{listening ? 'Listening…' : 'Voice Search'}</button>
    </div>
    <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={image} className="hidden"/>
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
        <div className="flex items-center justify-between py-2 xl:hidden"><LocationControl/><div className="flex items-center gap-1"><Link href="/wishlist" aria-label="Wishlist" className="relative p-2"><MarketplaceIcon name="heart"/></Link><button onClick={() => dispatch(setCartOpen(true))} aria-label="Cart" className="relative p-2"><MarketplaceIcon name="cart"/>{count > 0 && <span className="absolute right-0 top-0 rounded-full bg-violet-700 px-1 text-[9px] font-bold text-white">{count}</span>}</button>{isAuthenticated ? <NotificationBell/> : <Link href="/login" aria-label="Notifications" className="p-2"><MarketplaceIcon name="bell"/></Link>}</div></div>
        <div className="flex items-center justify-between gap-4 py-3 xl:hidden"><Brand/><Link href={isAuthenticated ? '/profile' : '/login'} className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-violet-100 text-xs font-bold text-violet-700">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover"/> : name[0]}</span><span className="text-xs"><span className="block text-slate-500">Hi, {name}</span><strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong></span></Link></div>
        <div className="pb-3 xl:hidden"><MarketplaceSearch categories={categories} compact/></div>

        <div className="hidden items-center gap-7 py-3 xl:flex">
          <div className="w-56"><LocationControl/><div className="mt-3"><Brand/></div></div>
          <div className="flex min-w-0 flex-1 items-center gap-3"><MarketplaceSearch categories={categories}/><div className="flex shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
            <label className="flex cursor-pointer items-center gap-2 px-3 py-2.5 text-xs font-semibold hover:bg-slate-50"><MarketplaceIcon name="camera" className="h-4 w-4"/>Image Search<input type="file" accept="image/*" className="hidden" onChange={async event => { const file = event.target.files?.[0]; if (!file) return; const form = new FormData(); form.append('image', file); try { const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } }); const matches = response.data?.data?.matches ?? []; sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches)); window.location.href = matches.length ? `/search?image=1&match=${matches[0].product.id}` : '/search?image=1'; } catch { window.alert('Image search failed.'); } }}/></label>
            <button onClick={() => { const win = window as any; const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition; if (!Recognition) return window.alert('Voice search is unavailable.'); const recognition = new Recognition(); recognition.lang = 'en-NG'; recognition.onresult = (event: any) => window.location.href = `/search?q=${encodeURIComponent(event.results[0][0].transcript)}&voice=1`; recognition.start(); }} className="flex items-center gap-2 border-l border-slate-200 px-3 py-2.5 text-xs font-semibold hover:bg-slate-50"><MarketplaceIcon name="mic" className="h-4 w-4"/>Voice Search</button>
          </div></div>
          <div className="flex shrink-0 items-center gap-5"><Link href="/wishlist" className="flex items-center gap-2 text-xs font-semibold"><MarketplaceIcon name="heart"/>Wishlist</Link><button onClick={() => dispatch(setCartOpen(true))} className="relative flex items-center gap-2 text-xs font-semibold"><MarketplaceIcon name="cart"/>Cart{count > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-violet-700 px-1.5 py-0.5 text-[9px] text-white">{count}</span>}</button><div className="relative" ref={accountRef}><button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2"><span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover"/> : name[0]}</span><span className="text-left text-xs"><span className="block text-slate-500">Hi, {name}</span><strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong></span><MarketplaceIcon name="chevronDown" className="h-4 w-4"/></button>{accountOpen && <div className="absolute right-0 top-full z-[70] mt-2 w-48 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">{isAuthenticated ? <><Link href="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Profile</Link><Link href="/dashboard" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Dashboard</Link><Link href="/orders" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Orders</Link></> : <><Link href="/login" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Sign in</Link><Link href="/register" className="block rounded-lg px-3 py-2 text-sm hover:bg-slate-50">Create account</Link></>}</div>}</div></div>
        </div>
      </div>
    </header>
    <MarketplaceNavigation walletBalance={walletBalance}/>
  </>;
}

export function MarketplaceNavigation({ walletBalance }: { walletBalance: number | null }) {
  const links = [['Home','/'],['Shop','/products'],['Vendors','/store'],['Deals','/products?deals=1'],['Live','/live'],['Subscriptions','/subscriptions'],['Digital Products','/products?productType=DIGITAL'],['New Arrivals','/products?sort=newest']];
  return <nav aria-label="Marketplace navigation" className="hidden border-b border-slate-200 bg-white xl:block"><div className="mx-auto flex h-12 max-w-[1540px] items-center px-5 xl:px-8"><Link href="/products" className="mr-7 flex h-9 w-48 items-center justify-between rounded-lg bg-violet-700 px-4 text-xs font-bold text-white"><span className="flex items-center gap-2"><MarketplaceIcon name="menu" className="h-4 w-4"/>All Categories</span><MarketplaceIcon name="chevronDown" className="h-4 w-4"/></Link><div className="flex h-full min-w-0 flex-1 items-center gap-7 overflow-hidden">{links.map(([label,href], index) => <Link key={label} href={href} className={`relative flex h-full shrink-0 items-center text-xs font-bold ${index === 0 ? 'text-violet-700 after:absolute after:bottom-0 after:left-0 after:h-0.5 after:w-full after:bg-violet-700' : 'text-slate-800 hover:text-violet-700'}`}>{label}{label === 'Subscriptions' && <span className="ml-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[8px] text-white">HOT</span>}</Link>)}</div><div className="ml-4 flex shrink-0 items-center gap-5 border-l border-slate-200 pl-5"><Link href="/wallet" className="flex items-center gap-2 text-xs"><MarketplaceIcon name="wallet"/><span><strong className="block">Wallet</strong><span className="text-[10px] text-slate-500">{walletBalance === null ? 'Sign in' : formatNaira(walletBalance)}</span></span></Link><Link href="/orders" className="flex items-center gap-1 text-xs font-semibold"><MarketplaceIcon name="orders"/>Orders</Link><Link href="/messages" className="flex items-center gap-1 text-xs font-semibold"><MarketplaceIcon name="messages"/>Messages</Link><div className="flex items-center gap-1"><NotificationBell/></div></div></div></nav>;
}
