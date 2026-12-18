'use client';

import { useEffect, useRef, useState } from 'react';
import { formatPrice } from '@/lib/constants';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { InspirationCard, RfqDraft } from './types';
import { trackGoogleAdsEvent } from '@/lib/googleAds/tag';
import { transcribeWithBrowser } from '@/lib/voiceSearch';

/* ---------------------------------- RFQ ---------------------------------- */

const RFQ_KEY = 'wmpc:rfq-drafts';

function loadDrafts(): RfqDraft[] {
  try {
    return JSON.parse(window.localStorage.getItem(RFQ_KEY) || '[]') as RfqDraft[];
  } catch {
    return [];
  }
}

export function RfqSection({ locationLabel }: { locationLabel: string }) {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [location, setLocation] = useState(locationLabel);
  const [specs, setSpecs] = useState('');
  const [deadline, setDeadline] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!productName.trim()) return;
    setBusy(true);
    setError('');
    setDone(false);
    const payload = {
      productName: productName.trim(),
      description: description.trim(),
      quantity: quantity.trim(),
      targetPrice: targetPrice.trim(),
      location: location.trim(),
      specs: specs.trim(),
      deadline,
    };
    const draft: RfqDraft = {
      id: `rfq-${Date.now()}`,
      ...payload,
      createdAt: new Date().toISOString(),
    };
    try {
      if (isAuthenticated) {
        // WMPC marketplace RFQ engine: stores the request, matches vendors
        // from the authoritative catalog and notifies them to submit quotes.
        const res = await api.post('/marketplace/rfq', payload);
        const rfqId = res.data?.data?.rfqId;
        if (!rfqId) throw new Error('RFQ endpoint returned no id');
        window.sessionStorage.setItem('wmpc:last-rfq', String(rfqId));
        // The lead exists only after the authoritative RFQ endpoint succeeds.
        // No product description, specifications or other form data are sent.
        trackGoogleAdsEvent('generate_lead', { inquiry_type: 'marketplace_rfq' });
      } else {
        // Device-only guest draft; this does not post or automatically submit after sign-in.
        const drafts = loadDrafts();
        drafts.unshift(draft);
        window.localStorage.setItem(RFQ_KEY, JSON.stringify(drafts.slice(0, 20)));
      }
      setDone(true);
      setProductName(''); setDescription(''); setQuantity(''); setTargetPrice(''); setSpecs(''); setDeadline('');
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white text-neutral-900 px-3.5 py-2.5 text-xs outline-none focus:border-primary-500 focus:ring-2 focus:ring-primary-100';
  return (
    <section aria-label="Request for quotation" className="overflow-hidden rounded-xl border border-neutral-200 bg-white p-5 text-neutral-900 sm:p-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-orange-800">RFQ · Request for Quotation</p>
          <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Need Something Custom?</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-neutral-600">Post your sourcing request — product, quantity, target price and deadline. Eligible WMPC vendors can review published requests and submit quotes.</p>
          <ul className="mt-4 space-y-1.5">
            {['Matched to eligible published suppliers', 'Request pricing, quantities and lead times', 'Compare quotes and contact suppliers in Messages', 'No obligation — request as many quotes as you like'].map(benefit => (
              <li key={benefit} className="flex items-center gap-2 text-[11px] font-semibold text-neutral-600"><span className="text-emerald-400">✓</span>{benefit}</li>
            ))}
          </ul>
          {done && <p className="mt-4 rounded-xl bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-800 ring-1 ring-emerald-400/30">{isAuthenticated ? 'Request posted. Eligible suppliers can review it and respond.' : 'Draft saved on this device only. Sign in and submit a request to contact suppliers.'}</p>}
          {error && <p className="mt-4 rounded-xl bg-rose-500/15 px-4 py-3 text-xs font-bold text-rose-800 ring-1 ring-rose-400/30">{error}</p>}
        </div>
        <form onSubmit={submit} className="rounded-2xl bg-neutral-50 p-4 ring-1 ring-white/10 backdrop-blur">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Product name *</span>
              <input required value={productName} onChange={event => setProductName(event.target.value)} placeholder="e.g. 100 school uniforms" className={`${inputClass} mt-1`} />
            </label>
            <label className="sm:col-span-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Description</span>
              <textarea value={description} onChange={event => setDescription(event.target.value)} placeholder="Describe the product, materials, sizes, colors…" rows={2} className={`${inputClass} mt-1 resize-none`} />
            </label>
            <label>
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Quantity</span>
              <input value={quantity} onChange={event => setQuantity(event.target.value)} placeholder="e.g. 100 units" className={`${inputClass} mt-1`} />
            </label>
            <label>
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Target price</span>
              <input value={targetPrice} onChange={event => setTargetPrice(event.target.value)} placeholder="e.g. 150,000 total" className={`${inputClass} mt-1`} />
            </label>
            <label>
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Delivery location</span>
              <input value={location} onChange={event => setLocation(event.target.value)} placeholder="City / State" className={`${inputClass} mt-1`} />
            </label>
            <label>
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Deadline</span>
              <input type="date" value={deadline} onChange={event => setDeadline(event.target.value)} className={`${inputClass} mt-1`} />
            </label>
            <label className="sm:col-span-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-600">Specifications</span>
              <input value={specs} onChange={event => setSpecs(event.target.value)} placeholder="Sizes, colors, certifications, packaging…" className={`${inputClass} mt-1`} />
            </label>
          </div>
          <button type="submit" disabled={busy} className="mt-4 w-full rounded-xl bg-orange-800 py-3 text-xs font-bold text-white transition hover:bg-orange-900 disabled:opacity-60">
            {busy ? 'Saving…' : isAuthenticated ? 'Post Your Request' : 'Save request draft'}
          </button>
          <p className="mt-2 text-center text-[9px] text-neutral-500">{isAuthenticated ? 'Vendors reply in Messages.' : 'Sign in to receive quote replies in your Messages.'}</p>
        </form>
      </div>
    </section>
  );
}

