'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { getSearchCapabilities, modeCapability, type SearchCapabilities, type SearchModeId } from '@/lib/searchCapabilities';
import TextSearchMode, { rememberSearch } from '@/components/search/modes/TextSearchMode';
import VoiceSearchMode from '@/components/search/modes/VoiceSearchMode';
import ImageSearchMode from '@/components/search/modes/ImageSearchMode';
import BarcodeSearchMode from '@/components/search/modes/BarcodeSearchMode';
import PlatformAssistantPanel from '@/components/search/PlatformAssistantPanel';

/**
 * Unified search — the five-mode surface.
 *
 * One component, one API contract, five ways to ask:
 *   text · voice · image · barcode/QR · WMPC AI assistant.
 *
 * Design rules it enforces:
 *  • the mode list is a real ARIA tablist (arrow keys, Home/End, aria-selected)
 *    so keyboard and screen-reader shoppers get the same five modes;
 *  • every panel states its REAL availability from GET /search/capabilities —
 *    an unconfigured mode explains itself instead of returning fake results;
 *  • the panels are kept mounted so photos/results survive mode changes, while
 *    live camera/microphone capture is stopped as soon as its panel is left;
 *  • the selected mode lives in the URL (?mode=) so a link, a mobile deep link
 *    and a refresh all land on the same mode.
 *
 * The AI tab reuses the existing grounded PlatformAssistantPanel — the same
 * component the platform assistant uses — so answers and listings come from the
 * authoritative search/business services and never from client-side generation.
 */

const MODES: Array<{ id: SearchModeId; label: string; icon: string; hint: string }> = [
  { id: 'text', label: 'Text', icon: '🔎', hint: 'Type a product, service, course, ticket or vendor' },
  { id: 'voice', label: 'Voice', icon: '🎤', hint: 'Speak your search, then check the transcript' },
  { id: 'image', label: 'Image', icon: '📷', hint: 'Upload or photograph a product' },
  { id: 'barcode', label: 'Barcode / QR', icon: '▮▮▮', hint: 'Scan, upload or type a code' },
  { id: 'ai', label: 'WMPC AI', icon: '✨', hint: 'Ask in natural language' },
];

const MODE_IDS = MODES.map((mode) => mode.id);

function isModeId(value: string | null): value is SearchModeId {
  return Boolean(value) && (MODE_IDS as string[]).includes(String(value));
}

function voiceFiltersFromParams(params: URLSearchParams): Record<string, string | number> {
  const filters: Record<string, string | number> = {};
  const categoryId = Number(params.get('categoryId'));
  if (Number.isInteger(categoryId) && categoryId > 0) filters.categoryId = categoryId;
  for (const key of ['minPrice', 'maxPrice'] as const) {
    const raw = params.get(key);
    if (raw === null || raw.trim() === '') continue;
    const value = Number(raw);
    if (Number.isFinite(value) && value >= 0) filters[key] = value;
  }
  const limit = Number(params.get('limit'));
  if (Number.isInteger(limit) && limit >= 1 && limit <= 50) filters.limit = limit;
  const entityType = params.get('entityType');
  if (entityType && ['all', 'product', 'service', 'vendor'].includes(entityType)) filters.entityType = entityType;
  const sort = params.get('sort');
  if (sort && ['relevance', 'price_asc', 'price_desc', 'rating', 'newest'].includes(sort)) filters.sort = sort;
  for (const key of ['country', 'state', 'city'] as const) {
    const value = params.get(key)?.trim();
    if (value && value.length <= 100) filters[key] = value;
  }
  return filters;
}

