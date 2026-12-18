'use client';

import Image from 'next/image';
import AssistantComparisonCards from './AssistantComparisonCards';
import AssistantSearchControls, { assistantHistoryText, type SearchControl } from './AssistantSearchControls';
import { formatPrice } from '@/lib/constants';
import { discoverPages, type PageFeature } from '@/lib/pageDiscovery';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import { AI_ASSISTANT_EVENT, AI_ASSISTANT_STATE_EVENT } from '@/lib/mobileNavigationEvents';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import { safeInternalPath } from '@/lib/safeInternalPath';

type AgentVendorLink = { vendor_id: number; name: string; is_verified?: boolean; vendor_type?: string; store_url: string };
type AgentProductLink = { url?: string; sourceKey?: string; priceUnit?: string; product_id: number; name: string; price?: number; currency?: string; image?: string; vendor_name?: string; stock?: number };
type AgentServiceLink = { product_id: number; name: string; price?: number; url?: string; vendor_id: number; vendor_name: string; is_verified_vendor?: boolean; product_type?: string };
type AgentContentCard = {
  title: string;
  contentType: string;
  description: string;
  url: string;
  publishedAt?: string | null;
  category?: string | null;
  parentCategory?: string | null;
  navigationPath?: string | null;
  author?: string | null;
  requiresAuth?: boolean;
};
type ChatMessage = {
  id?: string;
  role: 'user' | 'agent';
  text: string;
  vendors?: AgentVendorLink[];
  products?: AgentProductLink[];
  services?: AgentServiceLink[];
  contentItems?: AgentContentCard[];
  comparison?: unknown[];
  searchControls?: SearchControl[];
  pages?: PageFeature[];
  pendingApproval?: { sessionId: number; messageId: number };
};

function numericListingPath(kind: 'products' | 'services' | 'stores', value: unknown): string | null {
  const id = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(id) && id > 0 ? `/${kind}/${id}` : null;
}

function isBackendWebsiteDiscoveryRequest(message: string): boolean {
  const text = message.trim().toLowerCase();
  return /\b(?:posts?|blog|blogs|articles?|artikles?|subcategor(?:y|ies)|subcatgories|categor(?:y|ies)|catgories|departments?|forum|discussions?|summarize|summarise|summary|explain|in the (?:main )?menu|navigation path|what does|link to|about us|privacy policy|privasy|admin|super[\s-]?admin)\b/.test(
    text,
  ) || /\band\s+(?:explain|articles?|posts?|pages?)\b/.test(text);
}

// A navigation question ("where is…", "how do I change…") is answered from the
// shared site catalogue instead of paying for a model round-trip, and a request
// for products/vendors/services is sent to retrieval rather than redirected to a
// generic search page. Both distinctions were lost when this component was
// rebuilt around the platform assistant, so the helpers are restored here and
// applied before the assistant call below.
function isExplicitPageNavigationRequest(message: string): boolean {
  const text = message.trim().toLowerCase();
  const mentionsPage = /\b(?:page|screen|section|dashboard|workspace|portal|menu|tab)\b/.test(text);
  const navigationVerb = /\b(?:where|which|what|open|go to|navigate to|visit|access|find|looking for|show me|take me to)\b/.test(text);
  const directNavigation = /^(?:open|go to|navigate to|visit|take me to)\b/.test(text);
  const knownDestination = /\b(?:home|marketplace|categories|search|products?|deals|cart|checkout|orders?|returns?|wallet|account|profile|settings|login|register|help|support|faq|bookings?|courses|services?|vendors?|store|delivery)\b/.test(text);
  return (mentionsPage && navigationVerb) || (directNavigation && knownDestination);
}

function isMarketplaceSearchRequest(message: string): boolean {
  const text = message.trim().toLowerCase();
  const asksHowTo = /^how\s+(?:do|can)\s+i\b/.test(text) && /\b(?:find|search|use|navigate|open|access|go to)\b/.test(text);
  return !asksHowTo && /\b(?:find|search|looking for|recommend|suggest|compare|buy|shop for)\b/i.test(text);
}

