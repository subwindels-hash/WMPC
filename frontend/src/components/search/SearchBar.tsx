'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchAutocomplete } from '@/store/session3Slices';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import {
  VOICE_ERROR_MESSAGES,
  hasBrowserSpeechRecognition,
  hasMediaRecorder,
  transcribeWithBrowser,
  voiceSearchLocale,
  type VoiceErrorCode,
} from '@/lib/voiceSearch';
import { getSearchCapabilities } from '@/lib/searchCapabilities';
import { safeInternalPath, safeStorePath } from '@/lib/safeInternalPath';

/**
 * Navbar search — the compact entry point into the unified search surface.
 *
 * It is deliberately NOT a second results engine: every mode here hands the
 * query to /search, where the five-mode panel (text · voice · image · barcode ·
 * WMPC AI) renders the results. What this bar adds is speed:
 *   • autocomplete suggestions, tags and vendors while typing;
 *   • one-tap voice capture (browser Web Speech, or a recording the WMPC API
 *     transcribes when a speech provider is configured);
 *   • one-tap photo search and a direct link into barcode/QR and AI modes.
 *
 * Failures are announced in an aria-live status region with the real reason —
 * `alert()` was removed because it is inaccessible, blocks the page and could
 * not distinguish "unsupported browser" from "microphone denied".
 */

type Status = { tone: 'info' | 'error' | 'success'; message: string } | null;

