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
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';
import { CURRENCIES, LANGUAGES, initCurrencyRates, loadCurrency, loadLanguage, saveCurrency, saveLanguage } from '@/components/sourcing-home/preferences';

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
      <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={`Currency: ${code}`} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:text-violet-700">
        {code}<MarketplaceIcon name="chevronDown" className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[90] mt-1 max-h-64 w-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
          {CURRENCIES.map(currency => (
            <button key={currency.code} onClick={() => { saveCurrency(currency.code); setOpen(false); }} className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold ${currency.code === code ? 'bg-violet-50 text-violet-700' : 'text-slate-700 hover:bg-slate-50'}`}>
              {currency.label}<span className="text-[9px] text-slate-400">{currency.symbol}</span>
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
      <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={`Language: ${current}`} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 hover:text-violet-700">
        🌐 {current}<MarketplaceIcon name="chevronDown" className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[90] mt-1 w-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
          {LANGUAGES.map(language => (
            <button key={language.code} onClick={() => { saveLanguage(language.code); setOpen(false); }} className={`block w-full rounded-lg px-3 py-1.5 text-left text-[11px] font-semibold ${language.code === code ? 'bg-violet-50 text-violet-700' : 'text-slate-700 hover:bg-slate-50'}`}>{language.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function UtilityBar() {
  useEffect(() => { initCurrencyRates(); }, []);
  return (
    <div className="hidden border-b border-slate-100 bg-slate-50 text-[10px] font-semibold text-slate-500 lg:block">
      <div className="mx-auto flex h-8 max-w-[1600px] items-center justify-between px-5 xl:px-8">
        <div className="flex items-center gap-4">
          <span className="text-slate-400">Welcome to Windels Marketplace Community</span>
          <span className="h-3 w-px bg-slate-200" />
          {[['Sell on WMPC', '/vendor'], ['Become a Vendor', '/vendor'], ['Become a Manufacturer', '/vendor'], ['Affiliate Program', '/affiliate'], ['Business Solutions', '/b2b']].map(([label, href]) => (
            <Link key={label} href={href} className="transition hover:text-violet-700">{label}</Link>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Link href="/customer-care" className="transition hover:text-violet-700">Help Center</Link>
          <Link href="/orders" className="transition hover:text-violet-700">Track Order</Link>
          <LanguageSelector />
          <CurrencySelector />
          <Link href="/profile" className="flex items-center gap-1 transition hover:text-violet-700"><MarketplaceIcon name="pin" className="h-3.5 w-3.5" />Ship To: Nigeria</Link>
          <Link href="/app-store" className="transition hover:text-violet-700">Download App</Link>
        </div>
      </div>
    </div>
  );
}

export function B2BBrand() {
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

const SEARCH_TABS: Array<{ key: string; label: string }> = [
  { key: 'ai', label: 'AI Search' },
  { key: 'products', label: 'Products' },
  { key: 'vendors', label: 'Vendors' },
  { key: 'services', label: 'Services' },
  { key: 'livestreams', label: 'Livestreams' },
];

export function B2BSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('ai');
  const [listening, setListening] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [pastedImage, setPastedImage] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function submit() {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (mode !== 'products') params.set('type', mode);
    if (mode === 'ai') params.set('ai', '1');
    const parsed = parseNaturalLanguage(query);
    if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
    if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
    router.push(`/search?${params.toString()}`);
  }

  async function runImage(file: File, extraQuery: string) {
    setImageBusy(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const matches = response.data?.data?.matches ?? [];
      sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
      const params = new URLSearchParams();
      if (extraQuery.trim()) params.set('q', extraQuery.trim());
      if (matches.length) params.set('match', String(matches[0].product.id));
      router.push(`/search?image=1&${params.toString()}`);
    } catch {
      window.alert('Image search failed. Please try another image.');
    } finally {
      setImageBusy(false);
      if (fileRef.current) fileRef.current.value = '';
      setPastedImage(null);
    }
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

  function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) runImage(file, query);
  }

  // Paste image support (multimodal input)
  function onPaste(event: React.ClipboardEvent) {
    const item = Array.from(event.clipboardData?.items ?? []).find(clip => clip.type.startsWith('image/'));
    const file = item?.getAsFile();
    if (file) setPastedImage(file);
  }

  return (
    <div className={`${compact ? 'w-full' : 'min-w-0 flex-1'}`} role="search" onPaste={onPaste}>
      <div className="mb-1 flex gap-1 overflow-x-auto" role="tablist" aria-label="Search modes">
        {SEARCH_TABS.map(tab => (
          <button key={tab.key} role="tab" aria-selected={mode === tab.key} onClick={() => setMode(tab.key)} className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold transition ${mode === tab.key ? 'bg-violet-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-violet-100 hover:text-violet-800'}`}>
            {tab.label}
          </button>
        ))}
      </div>
      <form onSubmit={event => { event.preventDefault(); submit(); }} className={`flex ${compact ? 'h-11' : 'h-12'} overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm focus-within:border-violet-500 focus-within:ring-2 focus-within:ring-violet-100`}>
        <input value={query} onChange={event => setQuery(event.target.value)} placeholder={mode === 'ai' ? 'Ask Windels AI… e.g. "Find me 100 affordable school uniforms from Nigerian vendors"' : 'What are you looking for?'} aria-label="Search the marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={imageBusy} title="Search by image" aria-label="Search by image" className={`flex ${compact ? 'w-10' : 'w-12'} items-center justify-center text-slate-500 transition hover:text-violet-700`}>{imageBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-violet-200 border-t-violet-700" /> : <MarketplaceIcon name="camera" className="h-5 w-5" />}</button>
        <button type="button" onClick={voice} title="Search by voice" aria-label="Search by voice" className={`flex ${compact ? 'w-10' : 'w-12'} items-center justify-center transition ${listening ? 'animate-pulse text-rose-600' : 'text-slate-500 hover:text-violet-700'}`}><MarketplaceIcon name="mic" className="h-5 w-5" /></button>
        <button type="submit" aria-label="Search" className={`flex ${compact ? 'w-12' : 'w-16'} items-center justify-center bg-violet-700 text-white transition hover:bg-violet-800`}><MarketplaceIcon name="search" /></button>
      </form>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onFile} className="hidden" />
      {pastedImage && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800">
          📷 Image pasted — combine with your text and search.
          <button onClick={() => runImage(pastedImage, query)} className="ml-auto rounded-lg bg-violet-700 px-3 py-1.5 text-[10px] font-bold text-white">Search with this image</button>
          <button onClick={() => setPastedImage(null)} aria-label="Remove pasted image" className="rounded-lg px-2 py-1.5 text-[10px] font-bold text-slate-500 hover:bg-violet-100">Remove</button>
        </div>
      )}
    </div>
  );
}

