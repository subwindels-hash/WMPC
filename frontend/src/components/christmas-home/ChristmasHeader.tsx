'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSignOut } from '@/hooks/useSignOut';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { selectCartCount, setCartOpen } from '@/store/cartSlice';
import { fetchNotifications, markNotificationRead } from '@/store/session3Slices';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import api from '@/lib/api';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { parseNaturalLanguage } from '@/components/enterprise-home/EnterpriseHeader';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { DEMO_NOTIFICATIONS } from './demoData';
import { BrandLockup } from '@/components/brand/BrandLogo';
import SmartImage from '@/components/ui/SmartImage';
import useDetectedCountry from '@/hooks/useDetectedCountry';
import { countryName } from '@/lib/countryDetection';
import { REGISTRATION_COUNTRIES } from '@/lib/countries';

/* ------------------------------------------------------------------ */
/* §4 — WMPC brand                                                     */
/* ------------------------------------------------------------------ */

export function ChristmasBrand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Windels Marketplace Community home">
      <BrandLockup className={compact ? 'h-8' : 'h-8 sm:h-9'} />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* §5 — Delivery location selector                                     */
/* ------------------------------------------------------------------ */

const COUNTRIES = REGISTRATION_COUNTRIES.map(country => country.name);
const STATES: Record<string, string[]> = {
  Nigeria: ['FCT Abuja', 'Lagos', 'Rivers', 'Kano', 'Oyo', 'Enugu', 'Kaduna', 'Edo', 'Delta', 'Ogun'],
  Ghana: ['Greater Accra', 'Ashanti', 'Western'],
  Kenya: ['Nairobi', 'Mombasa', 'Kisumu'],
  'South Africa': ['Gauteng', 'Western Cape', 'KwaZulu-Natal'],
  'United Kingdom': ['England', 'Scotland', 'Wales'],
  'United States': ['New York', 'California', 'Texas'],
};
const CITIES: Record<string, string[]> = {
  'FCT Abuja': ['Abuja', 'Gwarinpa', 'Wuse', 'Maitama', 'Garki', 'Kubwa'],
  Lagos: ['Ikeja', 'Lekki', 'Yaba', 'Surulere', 'Victoria Island'],
  Rivers: ['Port Harcourt', 'Bonny'],
  Kano: ['Kano', 'Wudil'],
  Oyo: ['Ibadan', 'Ogbomosho'],
};