export default function SearchBar() {
  const router = useRouter();
  const dispatch = useDispatch();
  const search = useSelector((state: RootState) => state.search);
  const [q, setQ] = useState('');
  const suggestionsMatchQuery = search.query === q.trim();
  const suggestions = suggestionsMatchQuery ? search.suggestions : [];
  const tags = suggestionsMatchQuery ? search.tags : [];
  const vendors = suggestionsMatchQuery ? search.vendors : [];
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const [voiceLanguage, setVoiceLanguage] = useState(() => voiceSearchLocale());
  const [serverVoiceCapability, setServerVoiceCapability] = useState<'checking' | 'available' | 'unavailable' | 'unknown'>('checking');
  const boxRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const autocompleteRequestRef = useRef<{ abort: () => void } | null>(null);

  useEffect(() => {
    const value = q.trim();
    if (value.length < 2) {
      autocompleteRequestRef.current?.abort();
      autocompleteRequestRef.current = null;
      return undefined;
    }
    const timer = setTimeout(() => {
      autocompleteRequestRef.current?.abort();
      const request = dispatch(fetchAutocomplete(value) as never) as unknown as { abort?: () => void };
      autocompleteRequestRef.current = typeof request?.abort === 'function' ? { abort: () => request.abort?.() } : null;
    }, 250);
    return () => {
      clearTimeout(timer);
      autocompleteRequestRef.current?.abort();
      autocompleteRequestRef.current = null;
    };
  }, [q, dispatch]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  // Configured voice languages come from the platform, never hardcoded guesses.
  useEffect(() => {
    let active = true;
    void getSearchCapabilities().then((capabilities) => {
      if (!active) return;
      const voice = capabilities.modes.find((mode) => mode.id === 'voice');
      setServerVoiceCapability(!voice || typeof voice.serverTranscriptionAvailable !== 'boolean'
        ? 'unknown'
        : voice.serverTranscriptionAvailable ? 'available' : 'unavailable');
      if (voice?.languages?.length) setVoiceLanguage(voiceSearchLocale(voice.languages[0]));
    });
    return () => { active = false; };
  }, []);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(q.trim())}&mode=text`);
  }

  function openMode(mode: 'voice' | 'image' | 'barcode' | 'ai', extra?: string) {
    setOpen(false);
    // The ✨ button asks WMPC AI on the shopper's behalf: carry the typed query
    // as `ask=1` so the assistant answers straight away instead of opening an
    // empty composer.
    const ask = mode === 'ai' && extra ? '&ask=1' : '';
    router.push(`/search?mode=${mode}${extra ? `&${extra}` : ''}${ask}`);
  }

  function failVoice(code: VoiceErrorCode, message?: string) {
    setListening(false);
    setStatus({ tone: 'error', message: message ?? VOICE_ERROR_MESSAGES[code] });
  }

  // ---- Mode 2 entry: voice capture -----------------------------------------
  //
  // The microphone is requested only here, on an explicit tap. This bar handles
  // the fast path (browser Web Speech transcription) and hands the recording
  // path — plus transcript editing — to the Voice tab on /search, so the same
  // capture logic is never duplicated in two places.
  async function toggleVoice() {
    setStatus(null);
    if (listening) {
      abortRef.current?.abort();
      abortRef.current = null;
      setListening(false);
      return;
    }
    if (!hasBrowserSpeechRecognition()) {
      if (serverVoiceCapability === 'checking') {
        setStatus({ tone: 'info', message: 'Checking whether WMPC can transcribe a voice recording on this device. Try again in a moment.' });
        return;
      }
      if (serverVoiceCapability === 'unknown') {
        setStatus({ tone: 'info', message: 'WMPC could not verify server voice transcription availability. Type your search or try again later.' });
        return;
      }
      if (serverVoiceCapability === 'unavailable') {
        setStatus({ tone: 'info', message: 'This browser has no on-device speech recognition and WMPC server transcription is not configured. Type your search instead.' });
        return;
      }
      if (!hasMediaRecorder()) {
        setStatus({ tone: 'info', message: 'This browser cannot record audio for WMPC transcription. Type your search instead.' });
        return;
      }
      setStatus({ tone: 'info', message: 'This browser cannot transcribe speech itself. Opening voice search — WMPC will record and transcribe there.' });
      openMode('voice');
      return;
    }

    setListening(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await transcribeWithBrowser({ language: voiceLanguage, signal: controller.signal });
      abortRef.current = null;
      setListening(false);
      const text = result.text.trim();
      if (!text) { failVoice('no-speech'); return; }
      setStatus({ tone: 'success', message: `Heard “${text}”. Opening Voice search to search this transcript automatically; you can still edit it.` });
      router.push(`/search?q=${encodeURIComponent(text)}&mode=voice&voice=1`);
    } catch (error) {
      abortRef.current = null;
      setListening(false);
      const code = ((error as { code?: VoiceErrorCode }).code ?? 'unknown') as VoiceErrorCode;
      if (code === 'aborted') return;
      failVoice(code);
    }
  }

  /**
   * Mode 3 entry: open the image-search mode, where the photo picker, preview,
   * progress, cancel and retry controls live. Doing the upload here as well
   * would POST the same photo twice and spend the shopper's upload rate limit.
   */
  function openImageSearch() {
    setStatus(null);
    setOpen(false);
    openMode('image');
  }

  return (
    <div className="relative w-full min-w-0 flex-1 max-w-xl" ref={boxRef}>
      <form
        onSubmit={submit}
        className="flex h-10 w-full min-w-0 items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-100/90 pl-3.5 pr-1.5 transition-colors focus-within:border-primary-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-primary-100"
      >
        <label className="sr-only" htmlFor="navbar-search">Search WMPC</label>
        <MarketplaceIcon name="search" className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          id="navbar-search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search products, services, providers and businesses…"
          maxLength={200}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Voice search'}
            title="Voice search"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${
              listening ? 'animate-pulse bg-rose-50 text-rose-600' : 'text-slate-500 hover:bg-slate-200/70 hover:text-slate-700'
            }`}
          >
            <MarketplaceIcon name="mic" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={openImageSearch}
            aria-label="Search by photo"
            title="Search by image"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
          >
            <MarketplaceIcon name="camera" className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openMode('barcode')}
            aria-label="Scan a barcode or QR code"
            title="Barcode / QR search"
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-700 sm:inline-flex"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="h-4 w-4"
            >
              <path d="M4 6v12M8 6v12M12 6v12M16 6v12M20 6v12" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => openMode('ai', q.trim() ? `q=${encodeURIComponent(q.trim())}` : undefined)}
            aria-label="Ask the WMPC AI assistant"
            title="Ask WMPC AI"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-primary-700"
          >
            <MarketplaceIcon name="sparkles" className="h-4 w-4" />
          </button>
        </div>
      </form>

      {status && (
        <p
          role={status.tone === 'error' ? 'alert' : 'status'}
          aria-live={status.tone === 'error' ? 'assertive' : 'polite'}
          className={`absolute left-0 right-0 top-full z-50 mt-2 rounded-lg border p-2 text-xs ${
            status.tone === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-900'
              : status.tone === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          {status.message}
        </p>
      )}

      {open && q.trim().length >= 2 && (
        <div className="absolute top-full mt-2 w-full bg-white rounded-xl border border-gray-200 shadow-xl z-50 max-h-80 overflow-y-auto">
          {suggestions.map((s) => {
            const id = typeof s.id === 'number' && Number.isSafeInteger(s.id) && s.id > 0 ? s.id : null;
            const destination = s.type === 'tag'
              ? safeInternalPath(`/search?q=${encodeURIComponent(s.label)}&mode=text`)
              : id !== null && (s.type === 'product' || s.type === 'service')
                ? safeInternalPath(s.type === 'service' ? `/services/${id}` : `/products/${id}`)
                : null;
            const content = s.type === 'product' || s.type === 'service' ? (
              <>
                <span aria-hidden="true" className="text-lg">{s.type === 'service' ? '🛠️' : '🛍️'}</span>
                <span className="text-sm">{s.label}</span>
                <span className="text-[10px] font-bold uppercase text-slate-500">{s.type === 'service' ? 'Service' : 'Product'}</span>
                {s.price && <span className="ml-auto text-xs text-gray-500">₦{Number(s.price).toLocaleString()}</span>}
              </>
            ) : (
              <>
                <span aria-hidden="true" className="text-lg">#</span>
                <span className="text-sm text-primary-700">{s.label}</span>
              </>
            );
            return destination ? (
              <Link key={`${s.type}-${s.id ?? s.label}`} href={destination} onClick={() => setOpen(false)} className="flex items-center gap-3 p-3 hover:bg-gray-50 border-b border-gray-50 last:border-0">
                {content}
              </Link>
            ) : (
              <button key={`${s.type}-${s.id ?? s.label}`} type="button" onClick={() => { setOpen(false); router.push(`/search?q=${encodeURIComponent(s.label)}&mode=text`); }} className="flex w-full items-center gap-3 p-3 text-left hover:bg-gray-50 border-b border-gray-50 last:border-0">
                {content}
              </button>
            );
          })}
          {tags.map((t) => (
            <Link key={t.label} href={`/search?q=${encodeURIComponent(t.label)}&mode=text`} onClick={() => setOpen(false)} className="flex items-center gap-3 p-3 hover:bg-gray-50 border-b border-gray-50 last:border-0">
              <span aria-hidden="true" className="text-lg">#</span>
              <span className="text-sm text-primary-700">{t.label}</span>
            </Link>
          ))}
          {vendors.map((vendor) => {
            const href = safeStorePath(vendor.store_url, vendor.id);
            const content = <><span aria-hidden="true" className="text-lg">🏪</span><span className="min-w-0 truncate text-sm">{vendor.label}</span><span className="text-[10px] font-bold uppercase text-slate-500">{vendor.vendor_type === 'SERVICE' ? 'Service provider' : 'Vendor'}{vendor.is_verified ? ' · Verified' : ''}</span></>;
            return href
              ? <Link key={`vendor-${vendor.id ?? vendor.label}`} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 border-b border-gray-50 p-3 hover:bg-gray-50 last:border-0">{content}</Link>
              : <div key={`vendor-${vendor.id ?? vendor.label}`} className="flex items-center gap-3 border-b border-gray-50 p-3 last:border-0">{content}</div>;
          })}
          <button type="button" onClick={submit} className="w-full text-left p-3 text-sm text-gray-600 hover:bg-gray-50 border-t border-gray-100">
            Search for “{q}” →
          </button>
          <div className="flex flex-wrap gap-2 border-t border-gray-100 p-3">
            <button type="button" onClick={() => openMode('voice')} className="rounded-full border border-gray-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-gray-50">🎤 Voice</button>
            <button type="button" onClick={openImageSearch} className="rounded-full border border-gray-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-gray-50">📷 Image</button>
            <button type="button" onClick={() => openMode('barcode')} className="rounded-full border border-gray-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-gray-50">▮▮▮ Barcode</button>
            <button type="button" onClick={() => openMode('ai')} className="rounded-full border border-gray-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:bg-gray-50">✨ Ask AI</button>
          </div>
        </div>
      )}
    </div>
  );
}