/* -------------------------- Shop with a photo ---------------------------- */

export function ShopWithPhoto() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  async function image(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const matches = response.data?.data?.matches ?? [];
      sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
      router.push(matches.length ? `/products?image=1&match=${matches[0].product.id}` : '/products?image=1');
    } catch {
      window.alert('Image search failed. Please try another image.');
    } finally {
      setBusy(false);
      event.target.value = '';
    }
  }
  return (
    <section aria-label="Shop with a photo" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="grid items-center gap-5 lg:grid-cols-2">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-primary-600">📷 Visual Search</p>
          <h2 className="mt-1.5 text-xl font-black tracking-tight text-slate-900">Shop With a Photo</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-slate-500">See something you like? Upload a photo and find similar products instantly — exact matches, similar styles and cheaper alternatives from local and international sellers.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => fileRef.current?.click()} disabled={busy} className="rounded-xl bg-primary-700 px-5 py-2.5 text-xs font-extrabold text-white transition hover:bg-primary-900 disabled:opacity-60">{busy ? 'Analyzing…' : 'Upload Image'}</button>
            <Link href="/search?mode=image" className="rounded-xl border-2 border-primary-200 px-5 py-2.5 text-xs font-extrabold text-primary-700 transition hover:bg-[#E5E7EB]">Try Image Search</Link>
          </div>
          <p className="mt-2.5 text-[9px] text-slate-600">Drag &amp; drop, paste, or capture with your camera — AI visual matching finds the listing.</p>
        </div>
        <div className="flex items-center justify-center gap-3">
          <span className="flex h-20 w-20 rotate-6 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F1F5F9] to-[#C0C0C0] text-4xl shadow-sm">👟</span>
          <span className="flex h-24 w-24 -rotate-3 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F1F5F9] to-[#C0C0C0] text-5xl shadow-sm">📷</span>
          <span className="flex h-20 w-20 rotate-3 items-center justify-center rounded-2xl bg-gradient-to-br from-slate-100 to-[#E5E7EB] text-4xl shadow-sm">🛍️</span>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" onChange={image} className="hidden" />
    </section>
  );
}

