'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSignOut } from '@/hooks/useSignOut';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import api from '@/lib/api';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';
import { CURRENCIES, LANGUAGES, initCurrencyRates, loadCurrency, loadLanguage, saveCurrency, saveLanguage } from './preferences';

export function SourcingBrand() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Windels Marketplace Community home">
      <span className="flex h-11 w-13 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 px-3 text-xl font-black text-white shadow-sm">
        <span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span>
      </span>
      <span className="min-w-0">
        <strong className="block truncate text-base font-extrabold leading-tight tracking-tight text-slate-900 sm:text-lg">WINDELS</strong>
        <span className="block truncate text-[9px] font-bold uppercase tracking-[0.14em] text-violet-700">Marketplace Community</span>
      </span>
    </Link>
  );
}

function CurrencySelector() {
  const [code, setCode] = useState(loadCurrency());
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(event: MouseEvent) { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); }
    function onPrefs() { setCode(loadCurrency()); }
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => { document.removeEventListener('mousedown', onOutside); window.removeEventListener('wmpc:prefs-changed', onPrefs); };
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={`Currency: ${code}`} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
        {code}<MarketplaceIcon name="chevronDown" className="h-3.5 w-3.5 text-slate-400" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[80] mt-1 max-h-72 w-52 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
          {CURRENCIES.map(currency => (
            <button key={currency.code} onClick={() => { saveCurrency(currency.code); setOpen(false); }} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold ${currency.code === code ? 'bg-violet-50 text-violet-700' : 'text-slate-700 hover:bg-slate-50'}`}>
              {currency.label}<span className="text-[10px] text-slate-400">{currency.symbol}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function LanguageSelector() {
  const [code, setCode] = useState(loadLanguage());
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(event: MouseEvent) { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); }
    function onPrefs() { setCode(loadLanguage()); }
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => { document.removeEventListener('mousedown', onOutside); window.removeEventListener('wmpc:prefs-changed', onPrefs); };
  }, []);

  const current = LANGUAGES.find(language => language.code === code)?.label ?? 'English';
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={`Language: ${current}`} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
        🌐 <span className="hidden 2xl:inline">{current}</span><MarketplaceIcon name="chevronDown" className="h-3.5 w-3.5 text-slate-400" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[80] mt-1 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
          {LANGUAGES.map(language => (
            <button key={language.code} onClick={() => { saveLanguage(language.code); setOpen(false); }} className={`block w-full rounded-lg px-3 py-2 text-left text-xs font-semibold ${language.code === code ? 'bg-violet-50 text-violet-700' : 'text-slate-700 hover:bg-slate-50'}`}>{language.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SourcingSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function submit() {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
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
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search products, brands, vendors, manufacturers, categories, services..." aria-label="Search the marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={imageBusy} title="Search by image" aria-label="Search by image" className={`flex ${compact ? 'w-10' : 'w-12'} items-center justify-center text-slate-500 transition hover:text-violet-700`}>{imageBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-200 border-t-violet-700" /> : <MarketplaceIcon name="camera" className="h-5 w-5" />}</button>
        <button type="button" onClick={voice} title="Search by voice" aria-label="Search by voice" className={`flex ${compact ? 'w-10' : 'w-12'} items-center justify-center transition ${listening ? 'animate-pulse text-rose-600' : 'text-slate-500 hover:text-violet-700'}`}><MarketplaceIcon name="mic" className="h-5 w-5" /></button>
        {!compact && (
          <button type="button" onClick={() => router.push('/search?ai=1')} title="Ask Windels AI" aria-label="Ask Windels AI" className="flex items-center gap-1.5 border-l border-slate-100 bg-violet-50/60 px-3.5 text-xs font-bold text-violet-700 transition hover:bg-violet-100"><span aria-hidden="true">✨</span><span className="hidden xl:inline">Ask Windels AI</span></button>
        )}
        <button type="submit" aria-label="Search" className={`flex ${compact ? 'w-12' : 'w-14'} items-center justify-center bg-violet-700 text-white transition hover:bg-violet-800`}><MarketplaceIcon name="search" /></button>
      </form>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={image} className="hidden" />
    </div>
  );
}

export default function SourcingHeader({ onMenuOpen }: { onMenuOpen?: () => void }) {
  const signOut = useSignOut();
  useEffect(() => { initCurrencyRates(); }, []);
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

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-5 xl:px-8">
        {onMenuOpen && <button onClick={onMenuOpen} aria-label="Open menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 lg:hidden"><MarketplaceIcon name="menu" className="h-5 w-5" /></button>}
        <SourcingBrand />
        <div className="order-3 w-full min-w-0 md:order-none md:flex-1"><SourcingSearch /></div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:ml-0">
          <span className="hidden xl:block"><LanguageSelector /></span>
          <span className="hidden xl:block"><CurrencySelector /></span>
          <Link href="/customer-care" className="hidden rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 lg:block">Help</Link>
          <Link href="/vendor" className="hidden rounded-lg px-2 py-1.5 text-xs font-bold text-violet-700 hover:bg-violet-50 lg:block">Become a Seller</Link>
          <div className="hidden sm:block"><NotificationBell /></div>
          <Link href="/messages" aria-label="Messages" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="messages" className="h-5 w-5 text-slate-700" /></Link>
          <Link href="/wishlist" aria-label="Wishlist" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="heart" className="h-5 w-5 text-slate-700" /></Link>
          <button onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${count} items`} className="relative rounded-lg p-2 hover:bg-slate-100">
            <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-700 px-1 text-[9px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
          </button>
          <div className="relative" ref={accountRef}>
            <button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
              <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : name[0]}</span>
              <span className="hidden text-left text-xs 2xl:block"><span className="block text-slate-500">Hi, {name}</span><strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong></span>
              <MarketplaceIcon name="chevronDown" className="hidden h-4 w-4 text-slate-400 2xl:block" />
            </button>
            {accountOpen && (
              <div className="absolute right-0 top-full z-[85] mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-2xl" role="menu">
                {isAuthenticated ? (
                  <>
                    {[['My Orders', '/orders'], ['Wishlist', '/wishlist'], ['Messages', '/messages'], ['Coupons', '/vendor/coupons'], ['Wallet', '/wallet'], ['Followed Sellers', '/store'], ['Recently Viewed', '/products'], ['Settings', '/profile']].map(([label, href]) => (
                      <Link key={label} href={href} role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700">{label}</Link>
                    ))}
                    <button onClick={() => { void signOut(); }} className="mt-1 block w-full rounded-lg border-t border-slate-100 px-3 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50">Sign Out</button>
                  </>
                ) : (
                  <>
                    <Link href="/login" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-violet-50">Sign In</Link>
                    <Link href="/register" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-violet-50">Create Account</Link>
                    <Link href="/vendor" role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50">Become a Seller</Link>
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
