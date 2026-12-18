'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AssistantComparisonCards from '@/components/aiAgent/AssistantComparisonCards';
import AssistantSearchControls, { assistantHistoryText, type SearchControl } from '@/components/aiAgent/AssistantSearchControls';
import api, { getAccessToken } from '@/lib/api';
import { safeInternalPath } from '@/lib/safeInternalPath';
import AssistantModalityControls, { type ModalityResult } from './AssistantModalityControls';

/**
 * Platform assistant panel — the single AI surface on the search page.
 *
 * It talks to POST /api/v1/ai/assistant/turn (authenticated, context-aware) or
 * /ai/assistant/public/turn (anonymous read-only). Answers, prices, ratings,
 * availability and credentials are rendered ONLY from the response, which the
 * backend builds from the same authoritative search/business services the
 * normal search bar uses. Nothing is generated client-side.
 *
 * Consequential actions are never auto-executed: the panel shows the prepared
 * action and requires an explicit Confirm click, which calls the confirmation
 * endpoint. Blocked requests (wallet top-ups, role grants, refunds) are shown as
 * escalations, not performed.
 */

type Permission = 'READ' | 'RECOMMEND' | 'PREPARE' | 'EXECUTE' | 'ESCALATE';

interface AssistantAction {
  type: string;
  label: string;
  permission: Permission;
  requiresConfirmation: boolean;
  url: string | null;
}

interface AssistantItem {
  sourceKey?: string;
  stock?: number;
  image?: string | null;
  vendor?: string | null;
  provider?: string | null;
  id?: number;
  title?: string;
  subtitle?: string | null;
  price?: number | null;
  currency?: string | null;
  priceUnit?: string | null;
  url?: string | null;
  rating?: number;
  verified?: boolean;
  providerKind?: string | null;
  location?: { city?: string | null; state?: string | null } | null;
}

interface AssistantContentCard {
  title: string;
  contentType: string;
  description: string;
  url: string;
  publishedAt?: string | null;
  category?: string | null;
  navigationPath?: string | null;
  author?: string | null;
  requiresAuth?: boolean;
}

interface AssistantResponse {
  sessionId: number | null;
  messageId: number | null;
  answer: string;
  intent: string;
  permission: Permission;
  contentResults?: AssistantContentCard[];
  searchControls?: SearchControl[];
  groups: {
    products: AssistantItem[];
    services: AssistantItem[];
    providers: AssistantItem[];
    bookings: AssistantItem[];
    content?: AssistantContentCard[];
    comparison?: Array<Record<string, unknown>>;
  };
  actions: AssistantAction[];
  requiresConfirmation: boolean;
  pendingApproval: boolean;
  fallbackSearch: { query: string; url: string };
  grounding: { source: string; counts: Record<string, number>; toolCalls: string[] };
  runtime: { available: boolean; provider: string; model: string; error?: string };
  blocked?: { reason: string; escalated: boolean };
  /** Set when a modality could not run (e.g. STT not configured). */
  unavailable?: { code: string; detail?: string };
  /** Safety caveat for scans/matches — rendered, never swallowed. */
  safetyNote?: string;
  /** What speech recognition heard, so the user can check it. */
  transcript?: string;
}

const PERMISSION_STYLES: Record<Permission, string> = {
  READ: 'bg-slate-100 text-slate-700',
  RECOMMEND: 'bg-sky-100 text-sky-800',
  PREPARE: 'bg-amber-100 text-amber-900',
  EXECUTE: 'bg-emerald-100 text-emerald-800',
  ESCALATE: 'bg-rose-100 text-rose-800',
};

function money(item: AssistantItem) {
  if (item.price == null) return 'Price on request';
  const currency = item.currency || 'NGN';
  return `${currency === 'NGN' ? '₦' : `${currency} `}${Number(item.price).toLocaleString()}${item.priceUnit ? ` / ${item.priceUnit.toLowerCase()}` : ''}`;
}