export default function SearchModes({ initialQuery = '', onModeChange }: {
  initialQuery?: string;
  /** Notified whenever the shopper switches mode (used to keep the page in sync). */
  onModeChange?: (mode: SearchModeId) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const urlMode = params.get('mode');
  // `?ai=1` is the assistant entry point used by the home pages, the mobile
  // navigation and the commerce banners. It was never read here, so every one
  // of those "Ask WMPC AI" links landed on plain text search.
  const urlWantsAi = params.get('ai') === '1';
  const resolveUrlMode = (): SearchModeId =>
    (isModeId(urlMode) ? urlMode : urlWantsAi ? 'ai' : 'text');
  const [active, setActive] = useState<SearchModeId>(resolveUrlMode);
  const [capabilities, setCapabilities] = useState<SearchCapabilities | null>(null);
  // A mode's panel is mounted on first use and kept mounted afterwards so a
  // recording, photo or scan survives a tab change. Selection can also arrive
  // from the URL (deep link, the "Ask WMPC AI" button, back/forward), and that
  // path used to change `active` WITHOUT mounting the panel — the tab was
  // highlighted and the panel area rendered nothing at all.
  const [mounted, setMounted] = useState<Record<SearchModeId, boolean>>(() => ({
    text: true, voice: false, image: false, barcode: false, ai: false,
    [resolveUrlMode()]: true,
  }));
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    // Resolve every URL transition, including removing an invalid/old mode.
    // Back/forward and external navigation with no mode should return to text.
    const nextMode: SearchModeId = isModeId(urlMode) ? urlMode : urlWantsAi ? 'ai' : 'text';
    setActive(nextMode);
  }, [urlMode, urlWantsAi]);

  // Any change of the selected mode must mount its panel, whoever made the change.
  useEffect(() => {
    setMounted((previous) => (previous[active] ? previous : { ...previous, [active]: true }));
  }, [active]);

  useEffect(() => {
    let activeFetch = true;
    void getSearchCapabilities().then((data) => { if (activeFetch) setCapabilities(data); });
    return () => { activeFetch = false; };
  }, []);

  const setMode = useCallback((mode: SearchModeId, options: { push?: boolean } = {}) => {
    setActive(mode);
    setMounted((previous) => (previous[mode] ? previous : { ...previous, [mode]: true }));
    onModeChange?.(mode);
    if (options.push !== false) {
      const next = new URLSearchParams(params.toString());
      next.set('mode', mode);
      next.delete('page');
      // An explicit tab choice consumes the "ask this question now" intent, so
      // switching back to AI later opens the composer instead of silently
      // re-running an old question.
      next.delete('ask');
      next.delete('ai');
      next.delete('voice');
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
    }
  }, [onModeChange, params, pathname, router]);

  const onOpenResults = useCallback((query: string) => {
    if (query.trim()) rememberSearch(query);
    setMode('text');
    const next = new URLSearchParams(params.toString());
    next.set('mode', 'text');
    next.delete('page');
    if (query.trim()) next.set('q', query.trim());
    else next.delete('q');
    router.push(`${pathname}?${next.toString()}`);
  }, [params, pathname, router, setMode]);

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = MODES.length - 1;
    let next: number | null = null;
    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = last;
    if (next === null) return;
    event.preventDefault();
    tabRefs.current[next]?.focus();
    setMode(MODES[next].id);
  }

  const query = params.get('q') ?? initialQuery;
  const voiceFilters = voiceFiltersFromParams(new URLSearchParams(params.toString()));
  // `ask=1` (from the search page button) and `ai=1` (site-wide deep links) both
  // mean "run this question now".
  const autoRun = active === 'ai' && Boolean(query.trim()) && (params.get('ask') === '1' || urlWantsAi);
  const indexingDelaySeconds = capabilities?.index?.indexingDelaySeconds ?? 30;
  const availableCount = useMemo(
    () => (capabilities ? capabilities.modes.filter((mode) => mode.available).length : MODES.length),
    [capabilities],
  );

  return (
    <section id="search-assistant" aria-label="Search modes" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold text-slate-900">Search WMPC your way</h2>
        <p className="text-[11px] text-slate-500" role="status">
          {capabilities?.modes.length
            ? `${availableCount} of ${capabilities.modes.length} modes ready · new listings searchable within ~${indexingDelaySeconds}s`
            : capabilities
              ? 'Mode availability could not be verified. Search modes may still work; results are never invented.'
              : 'Checking which search modes are available on this device…'}
        </p>
      </div>

      <div role="tablist" aria-label="Search mode" className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {MODES.map((mode, index) => {
          const capability = modeCapability(capabilities, mode.id);
          const selected = active === mode.id;
          return (
            <button
              key={mode.id}
              ref={(element) => { tabRefs.current[index] = element; }}
              role="tab"
              id={`search-mode-tab-${mode.id}`}
              aria-selected={selected}
              aria-controls={`search-mode-panel-${mode.id}`}
              tabIndex={selected ? 0 : -1}
              type="button"
              onClick={() => setMode(mode.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              title={mode.hint}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition ${
                selected
                  ? 'border-primary-700 bg-primary-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span aria-hidden="true">{mode.icon}</span>
              {mode.label}
              {capability && !capability.available && (
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${selected ? 'bg-white/25 text-white' : 'bg-amber-100 text-amber-900'}`}>
                  limited
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-2 text-[11px] text-slate-500">{MODES.find((mode) => mode.id === active)?.hint}</p>

      <div className="mt-4">
        {MODES.map((mode) => {
          if (!mounted[mode.id]) return null;
          const selected = active === mode.id;
          return (
            <div
              key={mode.id}
              role="tabpanel"
              id={`search-mode-panel-${mode.id}`}
              aria-labelledby={`search-mode-tab-${mode.id}`}
              hidden={!selected}
              className={selected ? '' : 'hidden'}
            >
              {mode.id === 'text' && (
                <TextSearchMode
                  capability={modeCapability(capabilities, 'text')}
                  relevance={capabilities?.relevance ?? null}
                  query={query}
                  onSearch={onOpenResults}
                />
              )}
              {mode.id === 'voice' && (
                <VoiceSearchMode
                  capability={modeCapability(capabilities, 'voice')}
                  onOpenResults={onOpenResults}
                  initialQuery={query}
                  initialFilters={voiceFilters}
                  active={selected}
                  autoSearchInitial={params.get('voice') === '1'}
                />
              )}
              {mode.id === 'image' && (
                <ImageSearchMode
                  capability={modeCapability(capabilities, 'image')}
                  onOpenResults={onOpenResults}
                  active={selected}
                />
              )}
              {mode.id === 'barcode' && (
                <BarcodeSearchMode
                  capability={modeCapability(capabilities, 'barcode')}
                  indexingDelaySeconds={indexingDelaySeconds}
                  active={selected}
                />
              )}
              {mode.id === 'ai' && (
                <PlatformAssistantPanel
                  // A question that arrived from a link or from the "Ask WMPC AI"
                  // button is asked immediately; opening the tab by hand just
                  // shows the composer. The key makes a NEW question re-run.
                  key={autoRun ? `ai-${query}` : 'ai-panel'}
                  initialQuery={query}
                  autoRun={autoRun}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