/* ----------------------------- Voice shopping ---------------------------- */

export function VoiceShopping() {
  const router = useRouter();
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const voiceAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => { voiceAbortRef.current?.abort(); }, []);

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
      router.push(`/search?q=${encodeURIComponent(transcript)}&mode=voice&voice=1`);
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
  return (
    <section aria-label="Just ask WMPC" className="rounded-2xl border border-[#A8B0BA] wmpc-metallic-silver p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl shadow-lg ${listening ? 'animate-pulse bg-rose-100 text-rose-600' : 'border border-white/80 wmpc-metallic-silver text-[#131A22]'}`}>🎙️</span>
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.25em] text-[#232F3E]">Voice Shopping</p>
            <h2 className="mt-1 text-xl font-black tracking-tight text-[#131A22]">Just Ask WMPC</h2>
            <p className="mt-1 text-xs text-slate-700">“Find me a black leather office chair under {formatPrice(150000, 'NGN')}.”</p>
          </div>
        </div>
        <button type="button" onClick={voice} aria-pressed={listening} aria-label={listening ? 'Stop voice search' : 'Try voice search'} className={`rounded-xl px-6 py-3 text-xs font-extrabold shadow-lg transition ${listening ? 'animate-pulse bg-rose-600 text-white' : 'border border-[#8E95A0] bg-[#232F3E] text-white hover:-translate-y-0.5 hover:bg-[#37475A]'}`}>
          {listening ? 'Stop listening' : 'Try Voice Search'}
        </button>
      </div>
      {voiceError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs leading-5 text-rose-700">{voiceError}</p>}
    </section>
  );
}

/* ------------------------- Product inspiration --------------------------- */

export function Inspiration({ items, loading }: { items: InspirationCard[]; loading: boolean }) {
  return (
    <section aria-label="Product inspiration" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Explore Product Inspiration</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Curated ideas for your home, business and next purchase.</p>
        </div>
        <Link href="/blog" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">More Inspiration</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-28 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : items.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {items.map(item => (
            <Link key={item.id} href={item.href} className={`group rounded-xl bg-gradient-to-br ${item.className} p-3.5 ring-1 ring-white/60 transition hover:-translate-y-0.5 hover:shadow-lg`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/80 text-xl shadow-sm transition group-hover:scale-110">{item.icon}</span>
              <strong className="mt-2 block text-[11px] font-extrabold">{item.title}</strong>
              <span className="mt-0.5 block text-[9px] leading-3.5 opacity-75">{item.text}</span>
              <span className="mt-2 inline-flex items-center gap-1 text-[9px] font-black underline-offset-2 group-hover:underline">Explore<MarketplaceIcon name="arrowRight" className="h-3 w-3" /></span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Inspiration collections will appear as curations are published.</div>}
    </section>
  );
}

/* ------------------------- Frequently searched --------------------------- */

