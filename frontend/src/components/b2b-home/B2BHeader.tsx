'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useSignOut } from '@/hooks/useSignOut';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import api from '@/lib/api';
import { matchSampleFoodVendors } from '@/components/food/demoFoodVendors';
import NotificationBell from '@/components/notifications/NotificationBell';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';
import { CURRENCIES, LANGUAGES, initCurrencyRates, loadCurrency, loadLanguage, saveCurrency, saveLanguage } from '@/components/sourcing-home/preferences';
import { BrandLockup } from '@/components/brand/BrandLogo';
import SmartImage from '@/components/ui/SmartImage';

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
      <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={`Currency: ${code}`} className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#DDDDDD] hover:bg-[#37475A] hover:text-white">
        {code}<MarketplaceIcon name="chevronDown" className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[90] mt-1 max-h-64 w-36 overflow-y-auto rounded-xl border border-[#3a4553] bg-[#232F3E] p-1.5 shadow-2xl">
          {CURRENCIES.map(currency => (
            <button key={currency.code} onClick={() => { saveCurrency(currency.code); setOpen(false); }} className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold ${currency.code === code ? 'bg-[#37475A] text-white' : 'text-[#DDDDDD] hover:bg-[#37475A]/70 hover:text-white'}`}>
              <span>{currency.symbol}</span>
              <span>{currency.code}</span>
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
      <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-label={`Language: ${current}`} className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-[#DDDDDD] hover:bg-[#37475A] hover:text-white">
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" className="h-3.5 w-3.5 shrink-0 text-[#CCCCCC]"><circle cx="8" cy="8" r="6.25" /><ellipse cx="8" cy="8" rx="3" ry="6.25" /><path d="M2 6h12M2 10h12" /></svg>
        {current}<MarketplaceIcon name="chevronDown" className="h-3 w-3" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[90] mt-1 w-40 rounded-xl border border-[#3a4553] bg-[#232F3E] p-1.5 shadow-2xl">
          {LANGUAGES.map(language => (
            <button key={language.code} onClick={() => { saveLanguage(language.code); setOpen(false); }} className={`block w-full rounded-lg px-3 py-1.5 text-left text-[11px] font-semibold ${language.code === code ? 'bg-[#37475A] text-white' : 'text-[#DDDDDD] hover:bg-[#37475A]/70 hover:text-white'}`}>{language.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function UtilityBar() {
  useEffect(() => { initCurrencyRates(); }, []);
  return (
    <div className="hidden border-b border-[#3a4553] bg-[#131A22] text-[11px] font-semibold text-[#DDDDDD] lg:block">
      <div className="mx-auto flex h-8 max-w-[1360px] items-center justify-between px-5 xl:px-8">
        <div className="flex items-center gap-4">
          <span className="text-[#CCCCCC]">Source smarter. Grow together.</span>
          <span className="h-3 w-px bg-[#3a4553]" />
          {[['Sell on WMPC', '/vendor'], ['Business Solutions', '/b2b']].map(([label, href]) => (
            <Link key={label} href={href} className="transition hover:text-white hover:underline">{label}</Link>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Link href="/customer-care" className="transition hover:text-white hover:underline">Help Center</Link>
          <Link href="/orders" className="transition hover:text-white hover:underline">Track Order</Link>
          <LanguageSelector />
          <CurrencySelector />
          <Link href="/profile" className="flex items-center gap-1 transition hover:text-white hover:underline"><MarketplaceIcon name="pin" className="h-3.5 w-3.5" />Delivery preferences</Link>
          <Link href="/app-store" className="transition hover:text-white hover:underline">Download App</Link>
        </div>
      </div>
    </div>
  );
}

export function B2BBrand() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Windels Marketplace Community home">
      <div><BrandLockup className="h-7 sm:h-10" /><span className="mt-1.5 block text-[8px] font-semibold uppercase tracking-[0.12em] text-orange-700">Global B2B Marketplace</span></div>
    </Link>
  );
}

export function B2BSearch({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [pastedImage, setPastedImage] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const recentKey = `wmpc:recent-searches:${userId ?? 'guest'}`;
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [vendorSuggestions, setVendorSuggestions] = useState<Array<{ id: number; label: string; is_verified?: boolean; store_url?: string }>>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [focused, setFocused] = useState(false);
  const [selected, setSelected] = useState(-1);
  const suggestionId = useId();
  const displayed = query.trim() ? suggestions : recent;
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(recentKey) || '[]'); setRecent(Array.isArray(saved) ? saved.filter((item: unknown) => typeof item === 'string').slice(0, 6) : []); } catch { setRecent([]); }
  }, [recentKey]);
  useEffect(() => {
    let cancelled = false;
    setSelected(-1); setSuggestions([]); setVendorSuggestions([]);
    if (!query.trim()) return;
    const timer = setTimeout(() => {
      api.get('/search/autocomplete', { params: { q: query.trim() } }).then(res => {
        if (cancelled) return;
        setSuggestions([...(res.data?.data?.suggestions ?? []), ...(res.data?.data?.tags ?? [])].map((item: { label: string }) => item.label).filter(Boolean).slice(0, 8));
        const v = Array.isArray(res.data?.data?.vendors) ? res.data.data.vendors : [];
        const sampleV = matchSampleFoodVendors(query.trim());
        const seen = new Set(v.map((item: { id: number }) => item.id));
        setVendorSuggestions([...v, ...sampleV.filter((item) => !seen.has(item.id))].slice(0, 5));
      }).catch(() => undefined);
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query]);
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!searchRef.current?.contains(event.target as Node)) setFocused(false); };
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, []);


  function submit(value = query) {
    setFocused(false);
    if (value.trim()) { const next = [value.trim(), ...recent.filter(item => item !== value.trim())].slice(0, 6); setRecent(next); try { localStorage.setItem(recentKey, JSON.stringify(next)); } catch { /* storage is optional */ } }
    const params = new URLSearchParams();
    if (value.trim()) params.set('q', value.trim());
    const parsed = parseNaturalLanguage(value);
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
    <div ref={searchRef} className={`relative ${compact ? 'w-full' : 'min-w-0 flex-1'}`} role="search" onPaste={onPaste}>
      <form onSubmit={event => { event.preventDefault(); submit(); }} className={`flex ${compact ? 'h-12' : 'h-14'} overflow-hidden rounded-full border-2 border-[#ff5000] bg-white p-1 focus-within:ring-4 focus-within:ring-orange-100`}>
        <input value={query} onFocus={() => setFocused(true)} role="combobox" aria-autocomplete="list" aria-expanded={focused && displayed.length > 0} aria-controls={suggestionId} aria-activedescendant={selected >= 0 ? `${suggestionId}-${selected}` : undefined} onKeyDown={event => {
          if (event.key === 'Escape') setFocused(false);
          if (event.key === 'ArrowDown' && displayed.length) { event.preventDefault(); setFocused(true); setSelected(value => (value + 1) % displayed.length); }
          if (event.key === 'ArrowUp' && displayed.length) { event.preventDefault(); setSelected(value => (value - 1 + displayed.length) % displayed.length); }
          if (event.key === 'Enter' && focused && selected >= 0 && displayed[selected]) { event.preventDefault(); setQuery(displayed[selected]); submit(displayed[selected]); }
        }} onChange={event => { setQuery(event.target.value); setFocused(true); }} placeholder="Find products, suppliers and your next opportunity" aria-label="Search the marketplace" className="min-w-0 flex-1 px-4 text-sm outline-none" />
        <button type="button" onClick={() => fileRef.current?.click()} disabled={imageBusy} title="Search by image" aria-label="Search by image" className={`flex ${compact ? 'w-10' : 'w-12'} items-center justify-center text-slate-500 transition hover:text-primary-700`}>{imageBusy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary-200 border-t-primary-700" /> : <MarketplaceIcon name="camera" className="h-5 w-5" />}</button>
        <button type="button" onClick={voice} title="Search by voice" aria-label="Search by voice" className={`flex ${compact ? 'w-10' : 'w-12'} items-center justify-center transition ${listening ? 'animate-pulse text-rose-600' : 'text-slate-500 hover:text-primary-700'}`}><MarketplaceIcon name="mic" className="h-5 w-5" /></button>
        <button type="submit" aria-label="Search" className={`flex ${compact ? 'w-14' : 'w-24'} items-center justify-center gap-2 rounded-full bg-[#c54300] text-white transition hover:bg-[#d94300]`}><MarketplaceIcon name="search" className="h-5 w-5" /><span className="hidden text-sm font-bold sm:inline">Search</span></button>
      </form>
      {focused && (displayed.length > 0 || (query.trim() && vendorSuggestions.length > 0)) && <div className="absolute inset-x-0 top-full z-[95] mt-1 rounded-lg border border-neutral-200 bg-white p-2 shadow-lg">{query.trim() && vendorSuggestions.length > 0 && <div className="mb-1 border-b border-neutral-100 pb-1"><p className="px-3 py-1 text-[10px] font-semibold text-neutral-500">Vendor stores</p>{vendorSuggestions.map(v => <Link key={v.id} href={v.store_url || `/stores/${v.id}`} onClick={() => setFocused(false)} className="flex items-center justify-between rounded px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-[#E5E7EB]"><span>🏪 {v.label}{v.is_verified ? ' · ✓ Verified' : ''}</span><span className="text-[10px] font-bold text-[#c54300]">Visit store →</span></Link>)}</div>}{displayed.length > 0 && <><p className="px-3 py-1 text-[10px] font-semibold text-neutral-500">{query.trim() ? 'Catalog suggestions' : 'Recent searches on this device'}</p><ul role="listbox" id={suggestionId} aria-label="Search suggestions">{displayed.map((term, index) => <li key={`${term}-${index}`}><button role="option" aria-selected={selected === index} id={`${suggestionId}-${index}`} onClick={() => { setQuery(term); submit(term); }} className={`w-full rounded px-3 py-2 text-left text-xs hover:bg-[#E5E7EB] ${selected === index ? 'bg-[#E5E7EB]' : ''}`}>{term}</button></li>)}</ul></>}{!query.trim() && displayed.length > 0 && <button onClick={() => { setRecent([]); try { localStorage.removeItem(recentKey); } catch { /* optional storage */ } }} className="px-3 py-2 text-[11px] text-neutral-500 hover:underline">Clear recent searches</button>}</div>}
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={onFile} className="hidden" />
      {pastedImage && (
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-[#A8B0BA] bg-[#E5E7EB] px-3 py-2 text-xs font-semibold text-primary-800">
          📷 Image pasted — combine with your text and search.
          <button onClick={() => runImage(pastedImage, query)} className="ml-auto rounded-lg bg-[#c54300] px-3 py-1.5 text-[11px] font-bold text-white">Search with this image</button>
          <button onClick={() => setPastedImage(null)} aria-label="Remove pasted image" className="rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-500 hover:bg-[#E5E7EB]">Remove</button>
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
        <div className="mx-auto flex max-w-[1360px] flex-wrap items-center gap-x-2 gap-y-3 lg:gap-x-8 px-4 py-5 sm:px-5 xl:px-8">
          {onMenuOpen && <button onClick={onMenuOpen} aria-label="Open menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-800 hover:bg-slate-100 lg:hidden"><MarketplaceIcon name="menu" className="h-5 w-5" /></button>}
          <B2BBrand />
          <div className="order-3 w-full min-w-0 md:order-none md:flex-1"><B2BSearch /></div>
          <div className="ml-auto flex shrink-0 items-center gap-0.5 md:ml-0">
            <div className="hidden sm:block">{isAuthenticated ? <NotificationBell /> : <Link href="/login?redirect=%2Fnotification-center" aria-label="Sign in for notifications" className="block rounded-lg p-2 hover:bg-slate-100"><MarketplaceIcon name="bell" className="h-5 w-5 text-slate-700" /></Link>}</div>
            <Link href="/orders" aria-label="Orders" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="orders" className="h-5 w-5 text-slate-700" /></Link>
            <Link href="/messages" aria-label="Messages" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="messages" className="h-5 w-5 text-slate-700" /></Link>
            <Link href="/wishlist" aria-label="Favorites" className="hidden rounded-lg p-2 hover:bg-slate-100 lg:block"><MarketplaceIcon name="heart" className="h-5 w-5 text-slate-700" /></Link>
            <button onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${count} items`} className="relative rounded-lg p-2 hover:bg-slate-100">
              <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
              {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c54300] px-1 text-[9px] font-bold text-white">{count > 99 ? '99+' : count}</span>}
            </button>
            <div className="relative" ref={accountRef}>
              <button aria-label={isAuthenticated ? `Open account menu for ${name}` : 'Open sign-in menu'} onClick={() => setAccountOpen(value => !value)} aria-expanded={accountOpen} aria-haspopup="menu" className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-slate-100">
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-xs font-bold text-white">{avatar ? <SmartImage src={avatar} alt="" className="h-full w-full object-cover" /> : name[0]}</span>
                <span className="hidden text-left text-xs 2xl:block">
                  <span className="block text-slate-500">{isAuthenticated ? `Hi, ${name}` : 'Welcome'}</span>
                  <strong>{isAuthenticated ? 'My Account' : 'Sign In'}</strong>
                </span>
                <MarketplaceIcon name="chevronDown" className="hidden h-4 w-4 text-slate-600 2xl:block" />
              </button>
              {accountOpen && (
                <div className="absolute right-0 top-full z-[85] mt-2 max-h-96 w-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-2xl" role="menu">
                  {isAuthenticated ? (
                    <>
                      {accountLinks.map(([label, href]) => <Link key={label} href={href} role="menuitem" className="block rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#E5E7EB] hover:text-primary-700">{label}</Link>)}
                      <button onClick={() => { void signOut(); }} className="mt-1 block w-full rounded-lg border-t border-slate-100 px-3 py-2 text-left text-xs font-bold text-rose-600 hover:bg-rose-50">Sign Out</button>
                    </>
                  ) : (
                    <>
                      <Link href="/login" role="menuitem" className="block rounded-lg bg-[#c54300] px-3 py-2 text-center text-xs font-extrabold text-white hover:bg-[#d94300]">Sign In</Link>
                      <Link href="/register" role="menuitem" className="mt-1.5 block rounded-lg border-2 border-primary-200 px-3 py-2 text-center text-xs font-extrabold text-primary-700 hover:bg-[#E5E7EB]">Join Free</Link>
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