const STARTERS = ['Find professional services', 'Help me find products', 'Find a vendor near me', 'How do I track my order?'];

/**
 * Why the assistant can look "down" and what actually happened.
 *
 * The widget used to collapse every non-2xx response into one banner ("Search
 * or support is temporarily unavailable"), which mis-labelled three very
 * different situations:
 *   • a closed/purged conversation (404/409) — recoverable, no outage at all;
 *   • a temporary request-rate limit (429) — wait a moment, search is fine;
 *   • an expired sign-in (401/403) — sign in again.
 * Only a genuine retrieval/transport failure is reported as an outage.
 */
const OUTAGE_TEXT = 'Search or support is temporarily unavailable. Please retry; no unverified results are shown.';

type AssistantNotice = {
  kind: 'offline' | 'rate_limited' | 'auth';
  text: string;
  /** True when re-sending the last question is a safe, meaningful action. */
  retryable: boolean;
  retryAt?: number;
};

function assistantErrorInfo(error: unknown): { status?: number; code?: string } {
  const err = error as { response?: { status?: number; data?: { error?: { code?: string } } } } | undefined;
  return { status: err?.response?.status, code: err?.response?.data?.error?.code };
}

/** A conversation that no longer exists — not a service failure. */
function isUnusableSession(status?: number, code?: string): boolean {
  return (status === 404 || status === 409) && /SESSION/i.test(code ?? '');
}

function isRateLimited(status?: number, code?: string): boolean {
  return status === 429 || /RATE_LIMIT/i.test(code ?? '');
}

/** Retry-After supports both delta seconds and HTTP dates. A missing/invalid
 * header gets a short conservative cooldown, never an automatic POST replay. */
function retryAtFrom(error: unknown): number {
  const headers = (error as { response?: { headers?: Record<string, unknown> & { get?: (name: string) => unknown } } })?.response?.headers;
  const raw = headers?.get?.('retry-after') ?? headers?.['retry-after'] ?? headers?.['Retry-After'];
  const value = String(raw ?? '').trim();
  const now = Date.now();
  if (/^\d+$/.test(value) && Number.isFinite(Number(value))) return now + Number(value) * 1000;
  const date = value ? Date.parse(value) : NaN;
  return Number.isFinite(date) ? Math.max(now, date) : now + 5000;
}

function describeFailure(error: unknown, retryable: boolean): AssistantNotice {
  const { status, code } = assistantErrorInfo(error);
  if (isRateLimited(status, code)) {
    return {
      kind: 'rate_limited',
      text: 'Too many messages reached WMPC in a short time (a temporary request limit, not a search outage). Wait for the retry countdown, then try again.',
      retryable,
      retryAt: retryAtFrom(error),
    };
  }
  if (status === 401 || status === 403) {
    return {
      kind: 'auth',
      text: 'Your sign-in has expired, so WMPC could not run that request. Sign in again and resend it — nothing was changed.',
      retryable: false,
    };
  }
  return { kind: 'offline', text: OUTAGE_TEXT, retryable };
}

