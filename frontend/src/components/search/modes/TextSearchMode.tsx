'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api, { getAccessToken } from '@/lib/api';
import type { SearchModeCapability } from '@/lib/searchCapabilities';
import { ModeNotice, ModeStatusBanner, PrivacyNote, fieldClass, primaryButton, secondaryButton } from '@/components/search/SearchModeUi';
import { safeStorePath } from '@/lib/safeInternalPath';

/**
 * Mode 1 — Text search.
 *
 * This panel owns the QUERY START: autocomplete suggestions, the shopper's
 * recent searches, and what the marketplace is searching right now. Submitting
 * hands the query to the results panel below (the existing UnifiedSearchResults
 * form), so there is exactly one results list and one filter/sort surface — no
 * duplicated search UI.
 *
 * Recent searches are server-backed for signed-in shoppers (GET /search/history)
 * and kept on-device for guests, because the API stores history per user only.
 */

type Suggestion = { type: 'product' | 'service'; id: number; label: string; slug?: string; price?: string | number; image?: string | null; product_type?: string };
type TagSuggestion = { type: 'tag'; label: string };
type VendorSuggestion = { type: 'vendor'; id: number; label: string; is_verified?: boolean; vendor_type?: string; store_url?: string | null };
type Autocomplete = { suggestions: Suggestion[]; tags: TagSuggestion[]; vendors: VendorSuggestion[] };

/**
 * The autocomplete payload arrives from the network, so it is read rather than
 * cast. A response that omits `tags` or `vendors` used to throw from inside the
 * debounced fetch callback — after the render that started it — which surfaced
 * as an unhandled exception instead of an empty suggestion list. Anything that
 * is not a usable payload normalises to `null`, i.e. "no suggestions".
 */
function toAutocomplete(payload: unknown): Autocomplete | null {
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, unknown>;
  const list = <T,>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);
  const normalised: Autocomplete = {
    suggestions: list<Suggestion>(record.suggestions),
    tags: list<TagSuggestion>(record.tags),
    vendors: list<VendorSuggestion>(record.vendors),
  };
  return normalised.suggestions.length || normalised.tags.length || normalised.vendors.length
    ? normalised
    : null;
}
type Trending = Array<{ term: string; count: number }>;

const RECENT_KEY = 'wmpc:recentSearches';
const RECENT_LIMIT = 8;

export function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string').slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

export function rememberSearch(term: string): void {
  const value = term.trim().replace(/\s+/g, ' ');
  if (!value || typeof window === 'undefined') return;
  try {
    const next = [value, ...readRecentSearches().filter((item) => item.toLowerCase() !== value.toLowerCase())].slice(0, RECENT_LIMIT);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* Private mode / disabled storage — recent searches simply stay empty. */
  }
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(RECENT_KEY); } catch { /* ignore */ }
}