export default function B2BHeader({ onMenuOpen }: { onMenuOpen?: () => void }) {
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
    ['My Account', '/profile'], ['My Orders', '/orders'], ['My Cart', '/cart'], ['Wishlist', '/wishlist'],
    ['Messages', '/messages'], ['Notifications', '/notification-center'], ['My Vendors', '/store'],
    ['Followed Stores', '/store'], ['My RFQs', '/b2b'], ['My Reviews', '/profile'],
    ['Payment Methods', '/wallet'], ['Addresses', '/profile'], ['Settings', '/profile'], ['Help Center', '/customer-care'],
  ];

  return (
    <>
      <UtilityBar />
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 sm:px-5 xl:px-8">
          {onMenuOpen && <button onClick={onMenuOpen} aria-label="Open menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 lg:hidden"><MarketplaceIcon name="menu" className="h-5 w-5" /></button>}
          <B2BBrand />
          <div className="order-3 w-full min-w-0 md:order-none md:flex-1"><B2BSearch /></div>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 md:ml-0">
            <div className="hidden sm:block"><NotificationBell /></div>
            <Link href="/orders" aria-label="Orders" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="orders" className="h-5 w-5 text-slate-700" /></Link>
            <Link href="/messages" aria-label="Messages" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="messages" className="h-5 w-5 text-slate-700" /></Link>
            <Link href="/wishlist" aria-label="Favorites" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="heart" className="h-5 w-5 text-slate-700" /></Link>
            <button onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${count} items`} className="relative rounded-lg p-2 hover:bg-slate-100">
              <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
              {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-700 px-1 text-[9px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
            </button>
            <div className="relative" ref={accountRef}>
              <button onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : name[0]}</span>
                <span className="hidden text-left text-xs 2xl:block">
                  <span className="block text-slate-500">{isAuthenticated ? `Hi, ${name}` : 'Welcome'}</span>
                  <strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong>
                </span>
                <MarketplaceIcon name="chevronDown" className="hidden h-4 w-4 text-slate-400 2xl:block" />
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-full z-[85] mt-2 max-h-96 w-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xl" role="menu">
                  {isAuthenticated ? (
                    <>
                      {accountLinks.map(([label, href]) => <Link key={label} href={href} role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-violet-50 hover:text-violet-700">{label}</Link>)}
                      <button onClick={() => { void signOut(); }} className="mt-1 block w-full rounded-lg border-t border-slate-100 px-3 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50">Sign Out</button>
                    </>
                  ) : (
                    <>
                      <Link href="/login" role="menuitem" className="block rounded-lg bg-violet-700 px-3 py-2 text-center text-xs font-extrabold text-white hover:bg-violet-800">Sign In</Link>
                      <Link href="/register" role="menuitem" className="mt-1.5 block rounded-lg border-2 border-violet-200 px-3 py-2 text-center text-xs font-extrabold text-violet-700 hover:bg-violet-50">Join Free</Link>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}