export function ChristmasLocation({ onChange, showLabel = false }: { onChange?: (label: string) => void; showLabel?: boolean }) {
  const detectedCountry = useDetectedCountry();
  const [label, setLabel] = useState('Choose location');
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState('');
  const [state, setState] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [saved, setSaved] = useState<string[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = loadCustomerLocation();
    if (stored?.city || stored?.country) {
      const next = [stored.city, stored.country].filter(Boolean).join(', ');
      setLabel(next);
      setCity(stored.city ?? '');
      setCountry(stored.country ?? '');
      onChange?.(next);
    } else if (detectedCountry) {
      const nextCountry = countryName(detectedCountry);
      const nextState = STATES[nextCountry]?.[0] ?? '';
      setCountry(nextCountry);
      setState(nextState);
      setCity(CITIES[nextState]?.[0] ?? '');
      setLabel(nextCountry);
      onChange?.(nextCountry);
    }
    try {
      const raw = window.localStorage.getItem('wmpc:saved-addresses');
      if (raw) setSaved(JSON.parse(raw));
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detectedCountry]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, [open]);

  const apply = useCallback((nextCity: string, nextCountry: string, nextAddress?: string) => {
    if (!nextCountry.trim()) { window.alert('Choose your delivery country.'); return; }
    const next = [nextCity.trim(), nextCountry.trim()].filter(Boolean).join(', ');
    saveCustomerLocation({ city: nextCity.trim(), country: nextCountry.trim(), address: nextAddress, source: 'manual' } as never);
    setLabel(next);
    setOpen(false);
    onChange?.(next);
    // Location drives products, delivery, vendors, local deals, restaurants and services.
    window.dispatchEvent(new CustomEvent('wmpc:location-changed', { detail: { city: nextCity, country: nextCountry, address: nextAddress } }));
    if (nextAddress?.trim()) {
      const list = Array.from(new Set([`${nextAddress.trim()} — ${next}`, ...saved])).slice(0, 5);
      setSaved(list);
      try { window.localStorage.setItem('wmpc:saved-addresses', JSON.stringify(list)); } catch { /* ignore */ }
    }
  }, [onChange, saved]);

  function useCurrentLocation() {
    if (!navigator.geolocation) { window.alert('Location services are not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition(
      position => {
        api.get('/locations/reverse', { params: { lat: position.coords.latitude, lng: position.coords.longitude } })
          .then(response => {
            // GET /locations/reverse -> { matched, city: {id,name}|null, state, country: {id,name,iso2}|null }
            const place = response.data?.data;
            apply(place?.city?.name || city, place?.country?.name || country);
          })
          .catch(() => apply(city, country));
      },
      () => window.alert('We could not access your location. Please select it manually.'),
    );
  }

  const stateOptions = STATES[country] ?? [];
  const cityOptions = CITIES[state] ?? [];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Deliver to ${label}. Change delivery location`}
        className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-left transition hover:bg-red-50"
      >
        <MarketplaceIcon name="pin" className="h-5 w-5 text-[#c1121f]" />
        <span className={showLabel ? 'block' : 'hidden lg:block'}>
          <span className="block text-[10px] leading-none text-slate-500">Deliver to</span>
          <strong className="block max-w-40 truncate text-xs font-bold text-slate-900">{label}</strong>
        </span>
      </button>
      {open && (
        <div role="dialog" aria-label="Select delivery location" className="absolute left-0 top-full z-[80] mt-2 w-[19rem] rounded-2xl border border-red-100 bg-white p-3 shadow-2xl">
          <p className="text-[11px] font-black uppercase tracking-widest text-[#c1121f]">🎄 Christmas delivery location</p>
          <p className="mt-1 text-[10px] text-slate-500">Sets products, delivery estimates, vendors, local deals, restaurants and services near you.</p>
          <div className="mt-2.5 grid gap-2">
            <label className="text-[10px] font-bold text-slate-600">Country
              <select value={country} onChange={event => {
                const nextCountry = event.target.value;
                const nextState = STATES[nextCountry]?.[0] ?? '';
                setCountry(nextCountry);
                setState(nextState);
                setCity(CITIES[nextState]?.[0] ?? '');
              }} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#c1121f]">
                {!country && <option value="">Select a country</option>}
                {COUNTRIES.map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
            <label className="text-[10px] font-bold text-slate-600">State / Region
              {stateOptions.length > 0 ? (
                <select value={state} onChange={event => { setState(event.target.value); setCity(CITIES[event.target.value]?.[0] ?? ''); }} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#c1121f]">
                  {stateOptions.map(option => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input value={state} onChange={event => setState(event.target.value)} placeholder="State or region (optional)" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#c1121f]" />
              )}
            </label>
            <label className="text-[10px] font-bold text-slate-600">City
              {cityOptions.length > 0 ? (
                <select value={city} onChange={event => setCity(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#c1121f]">
                  {cityOptions.map(option => <option key={option}>{option}</option>)}
                </select>
              ) : (
                <input value={city} onChange={event => setCity(event.target.value)} placeholder="City (optional)" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#c1121f]" />
              )}
            </label>
            <label className="text-[10px] font-bold text-slate-600">Delivery address (optional)
              <input value={address} onChange={event => setAddress(event.target.value)} placeholder="Street, area and postal code" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs outline-none focus:border-[#c1121f]" />
            </label>
          </div>
          {saved.length > 0 && (
            <div className="mt-2">
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Saved addresses</p>
              <div className="mt-1 flex flex-col gap-1">
                {saved.map(entry => (
                  <button key={entry} onClick={() => { const [, place] = entry.split(' — '); const [savedCity, savedCountry] = (place ?? '').split(', '); apply(savedCity || city, savedCountry || country); }} className="truncate rounded-lg bg-slate-50 px-2 py-1.5 text-left text-[10px] font-semibold text-slate-700 hover:bg-red-50">
                    📍 {entry}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="mt-3 flex gap-2">
            <button onClick={() => apply(city, country, address)} className="flex-1 rounded-lg bg-[#c1121f] px-3 py-2 text-[11px] font-black text-white transition hover:bg-[#9b0f1c]">Use this location</button>
            <button onClick={useCurrentLocation} className="rounded-lg border border-emerald-300 px-3 py-2 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-50">Current location</button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §7 — Search with image (upload / camera / drag & drop / paste)      */
/* ------------------------------------------------------------------ */

export function ImageSearchDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    const onPaste = (event: ClipboardEvent) => {
      const item = Array.from(event.clipboardData?.items ?? []).find(clip => clip.type.startsWith('image/'));
      const file = item?.getAsFile();
      if (file) void run(file);
    };
    document.addEventListener('keydown', onEscape);
    document.addEventListener('paste', onPaste);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onEscape);
      document.removeEventListener('paste', onPaste);
      document.body.style.overflow = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose]);

  async function run(file: File) {
    setBusy(true);
    setStatus('Windels AI is analysing your image…');
    setPreview(URL.createObjectURL(file));
    try {
      const form = new FormData();
      form.append('image', file);
      const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const matches = response.data?.data?.matches ?? [];
      sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
      setStatus(matches.length ? 'We found similar Christmas decorations and products.' : 'No similar products were found. Try another photo.');
      const params = new URLSearchParams({ image: '1', season: 'christmas' });
      if (matches.length) params.set('match', String(matches[0].product.id));
      setTimeout(() => { onClose(); router.push(`/products?${params.toString()}`); }, 700);
    } catch {
      setStatus('Image search is unavailable right now. Please try another image.');
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[95] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Search with image">
      <button aria-label="Close image search" onClick={onClose} className="absolute inset-0 h-full w-full" />
      <div className="relative w-full max-w-lg rounded-t-3xl border border-red-100 bg-white p-5 shadow-2xl sm:rounded-3xl">
        <button onClick={onClose} aria-label="Close" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200">
          <MarketplaceIcon name="close" className="h-4 w-4" />
        </button>
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-[#c1121f]">🎄 WMPC Visual Search</p>
        <h2 className="mt-1 text-lg font-black text-slate-900">Search With Image</h2>
        <p className="mt-1 text-[11px] text-slate-500">Upload, snap, drag &amp; drop or paste an image. Windels AI finds matching products, similar colours and styles, vendors and prices.</p>

        <div
          onDragOver={event => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files?.[0]; if (file) void run(file); }}
          className={`mt-4 flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${dragging ? 'border-[#c1121f] bg-red-50' : 'border-slate-300 bg-slate-50'}`}
        >
          {preview ? (
            <SmartImage src={preview} alt="Selected preview" wrapperClassName="relative block h-24 w-24 overflow-hidden rounded-xl shadow" className="object-cover" />
          ) : (
            <span className="text-3xl" aria-hidden="true">📷</span>
          )}
          <p className="text-xs font-bold text-slate-700">{busy ? 'Analysing…' : 'Drag & drop an image here'}</p>
          <p className="text-[10px] text-slate-500">or paste with Ctrl/⌘ + V</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <button onClick={() => fileRef.current?.click()} disabled={busy} className="rounded-lg bg-[#c1121f] px-3.5 py-2 text-[11px] font-black text-white transition hover:bg-[#9b0f1c] disabled:opacity-60">Upload image</button>
            <button onClick={() => cameraRef.current?.click()} disabled={busy} className="rounded-lg border border-emerald-300 px-3.5 py-2 text-[11px] font-bold text-emerald-800 transition hover:bg-emerald-50 disabled:opacity-60">Take a photo</button>
          </div>
        </div>

        {status && (
          <p role="status" aria-live="polite" className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-semibold ${busy ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
            {busy ? '✨ ' : '🎁 '}{status}
          </p>
        )}
        <p className="mt-3 text-[9px] text-slate-400">
          Powered by the existing WMPC visual search API (<code>POST /search/image</code>) — matching products, similar items, colours, styles, vendors and prices.
        </p>
        <input ref={fileRef} type="file" accept="image/*" aria-label="Choose an image from your device" onChange={event => { const file = event.target.files?.[0]; if (file) void run(file); }} className="hidden" />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" aria-label="Take a photo to search" onChange={event => { const file = event.target.files?.[0]; if (file) void run(file); }} className="hidden" />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §8 — Voice search                                                    */
/* ------------------------------------------------------------------ */

export function useVoiceSearch(categoryId = '') {
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);

  useEffect(() => {
    const win = window as any;
    setSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  const start = useCallback(() => {
    const win = window as any;
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      window.alert('Voice search is not supported in this browser. Please type your search instead.');
      return;
    }
    const recognition = new Recognition();
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = false;
    recognition.onresult = (event: any) => {
      const transcript: string = event.results[0][0].transcript;
      setListening(false);
      const parsed = parseNaturalLanguage(transcript);
      const params = new URLSearchParams();
      params.set('q', (parsed.q ?? transcript).trim());
      if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
      if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
      if (categoryId) params.set('categoryId', categoryId);
      params.set('mode', 'voice');
      params.set('voice', '1');
      params.set('season', 'christmas');
      router.push(`/search?${params.toString()}`);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
    setListening(true);
  }, [categoryId, router]);

  return { listening, supported, start };
}

export function VoiceListeningOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Voice search listening">
      <div className="w-[88vw] max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
        <span className="relative mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-red-50">
          <span className="absolute h-full w-full animate-ping rounded-full bg-red-200 opacity-60 motion-reduce:animate-none" />
          <MarketplaceIcon name="mic" className="relative h-8 w-8 text-[#c1121f]" />
        </span>
        <p role="status" aria-live="assertive" className="mt-4 text-lg font-black text-slate-900">Listening…</p>
        <p className="mt-1 text-[11px] text-slate-500">Try: “Find me Christmas gifts within my budget”, “Show me Christmas decorations near me” or “Find the best Christmas deals”.</p>
        <button onClick={onClose} className="mt-5 rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Cancel</button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §6 — Christmas marketplace search bar                               */
/* ------------------------------------------------------------------ */

export function ChristmasSearch({ categories, compact = false }: { categories: HomeCategory[]; compact?: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [imageOpen, setImageOpen] = useState(false);
  const { listening, start } = useVoiceSearch(category);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (category) params.set('categoryId', category);
    const parsed = parseNaturalLanguage(query);
    if (parsed.maxPrice) params.set('maxPrice', parsed.maxPrice);
    if (parsed.minPrice) params.set('minPrice', parsed.minPrice);
    params.set('season', 'christmas');
    router.push(`/search?${params.toString()}`);
  }

  return (
    <>
      <form onSubmit={submit} role="search" aria-label="Search the Christmas marketplace" className={`flex ${compact ? 'h-11' : 'h-12'} w-full overflow-hidden rounded-full border-2 border-[#c1121f]/25 bg-white shadow-sm transition focus-within:border-[#c1121f] focus-within:ring-4 focus-within:ring-red-100`}>
        <label className="hidden shrink-0 items-center border-r border-slate-200 bg-emerald-50/60 pl-3 pr-1 md:flex">
          <span className="sr-only">Search category</span>
          <select
            value={category}
            onChange={event => setCategory(event.target.value)}
            aria-label="Search category"
            className="max-w-32 bg-transparent py-2 pr-4 text-[11px] font-bold text-emerald-900 outline-none"
          >
            <option value="">All Categories</option>
            {categories.map(item => <option key={item.id} value={item.id > 0 ? String(item.id) : ''}>{item.name}</option>)}
          </select>
        </label>
        <input
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Search for products, brands and more..."
          aria-label="Search for products, brands and more"
          className="min-w-0 flex-1 px-4 text-sm text-slate-900 outline-none placeholder:text-slate-400"
        />
        <button type="button" onClick={() => setImageOpen(true)} title="Search with image" aria-label="Search with image" className="flex w-10 shrink-0 items-center justify-center text-slate-500 transition hover:text-[#c1121f] sm:w-11">
          <MarketplaceIcon name="camera" className="h-5 w-5" />
        </button>
        <button type="button" onClick={start} title="Search by voice" aria-label="Search by voice" className={`flex w-10 shrink-0 items-center justify-center transition sm:w-11 ${listening ? 'animate-pulse text-[#c1121f] motion-reduce:animate-none' : 'text-slate-500 hover:text-[#c1121f]'}`}>
          <MarketplaceIcon name="mic" className="h-5 w-5" />
        </button>
        <button type="submit" aria-label="Search" className="flex w-12 shrink-0 items-center justify-center bg-gradient-to-br from-[#c1121f] to-[#9b0f1c] text-white transition hover:from-[#9b0f1c] hover:to-[#7f1020] sm:w-16">
          <MarketplaceIcon name="search" />
        </button>
      </form>
      {imageOpen && <ImageSearchDialog onClose={() => setImageOpen(false)} />}
      {listening && <VoiceListeningOverlay onClose={() => { /* recognition auto-stops */ }} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* §10 — Christmas notification panel                                   */
/* ------------------------------------------------------------------ */

export function ChristmasNotifications() {
  const dispatch = useDispatch();
  const { items, unread } = useSelector((state: RootState) => state.notifications);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dispatch(fetchNotifications() as never);
    const timer = setInterval(() => dispatch(fetchNotifications() as never), 30000);
    return () => clearInterval(timer);
  }, [dispatch]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, [open]);

  const festive = items.length ? items : DEMO_NOTIFICATIONS.map(item => ({ ...item, body: item.body, read_at: null } as never));
  const count = unread || (items.length ? 0 : DEMO_NOTIFICATIONS.length);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Notifications${count ? `, ${count} unread` : ''}`}
        className="relative rounded-lg p-2 transition hover:bg-red-50"
      >
        <MarketplaceIcon name="bell" className="h-5 w-5 text-slate-700" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c1121f] px-1 text-[9px] font-black text-white ring-2 ring-white">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Christmas notifications" className="absolute right-0 top-full z-[85] mt-2 max-h-[26rem] w-80 overflow-y-auto rounded-2xl border border-red-100 bg-white shadow-2xl">
          <div className="sticky top-0 flex items-center justify-between bg-gradient-to-r from-[#c1121f] to-[#9b0f1c] px-4 py-3 text-white">
            <strong className="text-xs font-black">🎄 Christmas Notifications</strong>
            {count > 0 && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[9px] font-bold">{count} unread</span>}
          </div>
          {(festive as any[]).length === 0 ? (
            <p className="px-4 py-10 text-center text-xs text-slate-500">You&apos;re all caught up. 🎁</p>
          ) : (
            (festive as any[]).slice(0, 20).map((item: any) => (
              <button
                key={item.id}
                onClick={() => { if (item.id > 0) dispatch(markNotificationRead(item.id) as never); }}
                className={`flex w-full items-start gap-2.5 border-b border-slate-50 px-4 py-3 text-left transition hover:bg-red-50/60 ${item.read_at ? 'opacity-60' : ''}`}
              >
                <span className="mt-0.5 text-base" aria-hidden="true">
                  {item.icon || (item.type === 'ORDER' ? '📦' : item.type === 'DELIVERY' ? '🚚' : item.type === 'LIVESTREAM' ? '🔴' : item.type === 'PROMOTION' ? '🎁' : '🎄')}
                </span>
                <span className="min-w-0">
                  <strong className="block truncate text-[11px] font-bold text-slate-900">{item.title}</strong>
                  {item.body && <span className="line-clamp-2 text-[10px] text-slate-600">{item.body}</span>}
                </span>
              </button>
            ))
          )}
          <Link href="/notification-center" className="block bg-emerald-50 px-4 py-2.5 text-center text-[11px] font-black text-emerald-900 hover:bg-emerald-100">
            Open Notification Centre →
          </Link>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §9 — Account menu                                                    */
/* ------------------------------------------------------------------ */

const ACCOUNT_LINKS: Array<[string, string]> = [
  ['My Account', '/profile'], ['Orders', '/orders'], ['Wishlist', '/wishlist'], ['Saved Items', '/wishlist'],
  ['Addresses', '/profile'], ['Payment Methods', '/wallet'], ['Wallet', '/wallet'], ['Gift Cards', '/gift-cards'],
  ['Seller Dashboard', '/vendor'], ['Creator Dashboard', '/creator'], ['Settings', '/profile'], ['Help', '/customer-care'],
];

export function ChristmasAccountMenu() {
  const signOut = useSignOut();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = user?.firstName || 'Guest';

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 transition hover:bg-red-50"
      >
        <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#14532d] to-[#0b3d20] text-[11px] font-black text-white sm:hidden">
          {isAuthenticated ? name[0] : '👤'}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-[10px] leading-none text-slate-500">{isAuthenticated ? `Hello, ${name}` : 'Hello, Sign in'}</span>
          <strong className="flex items-center gap-1 text-xs font-bold text-slate-900">My Account <MarketplaceIcon name="chevronDown" className="h-3 w-3 text-slate-400" /></strong>
        </span>
      </button>
      {open && (
        <div role="menu" aria-label="Account menu" className="absolute right-0 top-full z-[85] mt-2 max-h-[26rem] w-56 overflow-y-auto rounded-2xl border border-red-100 bg-white p-2 shadow-2xl">
          {!isAuthenticated && (
            <div className="mb-2 space-y-1.5 border-b border-slate-100 pb-2">
              <Link href="/login" role="menuitem" className="block rounded-xl bg-[#c1121f] px-3 py-2 text-center text-[11px] font-black text-white hover:bg-[#9b0f1c]">Sign In</Link>
              <Link href="/register" role="menuitem" className="block rounded-xl border-2 border-emerald-200 px-3 py-2 text-center text-[11px] font-black text-emerald-800 hover:bg-emerald-50">Create Account</Link>
            </div>
          )}
          {ACCOUNT_LINKS.filter(([, href]) => isAuthenticated || href !== '/wallet').map(([label, href]) => (
            <Link key={label} href={href} role="menuitem" className="block rounded-lg px-3 py-2 text-[11px] font-semibold text-slate-700 transition hover:bg-red-50 hover:text-[#c1121f]">{label}</Link>
          ))}
          {isAuthenticated && (
            <button onClick={() => { void signOut(); }} role="menuitem" className="mt-1 block w-full rounded-lg border-t border-slate-100 px-3 py-2 text-left text-[11px] font-black text-[#c1121f] hover:bg-red-50">Sign Out</button>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* §4 — Main header                                                     */
/* ------------------------------------------------------------------ */

export default function ChristmasHeader({
  categories,
  onMenuOpen,
  onSearchOpen,
}: {
  categories: HomeCategory[];
  onMenuOpen: () => void;
  onSearchOpen: () => void;
}) {
  const dispatch = useDispatch();
  const cartCount = useSelector((state: RootState) => selectCartCount(state.cart.items));
  const wishlist = useSelector((state: RootState) => state.wishlist.items);
  const wishlistCount = Array.isArray(wishlist) ? wishlist.length : 0;

  return (
    <header className="sticky top-[var(--wmpc-announcement-height)] z-[60] border-b border-red-100 bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/85" aria-label="WMPC Christmas marketplace header">
      <div className="mx-auto flex max-w-[1600px] items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-5 lg:gap-5 lg:px-8">
        <button onClick={onMenuOpen} aria-label="Open menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-800 transition hover:bg-red-50 lg:hidden">
          <MarketplaceIcon name="menu" className="h-5 w-5" />
        </button>
        <div className="min-w-0 shrink"><ChristmasBrand /></div>
        <div className="hidden lg:block"><ChristmasLocation /></div>
        <div className="hidden min-w-0 flex-1 lg:block"><ChristmasSearch categories={categories} /></div>
        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
          <ChristmasNotifications />
          <Link href="/wishlist" aria-label={`Christmas wishlist, ${wishlistCount} items`} className="relative hidden rounded-lg p-2 transition hover:bg-red-50 sm:block">
            <MarketplaceIcon name="heart" className="h-5 w-5 text-slate-700" />
            {wishlistCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#14532d] px-1 text-[9px] font-black text-white ring-2 ring-white">{wishlistCount > 99 ? '99+' : wishlistCount}</span>
            )}
          </Link>
          <button onClick={() => dispatch(setCartOpen(true))} aria-label={`Cart, ${cartCount} items`} className="relative flex items-center gap-1.5 rounded-lg p-2 transition hover:bg-red-50">
            <span className="relative">
              <MarketplaceIcon name="cart" className="h-5 w-5 text-slate-700" />
              {cartCount > 0 && (
                <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#c1121f] px-1 text-[9px] font-black text-white ring-2 ring-white">{cartCount > 99 ? '99+' : cartCount}</span>
              )}
            </span>
            <span className="hidden text-xs font-bold text-slate-900 xl:block">Cart</span>
          </button>
          <ChristmasAccountMenu />
        </div>
      </div>
      <div className="border-t border-red-50 px-3 pb-2.5 pt-0.5 sm:px-5 lg:hidden">
        <div className="mb-2 flex items-center justify-between gap-2">
          <ChristmasLocation showLabel />
          <Link href="/wishlist" className="flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-black text-[#c1121f]">
            🎁 Christmas Wishlist{wishlistCount > 0 ? ` (${wishlistCount})` : ''}
          </Link>
        </div>
        {/* §45 — tapping the mobile bar opens the full-screen Christmas search
            experience (type / voice / image / Ask Windels AI). */}
        <button
          onClick={onSearchOpen}
          aria-label="Search for products, brands and more"
          className="flex h-11 w-full items-center gap-2 rounded-full border-2 border-[#c1121f]/25 bg-white px-4 text-left shadow-sm transition active:scale-[0.99]"
        >
          <MarketplaceIcon name="search" className="h-4 w-4 shrink-0 text-slate-400" />
          <span className="min-w-0 flex-1 truncate text-sm text-slate-400">Search for products, brands and more...</span>
          <span className="flex shrink-0 items-center gap-2 text-slate-500">
            <MarketplaceIcon name="camera" className="h-4 w-4" aria-hidden="true" />
            <MarketplaceIcon name="mic" className="h-4 w-4" aria-hidden="true" />
          </span>
        </button>
      </div>
    </header>
  );
}