export function FrequentlySearched({ searches, loading }: { searches: string[]; loading: boolean }) {
  return (
    <section aria-label="Frequently searched" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Frequently Searched</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">What buyers across the marketplace are searching right now.</p>
        </div>
        <Link href="/search" className="text-[10px] font-bold text-primary-700">Search WMPC</Link>
      </div>
      {loading ? (
        <div className="flex flex-wrap gap-2">{Array.from({ length: 10 }).map((_, index) => <div key={index} className="h-8 w-24 animate-pulse rounded-full bg-slate-100" />)}</div>
      ) : searches.length ? (
        <div className="flex flex-wrap gap-2">
          {searches.slice(0, 12).map(search => (
            <Link key={search} href={`/search?q=${encodeURIComponent(search)}`} className="rounded-full bg-slate-100 px-3.5 py-2 text-[11px] font-semibold text-slate-600 transition hover:bg-[#E5E7EB] hover:text-primary-800">{search}</Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-500">Search terms will appear as marketplace analytics collect.</div>}
    </section>
  );
}

/* ----------------------- Shop your region ------------------------------- */
/* The export name is retained for compatibility with existing homepage
 * configuration. Customer-facing regional discovery is not Nigeria-only. */

const REGIONAL_ITEMS: Array<[string, string, string]> = [
  ['🌍', 'Global Vendors', '/store'], ['🏭', 'Manufacturers & Suppliers', '/store'], ['🏗️', 'Local Manufacturers', '/store'],
  ['👗', 'Fashion & Textiles', '/search?q=fashion'], ['🌾', 'Agriculture & Livestock', '/animal-livestock'], ['🍲', 'Food & Pantry', '/search?q=food'],
  ['📱', 'Electronics & Technology', '/search?q=electronics'], ['🧱', 'Building Materials', '/search?q=building materials'], ['💈', 'Other Services', '/services'],
];

export function ShopNigeria({ locationLabel }: { locationLabel: string }) {
  return (
    <section aria-label="Shop your region" className="overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 p-5 text-white shadow-lg sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-emerald-200">Local and global marketplace</p>
          <h2 className="mt-1 text-xl font-black tracking-tight sm:text-2xl">Shop your region</h2>
          <p className="mt-1 max-w-md text-[11px] text-emerald-100">Discover vendors, products and Other Services relevant to {locationLabel || 'your market'}, with international browsing available whenever you want it.</p>
        </div>
        <Link href="/store" className="shrink-0 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-emerald-900 transition hover:bg-emerald-50">Explore the global marketplace</Link>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        {REGIONAL_ITEMS.map(([icon, label, href]) => (
          <Link key={label} href={href} className="group rounded-xl bg-white/10 px-2 py-3 text-center ring-1 ring-white/15 backdrop-blur transition hover:bg-white/20">
            <span className="text-xl">{icon}</span>
            <span className="mt-1 block w-full truncate text-[9px] font-bold text-emerald-50">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------ App promo -------------------------------- */

export function AppPromo() {
  return (
    <section aria-label="Get the WMPC app" className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white shadow-lg sm:p-8">
      <div className="relative z-10 grid items-center gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-primary-300">WMPC App</p>
          <h2 className="mt-2 text-2xl font-black tracking-tight">Take the Marketplace With You</h2>
          <p className="mt-2 max-w-md text-xs leading-5 text-slate-300">Live shopping alerts, order tracking, image &amp; voice search and secure mobile payments — all on your phone.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <span className="rounded-xl bg-white px-5 py-3 text-xs font-extrabold text-slate-900 shadow-lg transition hover:bg-[#E5E7EB]">Download for Android</span>
            <span className="rounded-xl border-2 border-white/40 px-5 py-3 text-xs font-extrabold text-white backdrop-blur transition hover:bg-white/10">Download for iOS</span>
          </div>
        </div>
        <div className="hidden items-center justify-center lg:flex">
          <div className="flex h-44 w-24 rotate-3 flex-col justify-between rounded-2xl border-4 border-white/20 bg-gradient-to-b from-primary-800 to-primary-950 p-3 shadow-2xl">
            <span className="text-center text-lg">W</span>
            <span className="space-y-1.5">{[1, 2, 3, 4, 5].map(i => <span key={i} className="block h-2.5 rounded-full bg-white/20" style={{ width: `${90 - i * 12}%` }} />)}</span>
            <span className="flex justify-center text-xl">🛒</span>
          </div>
        </div>
      </div>
      <span className="pointer-events-none absolute -bottom-14 -right-8 text-[11rem] text-white/5">W</span>
    </section>
  );
}