function ItemRow({ item, label }: { item: AssistantItem; label: string }) {
  const id = Number(item.id);
  const fallbackHref = Number.isSafeInteger(id) && id > 0
    ? label === 'product' ? `/products/${id}` : label === 'service' ? `/services/${id}` : label === 'provider' ? `/stores/${id}` : null
    : null;
  const href = safeInternalPath(item.url) ?? fallbackHref;
  const cardClassName = 'flex items-start justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5 text-xs transition hover:border-primary-300 hover:bg-white';
  const content = (
    <>
      {item.image && <img src={item.image} alt="" className="h-14 w-14 rounded object-cover" />}
      <span className="min-w-0">
        <span className="block truncate font-bold text-slate-900">{item.title || `#${item.id}`}</span>
        {(item.vendor || item.provider) && <span className="block text-neutral-600">{item.vendor || item.provider}</span>}
        {item.subtitle && <span className="mt-0.5 block line-clamp-2 text-[11px] text-neutral-600">{item.subtitle}</span>}
        <span className="mt-0.5 block text-[11px] text-neutral-600">
          {money(item)}
          {item.location?.city ? ` · ${item.location.city}` : ''}
          {item.rating ? ` · ★ ${Number(item.rating).toFixed(1)}` : ''}
          {item.stock != null ? ` · ${item.stock > 0 ? 'In stock' : 'Out of stock'}` : ''}
        </span>
      </span>
      {item.verified && <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">✓ Verified</span>}
    </>
  );
  return <li>{href ? <Link href={href} className={cardClassName}>{content}</Link> : <div className={cardClassName}>{content}</div>}</li>;
}

/**
 * Merge a photo/barcode/voice result into the current answer view.
 *
 * The `sessionId`/`messageId` of the previous text turn are deliberately
 * dropped. Keeping them would leave an id pair that can be POSTed to the
 * confirm endpoint for an action the user can no longer see, so both the ids
 * and the approval flags are reset together. Exported so the invariant is
 * tested directly rather than inferred from whether a button rendered.
 */
export function mergeModalityResult(previous: AssistantResponse | null, payload: ModalityResult): AssistantResponse {
  const shaped = payload as unknown as AssistantResponse;
  return {
    ...(previous ?? emptyResponse()),
    sessionId: null,
    messageId: null,
    answer: payload.answer ?? 'That input did not return an answer.',
    intent: 'multimodal',
    searchControls: undefined,
    permission: 'READ',
    groups: shaped?.groups ?? { products: [], services: [], providers: [], bookings: [] },
    actions: shaped?.actions ?? [],
    requiresConfirmation: false,
    pendingApproval: false,
    blocked: undefined,
    fallbackSearch: previous?.fallbackSearch ?? { query: '', url: '/search' },
    grounding: shaped?.grounding ?? { source: 'multimodal', counts: {}, toolCalls: [] },
    runtime: { available: false, provider: 'NONE', model: 'deterministic' },
    ...(payload.unavailable ? { unavailable: payload.unavailable } : {}),
    ...(payload.safetyNote ? { safetyNote: payload.safetyNote } : {}),
    ...(payload.transcript ? { transcript: payload.transcript } : {}),
  };
}

function emptyResponse(): AssistantResponse {
  return {
    sessionId: null, messageId: null, answer: '', intent: 'multimodal', permission: 'READ',
    groups: { products: [], services: [], providers: [], bookings: [] }, actions: [],
    requiresConfirmation: false, pendingApproval: false,
    fallbackSearch: { query: '', url: '/search' }, grounding: { source: 'multimodal', counts: {}, toolCalls: [] },
    runtime: { available: false, provider: 'NONE', model: 'deterministic' },
  };
}

export default function PlatformAssistantPanel({ initialQuery = '', autoRun = false }: { initialQuery?: string; autoRun?: boolean }) {
  const [query, setQuery] = useState(initialQuery);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AssistantResponse | null>(null);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const autoRan = useRef(false);
  // Role-tagged transcript (not user-only): the backend interprets short
  // replies like "yes"/"ok" against the assistant's last question.
  const visitorHistory = useRef<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  async function ask(message: string) {
    const text = message.trim();
    if (!text || busy) return;
    setBusy(true); setError(null); setConfirmed(null);
    try {
      const authenticated = Boolean(getAccessToken());
      const context = { screen: 'SEARCH' as const, query: text, pathname: typeof window !== 'undefined' ? window.location.pathname : '/search' };
      const sendTurn = (activeSession: number | null) => authenticated
        ? api.post('/ai/assistant/turn', { message: text, sessionId: activeSession, context })
        : api.post('/ai/assistant/public/turn', { message: text, history: visitorHistory.current, context });
      let res;
      try {
        res = await sendTurn(sessionId);
      } catch (turnError) {
        // A conversation the server no longer has (purged, closed, or not this
        // account's): start a fresh thread once instead of failing every turn.
        const err = turnError as { response?: { status?: number; data?: { error?: { code?: string } } } } | undefined;
        const status = err?.response?.status;
        const code = err?.response?.data?.error?.code ?? '';
        if (authenticated && sessionId !== null && (status === 404 || status === 409) && /SESSION/i.test(code)) {
          setSessionId(null);
          res = await sendTurn(null);
        } else {
          throw turnError;
        }
      }
      const data = (res.data?.data ?? null) as AssistantResponse | null;
      // Assistant answers can be long; the turn endpoint accepts 1000 characters
      // of context per entry, so the stored copy is trimmed to keep every
      // follow-up request valid.
      visitorHistory.current = [...visitorHistory.current, { role: 'user' as const, text }, ...(data?.answer ? [{ role: 'assistant' as const, text: assistantHistoryText(data.answer) }] : [])].slice(-24);
      setResult(data);
      if (data?.sessionId) setSessionId(data.sessionId);
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      // Graceful fallback: the normal search bar always keeps working.
      setError(status === 429 ? 'The assistant is busy right now. Use normal search below — it returns the same listings.' : 'The assistant is unavailable right now. Normal search below still works.');
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Fold a photo/barcode/voice result into the SAME answer view.
   *
   * A modality result carries no session, so `sessionId`/`messageId` are
   * cleared: an approval from a previous turn must never be confirmed against
   * an answer that has been replaced.
   */
  function handleModalityResult(payload: ModalityResult) {
    setResult((previous) => mergeModalityResult(previous, payload));
    setError(null);
  }

  async function confirm() {
    if (!result?.sessionId || !result.messageId || confirming) return;
    setConfirming(true); setError(null);
    try {
      const res = await api.post(`/ai/assistant/sessions/${result.sessionId}/messages/${result.messageId}/confirm`);
      const data = res.data?.data ?? {};
      setConfirmed(String(data.message ?? data.status ?? 'Action completed.'));
      setResult({ ...result, pendingApproval: false, requiresConfirmation: false, answer: `${result.answer}\n\n${String(data.message ?? 'Confirmed.')}` });
    } catch (err) {
      const detail = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(detail || 'That action could not be completed. Nothing was changed.');
    } finally {
      setConfirming(false);
    }
  }

  // Deep links (/search?ai=1&q=…) run exactly once.
  useEffect(() => {
    if (!autoRun || autoRan.current) return;
    const text = initialQuery.trim();
    if (!text) return;
    autoRan.current = true;
    void ask(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun, initialQuery]);

  const groups = result?.groups;
  // A degraded or partial payload must not blank the whole search page: this
  // panel renders inside it, so a missing array used to throw during render and
  // React unmounted the entire /search tree.
  const products = groups?.products ?? [];
  const services = groups?.services ?? [];
  const providers = groups?.providers ?? [];
  const bookings = groups?.bookings ?? [];
  const contentItems = (result?.contentResults ?? groups?.content ?? []).flatMap((item) => {
    const url = item && safeInternalPath(item.url);
    return url ? [{ ...item, url }] : [];
  });
  const actions = result?.actions ?? [];
  const fallbackSearchHref = safeInternalPath(result?.fallbackSearch?.url) ?? `/search?q=${encodeURIComponent(query)}`;
  const hasResults = Boolean(products.length || services.length || providers.length || bookings.length || contentItems.length);

  return (
    <section aria-label="Platform assistant" className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="text-xl" aria-hidden="true">✨</span>
        <h2 className="text-sm font-bold text-gray-900">WMPC assistant</h2>
        <span className="rounded-full bg-[#E5E7EB] px-2 py-0.5 text-[10px] uppercase tracking-wide text-slate-700 ring-1 ring-slate-300">products · services · vendors · website</span>
        {result && <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${PERMISSION_STYLES[result.permission] ?? PERMISSION_STYLES.READ}`}>{result.permission}</span>}
        {result?.runtime && !result.runtime.available && (
          <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-600" title="Answers use conversation routing or retrieved WMPC sources; no model-generated facts are added.">
            {result.grounding.source === 'conversation' ? 'conversation' : result.grounding.source === 'retrieval_error' ? 'search unavailable' : 'source-grounded'}
          </span>
        )}
      </div>
      <p className="mb-3 text-xs text-gray-500">
        Ask in plain words — <em>“plumbers near me available this weekend”</em>, <em>“compare web development prices”</em> or <em>“book a laptop repair tomorrow”</em>. Answers use the same live catalogue and service data as search.
      </p>

      <form
        onSubmit={(event) => { event.preventDefault(); void ask(query); }}
        className="flex gap-2"
      >
        <input
          aria-label="Ask the WMPC assistant"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Ask about products, services, vendors, bookings or your account…"
          maxLength={1000}
          disabled={busy}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 disabled:opacity-50"
        />
        <button type="submit" disabled={busy || !query.trim()} className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50">
          {busy ? 'Thinking…' : 'Ask'}
        </button>
      </form>

      <AssistantModalityControls
        disabled={busy}
        onError={setError}
        onResult={handleModalityResult}
      />

      {error && <p role="alert" className="mt-3 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

      {result && (
        <div className="mt-3 space-y-3">
          {result.transcript && (
            <p className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-[11px] text-neutral-700">
              Heard: “{result.transcript}”
            </p>
          )}
          <p className="whitespace-pre-line text-sm leading-6 text-gray-800">{result.answer || 'No answer was returned. Use normal search below — it returns the same listings.'}</p>
          <AssistantSearchControls controls={result.searchControls} disabled={busy} onRefine={command => { setQuery(command); void ask(command); }} onEdit={setQuery} />
          <AssistantComparisonCards rows={groups?.comparison} />
          {result.safetyNote && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">{result.safetyNote}</p>
          )}
          {result.unavailable && (
            <p role="status" className="rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2 text-[11px] text-neutral-700">
              {result.unavailable.detail || result.unavailable.code}
            </p>
          )}

          {result.blocked && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              Not permitted: {result.blocked.reason}. {result.blocked.escalated ? 'This has been escalated to a human agent.' : ''}
            </p>
          )}

          {hasResults && (
            <div className="space-y-3">
              {contentItems.length > 0 && (
                <div>
                  <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Pages, posts &amp; guides ({contentItems.length})</h3>
                  <ul className="space-y-1.5">
                    {contentItems.map((item) => (
                      <li key={`${item.contentType}-${item.url}-${item.title}`}>
                        <Link
                          href={item.url}
                          className="block rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5 text-xs transition hover:border-primary-300 hover:bg-white"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{item.title}</span>
                            <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-800">
                              {item.contentType.replace('_', ' ')}
                            </span>
                          </span>
                          {item.description && <span className="mt-0.5 block line-clamp-2 text-[11px] text-neutral-700">{item.description}</span>}
                          {(item.category || item.publishedAt || item.navigationPath) && (
                            <span className="mt-1 block text-[11px] text-neutral-600">
                              {[item.category, item.publishedAt ? item.publishedAt.slice(0, 10) : null, item.navigationPath]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          )}
                          <span className="mt-0.5 block text-[11px] font-semibold text-primary-700">{item.url}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {services.length > 0 && (
                <div>
                  <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Professional services ({services.length})</h3>
                  <ul className="space-y-1.5">{services.map((item, index) => <ItemRow key={`service-${item.id ?? index}`} item={item} label="service" />)}</ul>
                </div>
              )}
              {providers.length > 0 && (
                <div>
                  <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Service providers ({providers.length})</h3>
                  <ul className="space-y-1.5">{providers.map((item, index) => <ItemRow key={`provider-${item.id ?? index}`} item={item} label="provider" />)}</ul>
                </div>
              )}
              {products.length > 0 && (
                <div>
                  <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Products ({products.length})</h3>
                  <ul className="space-y-1.5">{products.map((item, index) => <ItemRow key={item.sourceKey || `product-${item.id ?? index}`} item={item} label="product" />)}</ul>
                </div>
              )}
              {bookings.length > 0 && (
                <div>
                  <h3 className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-700">Your bookings ({bookings.length})</h3>
                  <ul className="space-y-1.5">{bookings.map((item, index) => <ItemRow key={`booking-${item.id ?? index}`} item={item} label="product" />)}</ul>
                </div>
              )}
            </div>
          )}

          {actions.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {actions.map((action) => {
                const href = safeInternalPath(action.url);
                return href
                  ? <Link key={action.type + action.label} href={href} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold">{action.label}</Link>
                  : <span key={action.type + action.label} className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold text-neutral-600">{action.label}</span>;
              })}
            </div>
          )}

          {result.pendingApproval && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="text-xs text-amber-900">This will make a real change on your account. Nothing has been executed yet.</p>
              <button type="button" onClick={confirm} disabled={confirming} className="mt-2 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">
                {confirming ? 'Confirming…' : 'Confirm action'}
              </button>
            </div>
          )}
          {confirmed && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{confirmed}</p>}

          <p className="text-[11px] text-neutral-500">
            Grounded in {Object.entries(result.grounding?.counts ?? {}).filter(([, count]) => count > 0).map(([key, count]) => `${count} ${key}`).join(', ') || result.grounding?.source || 'conversation guidance'} · tools: {(result.grounding?.toolCalls ?? []).join(', ') || 'none'} ·{' '}
            <Link href={fallbackSearchHref} className="font-semibold text-primary-700 hover:underline">Search normally instead</Link>
          </p>
        </div>
      )}
    </section>
  );
}