/** Website-wide entry point to WMPC's private local Agent runtime. */
export default function GlobalAiAgentChat() {
  const authenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const cartOpen = useSelector((state: RootState) => state.cart.open);
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<number>();
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'agent', text: 'Hello! I’m the native WMPC AI Agent. Ask me to find products, vendor stores, or help with WINDELS Marketplace Community.' }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<AssistantNotice | null>(null);
  const [retryPrompt, setRetryPrompt] = useState<string | null>(null);
  const [retrySeconds, setRetrySeconds] = useState(0);
  useEffect(() => {
    const update = () => setRetrySeconds(Math.max(0, Math.ceil(((notice?.retryAt ?? 0) - Date.now()) / 1000)));
    update();
    if (!notice?.retryAt) return;
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [notice?.retryAt]);
  // The cart drawer owns the full viewport while open. On cart/checkout pages
  // the assistant remains available and sits above the shared mobile bar.
  const suppressAssistant = cartOpen;
  useExclusiveMenu('global-ai-agent', open, () => setOpen(false));

  useEffect(() => {
    if (suppressAssistant) setOpen(false);
  }, [suppressAssistant]);

  useEffect(() => {
    let active = true;
    setSessionId(undefined);
    setDraft('');
    setNotice(null);
    setRetryPrompt(null);
    setMessages([{ role: 'agent', text: 'Hello! I’m the native WMPC AI Agent. Ask me to find products, services, vendor stores, or help with WMPC.' }]);
    if (authenticated) {
      void api.get('/ai-agent/sessions', { params: { limit: 10 } }).then(async (response) => {
        const sessions = (response.data?.data ?? []) as Array<{ id: number; status?: string }>;
        const session = sessions.find((item) => item.status === 'ACTIVE');
        if (!active || !session) return;
        setSessionId(session.id);
        const history = await api.get(`/ai-agent/sessions/${session.id}/messages`);
        if (!active) return;
        const rows = (history.data?.data ?? []) as Array<{ id: number; sender: string; message: string }>;
        if (rows.length) setMessages(rows.map((row) => ({ role: row.sender === 'user' ? 'user' : 'agent', text: row.message, id: String(row.id) })));
      }).catch(() => undefined);
    }
    return () => { active = false; };
  }, [authenticated, userId]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(AI_ASSISTANT_STATE_EVENT, { detail: { open } }));
  }, [open]);

  useEffect(() => {
    const onAiAssist = (event: Event) => {
      const detail = (event as CustomEvent<{ query?: string; action?: 'toggle' }>).detail;
      setOpen((current) => detail?.action === 'toggle' ? !current : true);
      if (detail?.query?.trim()) setDraft(`Help me compare options for: ${detail.query.trim()}`);
    };
    window.addEventListener(AI_ASSISTANT_EVENT, onAiAssist);
    return () => window.removeEventListener(AI_ASSISTANT_EVENT, onAiAssist);
  }, []);

  async function send(preset?: string) {
    const text = (preset ?? draft).trim();
    if (!text || busy || (notice?.retryAt ?? 0) > Date.now()) return;
    setDraft(''); setBusy(true); setMessages(current => [...current, { role: 'user', text }]);
    try {
      // Navigation descriptions come from the actual shared site catalogue,
      // not model guesses. Content/policy questions always go to retrieval.
      const pageMatches = discoverPages(text, authenticated).flatMap((page) => {
        const route = safeInternalPath(page.route);
        return route ? [{ ...page, route }] : [];
      });
      const discoveryIntent = /where|find|open|go|page|how do i|how can i|does wmpc have|manage|want to|looking for|track|sell|password/i.test(text);
      const explicitPageNavigation = isExplicitPageNavigationRequest(text);
      const marketplaceSearchIntent = isMarketplaceSearchRequest(text);
      // A product/vendor/service search or rich website content discovery request
      // goes to authoritative backend orchestration; only simple client route
      // shortcuts take the local page-discovery shortcut.
      const backendWebsiteDiscovery = isBackendWebsiteDiscoveryRequest(text);
      const answerWithPage = !backendWebsiteDiscovery && discoveryIntent && (!marketplaceSearchIntent || explicitPageNavigation);
      if (answerWithPage && pageMatches.length) {
        const first = pageMatches[0];
        const prefix = !authenticated && /order|wallet|account|return|delivery|track/i.test(text)
          ? 'Sign in first to access your private account information. After signing in, '
          : '';
        setMessages(current => [...current, {
          role: 'agent',
          text: `${prefix}${first.description}${pageMatches.length > 1 ? ' Other relevant pages are also listed below.' : ''}`,
          pages: pageMatches,
        }]);
        // Answered locally from the site catalogue — nothing is offline.
        setNotice(null);
        setRetryPrompt(null);
        return;
      }
      // Send both sides of the conversation so short replies ("ok", "yes")
      // are read as answers to the assistant's last message, not new searches.
      const history = messages.slice(-24).map(message => ({ role: message.role === 'user' ? 'user' as const : 'assistant' as const, text: assistantHistoryText(message.text) }));
      const context = { pathname, screen: undefined };
      const request = (activeSession?: number) => authenticated
        ? api.post('/ai/assistant/turn', { message: text, sessionId: activeSession ?? null, context })
        : api.post('/ai/assistant/public/turn', { message: text, history, context });
      // Only recover a session the server explicitly says is unusable.
      // Never automatically replay a rate-limited POST: it may prepare an action
      // and repeated requests also consume the shared request budget.
      let response;
      try {
        response = await request(sessionId);
      } catch (error) {
        const { status, code } = assistantErrorInfo(error);
        if (authenticated && isUnusableSession(status, code)) {
          setSessionId(undefined);
          response = await request(undefined);
        } else {
          throw error;
        }
      }
      const data = response.data?.data;
      if (!data?.answer) throw new Error('Missing assistant response');
      if (data.sessionId) setSessionId(data.sessionId);
      // A grounded turn clears any earlier warning: the banner describes the
      // current state, not a sticky one. A retrieval failure inside an otherwise
      // successful turn keeps the question so it can be retried in one click.
      const retrievalFailed = data.grounding?.source === 'retrieval_error';
      setNotice(retrievalFailed ? { kind: 'offline', text: OUTAGE_TEXT, retryable: true } : null);
      setRetryPrompt(retrievalFailed ? text : null);
      const rows = data.groups ?? {};
      const products = (Array.isArray(rows.products) ? rows.products : []).flatMap((row: any) => {
        const id = Number(row?.id);
        const url = safeInternalPath(row?.url) ?? numericListingPath('products', id);
        return Number.isSafeInteger(id) && id > 0 && url
          ? [{ product_id: id, name: row.title, price: row.price, currency: row.currency, url, sourceKey: row.sourceKey, priceUnit: row.priceUnit, image: row.image, vendor_name: row.vendor, stock: row.stock }]
          : [];
      });
      const services = (Array.isArray(rows.services) ? rows.services : []).flatMap((row: any) => {
        const id = Number(row?.id);
        const url = safeInternalPath(row?.url) ?? numericListingPath('services', id);
        return Number.isSafeInteger(id) && id > 0 && url
          ? [{ product_id: id, name: row.title, price: row.price, vendor_id: 0, vendor_name: row.provider ?? '', url }]
          : [];
      });
      const vendors = (Array.isArray(rows.providers) ? rows.providers : []).flatMap((row: any) => {
        const id = Number(row?.id);
        const storeUrl = safeInternalPath(row?.url) ?? numericListingPath('stores', id);
        return Number.isSafeInteger(id) && id > 0 && storeUrl
          ? [{ vendor_id: id, name: row.title, store_url: storeUrl, is_verified: row.verified }]
          : [];
      });
      const rawContent = data.contentResults ?? rows.content;
      const contentItems = (Array.isArray(rawContent) ? rawContent : []).flatMap((item: AgentContentCard) => {
        const url = item && safeInternalPath(item.url);
        return url ? [{ ...item, url }] : [];
      });
      const contentUrlSet = new Set(contentItems.map((item) => item.url));
      const rawActions = Array.isArray(data.actions) ? data.actions : [];
      const links = rawActions.flatMap((row: any) => {
        const route = safeInternalPath(row?.url);
        return route && !contentUrlSet.has(route)
          ? [{ route, name: String(row.label ?? 'Open page'), description: '' }]
          : [];
      });
      const pendingApproval = authenticated && data.sessionId && data.messageId && data.pendingApproval ? { sessionId: data.sessionId, messageId: data.messageId } : undefined;
      setMessages(current => [...current, { role: 'agent', text: data.answer, vendors, products, services, contentItems, comparison: rows.comparison, searchControls: data.searchControls, pages: links, pendingApproval }]);
    } catch (error) {
      const failure = describeFailure(error, true);
      setNotice(failure);
      setRetryPrompt(text);
      if (failure.kind === 'auth') setSessionId(undefined);
      setMessages(current => [...current, {
        role: 'agent',
        text: failure.kind === 'rate_limited'
          ? 'WMPC is limiting new requests from this connection for a moment. Nothing was changed — wait a few seconds and send that again.'
          : failure.kind === 'auth'
            ? 'Your session expired before I could run that. Sign in again and resend — nothing was changed.'
            : 'WMPC search or support is temporarily unavailable. Please retry or use Customer Care. No action was performed.',
      }]);
    } finally { setBusy(false); }
  }

  /** Re-run the question that failed, without duplicating the chat bubbles. */
  function retryLast() {
    if (busy || !retryPrompt) return;
    const prompt = retryPrompt;
    setMessages((current) => {
      const next = [...current];
      // Drop the failure reply and the question it answered; `send` re-adds both.
      if (next.at(-1)?.role === 'agent') next.pop();
      if (next.at(-1)?.role === 'user' && next.at(-1)?.text === prompt) next.pop();
      return next;
    });
    setRetryPrompt(null);
    setNotice(null);
    void send(prompt);
  }

  async function confirmPreparedAction(approval: { sessionId: number; messageId: number }) {
    if (busy) return;
    setBusy(true);
    try {
      const response = await api.post(`/ai-agent/sessions/${approval.sessionId}/messages/${approval.messageId}/approve`);
      const status = response.data?.data?.status ?? 'COMPLETED';
      setMessages((current) => [...current.map((message) => message.pendingApproval?.messageId === approval.messageId ? { ...message, pendingApproval: undefined } : message), { role: 'agent', text: status === 'COMPLETED' ? 'The approved action completed through WMPC. Please review the authoritative result in your dashboard.' : 'The action did not complete. Review the returned status or contact support.' }]);
    } catch (error: any) {
      setMessages((current) => [...current, { role: 'agent', text: error?.response?.data?.error?.message ?? 'The action could not be approved. No confirmation was recorded.' }]);
    } finally { setBusy(false); }
  }

  if (suppressAssistant) return null;

  return <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-[100] sm:right-6 lg:bottom-6 lg:right-6 [@media(hover:hover)_and_(pointer:fine)]:bottom-6">
    {open && <section className="wmpc-moving-gold-border mb-3 flex h-[min(620px,75vh)] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#A8B0BA] bg-white shadow-2xl lg:mb-4 lg:max-h-[calc(100dvh-7rem)]" role="dialog" aria-label="WMPC AI Agent chat">
      <header className="flex items-center justify-between border-b border-[#A8B0BA] wmpc-metallic-silver p-4 text-[#131A22]">
        <div className="flex items-center gap-3"><Image src="/brand/wmpc-ai-agent.png" alt="WMPC AI Agent" width={44} height={44} className="rounded-full border-2 border-white shadow-sm"/><div><strong className="block text-sm font-bold text-[#131A22]">WMPC AI Agent</strong><span className="text-[10px] font-medium text-[#232F3E]">Private local intelligence · inside WMPC</span></div></div>
        <button onClick={() => setOpen(false)} aria-label="Close AI Agent" className="rounded-full p-2 text-[#131A22] transition-colors hover:bg-black/10">✕</button>
      </header>
      {notice && (
        <div
          role="status"
          className={`flex items-start gap-2 border-b px-4 py-2 text-[10px] ${notice.kind === 'auth' ? 'border-rose-200 bg-rose-50 text-rose-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
        >
          <p className="min-w-0 flex-1">{notice.text}</p>
          {notice.kind === 'auth' ? (
            <Link href="/login" onClick={() => setOpen(false)} className="shrink-0 font-bold underline">Sign in</Link>
          ) : notice.retryable && retryPrompt ? (
            <button type="button" onClick={retryLast} disabled={busy || retrySeconds > 0} className="shrink-0 font-bold underline disabled:opacity-50">{retrySeconds > 0 ? `Retry in ${retrySeconds}s` : 'Retry'}</button>
          ) : null}
        </div>
      )}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        {messages.map((message, index) => (
          <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${message.role === 'user' ? 'rounded-br-sm bg-[#232F3E] text-white' : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'}`}>
              <p className="whitespace-pre-line">{message.text}</p>
              {index === messages.length - 1 && <AssistantSearchControls controls={message.searchControls} disabled={busy || (notice?.retryAt ?? 0) > Date.now()} onRefine={command => void send(command)} onEdit={setDraft} />}
              <AssistantComparisonCards rows={message.comparison} onNavigate={() => setOpen(false)} />
              {message.pendingApproval && (
                <button type="button" onClick={() => void confirmPreparedAction(message.pendingApproval!)} disabled={busy || !authenticated} className="mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50">Confirm this action</button>
              )}
              {message.contentItems && message.contentItems.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-600">WMPC Website Content</p>
                  {message.contentItems.map((item) => (
                    <Link
                      key={`${item.contentType}-${item.url}-${item.title}`}
                      href={item.requiresAuth && !authenticated ? '/login' : item.url}
                      onClick={() => setOpen(false)}
                      className="block rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-800 hover:border-slate-400 hover:bg-slate-100"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#131A22]">{item.title}</span>
                        <span className="shrink-0 rounded bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-800">
                          {item.contentType.replace('_', ' ')}
                        </span>
                      </span>
                      {item.description && <span className="mt-0.5 block line-clamp-2 text-[11px] text-slate-700">{item.description}</span>}
                      {(item.category || item.publishedAt || item.navigationPath) && (
                        <span className="mt-1 block text-[10px] text-slate-600">
                          {[item.category, item.publishedAt ? item.publishedAt.slice(0, 10) : null, item.navigationPath]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                      <span className="mt-0.5 block text-[10px] font-semibold text-[#232F3E]">{item.url} →</span>
                    </Link>
                  ))}
                </div>
              )}
              {message.pages && message.pages.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">WMPC pages</p>
                  {message.pages.map(page => (
                    <Link key={page.route} href={page.route} onClick={() => setOpen(false)} className="block rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-800 hover:bg-slate-100">
                      <span className="block font-bold">{page.name} →</span><span>{page.description}</span>
                    </Link>
                  ))}
                </div>
              )}
              {message.vendors && message.vendors.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Vendor Stores</p>
                  {message.vendors.map((v) => (
                    <Link
                      key={v.vendor_id}
                      href={v.store_url || `/stores/${v.vendor_id}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-[#131A22] hover:border-slate-400 hover:bg-slate-100"
                    >
                      <span className="truncate">
                        🏪 {v.name} {v.is_verified ? '· ✓ Verified' : ''}
                      </span>
                      <span className="shrink-0 text-[10px] font-bold text-[#232F3E]">Visit store →</span>
                    </Link>
                  ))}
                </div>
              )}
              {message.services && message.services.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Published services</p>
                  {message.services.map((service) => (
                    <Link key={service.product_id} href={service.url || `/services/listings/${service.product_id}`} onClick={() => setOpen(false)} className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100">
                      <span className="min-w-0 truncate">🛠️ {service.name} · {service.vendor_name}{service.price != null ? ` · ${formatPrice(service.price, 'NGN')}` : ''}{service.is_verified_vendor ? ' · ✓ Verified' : ''}</span>
                      <span className="shrink-0 text-[10px] font-bold text-[#232F3E]">View →</span>
                    </Link>
                  ))}
                </div>
              )}
              {message.products && message.products.length > 0 && (
                <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Products</p>
                  {message.products.map((p) => (
                    <Link
                      key={p.sourceKey || p.product_id}
                      href={p.url || `/products/${p.product_id}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100"
                    >
                      <span className="min-w-0">{p.image && <Image src={p.image} alt="" width={48} height={48} unoptimized className="rounded object-cover" />}<span className="block">🛍️ {p.name}</span><span className="block">{p.price != null ? `${p.currency || 'NGN'} ${Number(p.price).toLocaleString()}${p.priceUnit ? ` / ${p.priceUnit}` : ''}` : ''}{p.vendor_name ? ` · ${p.vendor_name}` : ''}{p.stock != null ? ` · ${p.stock > 0 ? 'In stock' : 'Out of stock'}` : ''}</span></span>
                      <span className="shrink-0 text-[10px] font-bold text-[#232F3E]">View →</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && <p className="text-xs font-medium text-[#232F3E]">WMPC Agent is working…</p>}
        {messages.length === 1 && <div className="flex flex-wrap gap-2">{STARTERS.map(item => <button key={item} onClick={() => send(item)} className="rounded-full border border-[#A8B0BA] bg-[#E5E7EB] px-3 py-1.5 text-[10px] font-semibold text-[#131A22] transition-colors hover:bg-[#D1D5DB]">{item}</button>)}</div>}
      </div>
      <form onSubmit={event => { event.preventDefault(); void send(); }} className="border-t border-slate-200 bg-white p-3"><div className="flex gap-2"><input value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} placeholder="Ask WMPC about products, services, vendors or orders…" aria-label="Message WMPC AI Agent" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#232F3E]"/><button disabled={busy || retrySeconds > 0 || !draft.trim()} className="rounded-xl border border-[#9CA3AF] wmpc-metallic-silver px-4 text-sm font-bold text-[#131A22] transition hover:brightness-95 disabled:opacity-40">Send</button></div>{!authenticated && <p className="mt-2 text-[9px] text-slate-600">Public help only. <Link href="/login" className="font-bold text-[#131A22] underline">Sign in</Link> for order and account help.</p>}</form>
    </section>}
    <button
      type="button"
      onClick={() => setOpen(value => !value)}
      aria-label={open ? 'Close WMPC AI Agent' : 'Open WMPC AI Agent'}
      aria-expanded={open}
      aria-haspopup="dialog"
      title="Ask WMPC AI"
      data-wmpc-chat-launcher=""
      className={`wmpc-moving-gold-border ml-auto flex max-lg:[@media(pointer:coarse)]:hidden items-center gap-2 rounded-full border border-[#9CA3AF] wmpc-metallic-silver p-2.5 pr-4 text-[#131A22] shadow-xl shadow-slate-900/20 transition hover:scale-105 hover:brightness-105 md:h-16 md:w-16 md:items-center md:justify-center md:gap-0 md:rounded-full md:border-[3px] md:border-white md:p-0 md:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.45),0_8px_16px_-8px_rgba(15,23,42,0.35)] md:ring-1 md:ring-slate-900/10 md:hover:scale-[1.06] md:focus-visible:outline-none md:focus-visible:ring-4 md:focus-visible:ring-primary-500/60 md:focus-visible:ring-offset-2`}
    >
      <Image
        src="/brand/wmpc-ai-agent.png"
        alt=""
        width={42}
        height={42}
        className="rounded-full border border-white/80 md:h-full md:w-full md:border-0"
      />
      <span className="text-xs font-bold text-[#131A22] md:hidden">Ask WMPC AI</span>
    </button>
  </div>;
}
