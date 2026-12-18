'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import MarketplaceIcon from './MarketplaceIcon';

interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  abort(): void;
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

type ImageMatch = { product: { id: number }; similarity?: number };
function isImageMatch(value: unknown): value is ImageMatch {
  if (!value || typeof value !== 'object' || !('product' in value)) return false;
  const product = value.product;
  return Boolean(product && typeof product === 'object' && 'id' in product && typeof product.id === 'number' && Number.isInteger(product.id) && product.id > 0);
}

/**
 * Shared desktop/mobile media search: accessible errors, safe cancellation.
 *
 * `appearance="icon"` renders compact camera + microphone buttons that live
 * *inside* the search bar (used by MarketplaceSearch). The default labeled
 * appearance keeps the standalone buttons for any surface that renders them
 * outside a search field.
 */
export default function MarketplaceMediaSearch({
  inline = false,
  appearance = 'labeled',
  onTranscript,
}: {
  inline?: boolean;
  appearance?: 'labeled' | 'icon';
  onTranscript?: (text: string) => void;
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const recognition = useRef<Recognition | null>(null);
  const upload = useRef<AbortController | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      upload.current?.abort();
      const active = recognition.current;
      if (active) {
        active.onresult = active.onerror = active.onend = null;
        try { active.abort(); } catch { /* Some browsers throw after recognition has ended. */ }
        recognition.current = null;
      }
    };
  }, []);

  function voice() {
    setError('');
    if (recognition.current) {
      const active = recognition.current;
      recognition.current = null;
      active.onresult = active.onerror = active.onend = null;
      try { active.abort(); } catch { /* Already stopped. */ }
      setListening(false);
      return;
    }
    const browser = window as SpeechWindow;
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition;
    if (!Speech) {
      setError('Voice search is not supported in this browser. You can type your search instead.');
      return;
    }
    try {
      const active = new Speech();
      recognition.current = active;
      active.lang = navigator.language || 'en';
      active.interimResults = false;
      active.continuous = false;
      let accepted = false;
      const finish = () => {
        if (mounted.current && recognition.current === active) {
          recognition.current = null;
          setListening(false);
        }
      };
      active.onresult = event => {
        if (!mounted.current || recognition.current !== active || accepted) return;
        const text = event.results[0]?.[0]?.transcript?.trim();
        if (!text) {
          setError('No speech detected. Please try again or type your search.');
          return;
        }
        accepted = true;
        setListening(false);
        onTranscript?.(text);
        router.push(`/search?q=${encodeURIComponent(text)}&mode=voice&voice=1`);
      };
      active.onerror = event => {
        if (!mounted.current || recognition.current !== active) return;
        if (event.error !== 'aborted') {
          setError(event.error === 'not-allowed' || event.error === 'service-not-allowed'
            ? 'Microphone access was denied. Allow access in your browser or type your search.'
            : 'Voice search could not hear you. Please try again or type your search.');
        }
        finish();
      };
      active.onend = finish;
      setListening(true);
      active.start();
    } catch {
      recognition.current = null;
      setListening(false);
      setError('Voice search could not start. Please type your search instead.');
    }
  }

  async function image(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = ''; // Selecting the same photo again must retry.
    if (!file || upload.current) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file for visual search.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Choose an image no larger than 8 MB.');
      return;
    }
    const controller = new AbortController();
    upload.current = controller;
    setImageBusy(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const response = await api.post('/search/image', form, { headers: { 'Content-Type': 'multipart/form-data' }, signal: controller.signal });
      if (!mounted.current || controller.signal.aborted) return;
      const candidates: unknown = response.data?.data?.matches;
      const matches = Array.isArray(candidates) ? candidates.filter(isImageMatch) : [];
      try {
        sessionStorage.setItem('wmpc:imageMatches', JSON.stringify(matches));
      } catch {
        setError('Your browser could not save image results. Enable site storage or use text search.');
        return;
      }
      router.push(matches.length ? `/products?image=1&match=${matches[0].product.id}` : '/products?image=1');
    } catch {
      if (mounted.current && !controller.signal.aborted) setError('Image search failed. Please try another photo or use text search.');
    } finally {
      if (upload.current === controller) upload.current = null;
      if (mounted.current) setImageBusy(false);
    }
  }

  const buttonClass = inline
    ? 'flex items-center gap-2 px-3 py-2.5 text-xs font-semibold hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600'
    : 'flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-600';

  // Icon variant: two square controls that sit inline at the end of the
  // search field, separated from the text input by a hairline divider.
  if (appearance === 'icon') {
    const iconButton = 'flex h-full w-9 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-50 hover:text-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-700';
    return (
      <>
        <span role="group" aria-label="Image and voice search" className="flex shrink-0 items-center gap-0.5 self-stretch border-l border-slate-200 py-1 pl-1">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={imageBusy}
            aria-busy={imageBusy}
            aria-label={imageBusy ? 'Searching…' : 'Image Search'}
            title="Search by image"
            className={`${iconButton} disabled:cursor-wait disabled:opacity-60`}
          >
            {imageBusy ? (
              <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-primary-200 border-t-primary-700" />
            ) : (
              <MarketplaceIcon name="camera" className="h-5 w-5" />
            )}
          </button>
          <button
            type="button"
            onClick={voice}
            aria-label={listening ? 'Stop voice search' : 'Voice Search'}
            aria-pressed={listening}
            title="Search by voice"
            className={`${iconButton} ${listening ? 'animate-pulse text-rose-600 motion-reduce:animate-none' : ''}`}
          >
            <MarketplaceIcon name="mic" className="h-5 w-5" />
          </button>
        </span>
        <input ref={input} type="file" accept="image/*" aria-label="Upload image for visual search" onChange={image} hidden />
        {error && (
          <p
            role="alert"
            className="absolute right-0 top-full z-[70] mt-2 w-72 rounded-lg border border-rose-100 bg-rose-50 p-3 text-xs leading-5 text-rose-700 shadow-lg"
          >
            {error}
          </p>
        )}
      </>
    );
  }

  return (
    <div className={inline ? 'relative shrink-0' : 'mt-2'}>
      <div className={inline ? 'flex overflow-hidden rounded-xl border border-slate-200 bg-white' : 'flex gap-2'}>
        <button type="button" onClick={() => input.current?.click()} disabled={imageBusy} aria-busy={imageBusy} className={`${buttonClass} disabled:cursor-wait disabled:opacity-60`}>
          <MarketplaceIcon name="camera" className="h-4 w-4" />{imageBusy ? 'Searching…' : 'Image Search'}
        </button>
        <button type="button" onClick={voice} aria-label={listening ? 'Stop voice search' : 'Voice Search'} aria-pressed={listening} className={`${buttonClass} ${inline ? 'border-l border-slate-200' : ''} ${listening ? 'text-rose-600' : ''}`}>
          <MarketplaceIcon name="mic" className="h-4 w-4" />{listening ? 'Listening…' : 'Voice Search'}
        </button>
      </div>
      <input ref={input} type="file" accept="image/*" aria-label="Upload image for visual search" onChange={image} hidden />
      {error && <p role="alert" className={`${inline ? 'absolute left-0 top-full z-50 mt-2 w-72 rounded-lg border border-rose-100 bg-rose-50 p-3 shadow-lg' : 'mt-2'} text-xs leading-5 text-rose-700`}>{error}</p>}
    </div>
  );
}