export default function TextSearchMode({ capability, relevance, query, onSearch }: {
  capability: SearchModeCapability | null;
  /** Relevance engine detail from GET /search/capabilities. */
  relevance?: { provider: string; ok: boolean; detail?: string } | null;
  query: string;
  onSearch: (term: string) => void;
}) {
  const [term, setTerm] = useState(query);
  const [suggestions, setSuggestions] = useState<Autocomplete | null>(null);
  const [suggestionsFor, setSuggestionsFor] = useState('');
  const [trending, setTrending] = useState<Trending>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const boxRef = useRef<HTMLFormElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => setTerm(query), [query]);

  const refreshRecent = useCallback(() => setRecent(readRecentSearches()), []);
  useEffect(() => { refreshRecent(); }, [refreshRecent]);

  useEffect(() => {
    let active = true;
    void api.get('/search/trending')
      .then((response) => { if (active && Array.isArray(response.data?.data)) setTrending(response.data.data as Trending); })
      .catch(() => { if (active) setTrending([]); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!getAccessToken()) { setHistory([]); return; }
    let active = true;
    void api.get('/search/history')
      .then((response) => {
        if (!active) return;
        const rows = (response.data?.data ?? []) as Array<{ query?: string }>;
        setHistory(rows.map((row) => String(row.query ?? '')).filter(Boolean).slice(0, RECENT_LIMIT));
      })
      .catch(() => { if (active) setHistory([]); });
    return () => { active = false; };
  }, [query]);

  useEffect(() => {
    let active = true;
    const value = term.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (value.length < 2) { setSuggestions(null); setSuggestionsFor(''); setSuggesting(false); return () => { active = false; }; }
    // Never keep a previous query's links visible while this term is pending.
    setSuggestions(null);
    setSuggesting(true);
    debounceRef.current = setTimeout(() => {
      void api.get('/search/autocomplete', { params: { q: value } })
        .then((response) => { if (active) { setSuggestions(toAutocomplete(response.data?.data)); setSuggestionsFor(value); } })
        .catch(() => { if (active) { setSuggestions(null); setSuggestionsFor(value); } })
        .finally(() => { if (active) setSuggesting(false); });
    }, 220);
    return () => {
      active = false;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [term]);

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const value = term.trim();
    if (!value) return;
    setOpen(false);
    rememberSearch(value);
    refreshRecent();
    onSearch(value);
  }

  function choose(value: string) {
    setTerm(value);
    setOpen(false);
    rememberSearch(value);
    refreshRecent();
    onSearch(value);
  }

  const currentSuggestions = suggestionsFor === term.trim() ? suggestions : null;
  const hasSuggestions = Boolean(currentSuggestions && (currentSuggestions.suggestions.length || currentSuggestions.tags.length || currentSuggestions.vendors.length));

  return (
    <div className="space-y-4">
      <ModeStatusBanner capability={capability} />

      <form onSubmit={submit} role="search" className="relative" ref={boxRef}>
        <label className="sr-only" htmlFor="text-search-query">Search the WMPC marketplace</label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="text-search-query"
            value={term}
            onChange={(event) => { setTerm(event.target.value); setNotice(null); }}
            onFocus={() => setOpen(true)}
            placeholder="Products, professional services, courses, tickets, subscriptions, bookings, bundles, memberships, vendors…"
            maxLength={200}
            autoComplete="off"
            aria-describedby="text-search-hint"
            className={fieldClass + ' flex-1'}
          />
          <button type="submit" disabled={!term.trim()} className={primaryButton}>Search</button>
        </div>
        <p id="text-search-hint" className="mt-1 text-[11px] text-slate-500">
          {suggesting ? 'Fetching suggestions…' : 'Partial matches, typos and natural-language phrases all work — results come from published listings only.'}
        </p>

        {open && hasSuggestions && currentSuggestions && (
          <div className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            {currentSuggestions.suggestions.map((item) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onClick={() => choose(item.label)}
                className="flex w-full items-center gap-3 border-b border-slate-50 p-3 text-left hover:bg-slate-50"
              >
                {item.image
                  ? <img src={item.image} alt="" className="h-9 w-9 rounded object-cover" />
                  : <span aria-hidden="true" className="text-lg">{item.type === 'service' ? '🛠️' : '🛍️'}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-900">{item.label}</span>
                  <span className="block text-[10px] font-bold uppercase text-slate-500">{item.type === 'service' ? 'Professional service' : 'Product'}</span>
                </span>
                {item.price != null && <span className="shrink-0 text-xs text-slate-600">₦{Number(item.price).toLocaleString()}</span>}
              </button>
            ))}
            {currentSuggestions.vendors.map((vendor) => {
              const href = safeStorePath(vendor.store_url, vendor.id);
              const content = (
                <>
                  <span aria-hidden="true" className="text-lg">🏪</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-900">{vendor.label}</span>
                  <span className="shrink-0 text-[10px] font-bold uppercase text-slate-500">
                    {vendor.vendor_type === 'SERVICE' ? 'Service provider' : 'Vendor'}{vendor.is_verified ? ' · Verified' : ''}
                  </span>
                </>
              );
              return href
                ? <Link key={`vendor-${vendor.id}`} href={href} onClick={() => setOpen(false)} className="flex items-center gap-3 border-b border-slate-50 p-3 hover:bg-slate-50">{content}</Link>
                : <button key={`vendor-${vendor.id}`} type="button" onClick={() => choose(vendor.label)} className="flex w-full items-center gap-3 border-b border-slate-50 p-3 text-left hover:bg-slate-50">{content}</button>;
            })}
            {currentSuggestions.tags.map((tag) => (
              <button key={`tag-${tag.label}`} type="button" onClick={() => choose(tag.label)} className="flex w-full items-center gap-3 border-b border-slate-50 p-3 text-left hover:bg-slate-50">
                <span aria-hidden="true" className="text-lg">#</span>
                <span className="text-sm text-primary-700">{tag.label}</span>
              </button>
            ))}
          </div>
        )}
      </form>

      {notice && <ModeNotice message={notice} />}

      {(recent.length > 0 || history.length > 0) && (
        <section aria-label="Your recent searches" className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">Recent searches</h3>
            <button type="button" onClick={() => { clearRecentSearches(); refreshRecent(); setNotice('Recent searches on this device were cleared.'); }} className="text-[11px] font-semibold text-slate-500 underline">
              Clear on this device
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {[...new Set([...history, ...recent])].slice(0, RECENT_LIMIT).map((item) => (
              <button key={item} type="button" onClick={() => choose(item)} className={secondaryButton + ' !min-h-9 !px-3 !text-xs'}>{item}</button>
            ))}
          </div>
          {!getAccessToken() && <p className="text-[11px] text-slate-500">Stored on this device only. Sign in to keep recent searches across your devices.</p>}
        </section>
      )}

      {trending.length > 0 && (
        <section aria-label="Trending on WMPC" className="space-y-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-600">Trending on WMPC</h3>
          <div className="flex flex-wrap gap-2">
            {trending.map((item) => (
              <button key={item.term} type="button" onClick={() => choose(item.term)} className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-primary-400">
                {item.term} <span className="text-slate-400">· {item.count}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">Aggregated from search analytics. No personal data is stored in these counts.</p>
        </section>
      )}

      <PrivacyNote text={capability?.privacy} />
      <p className="text-[11px] text-slate-500">
        Relevance: {relevance?.provider ?? 'catalogue'} — {relevance?.detail ?? 'title, tags, description, category and vendor matches with typo tolerance'}
        {relevance && !relevance.ok ? ' (degraded right now)' : ''}.
      </p>
    </div>
  );
}
