'use client';

import Image from 'next/image';
import { discoverPages, type PageFeature } from '@/lib/pageDiscovery';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import { AI_ASSISTANT_EVENT, AI_ASSISTANT_STATE_EVENT } from '@/lib/mobileNavigationEvents';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import { showMobileBottomNavigation } from '@/lib/navigation';

type AgentVendorLink = { vendor_id: number; name: string; is_verified?: boolean; vendor_type?: string; store_url: string };
type AgentProductLink = { product_id: number; name: string; price?: string; currency?: string };
type AgentServiceLink = { product_id: number; name: string; price?: string; vendor_id: number; vendor_name: string; is_verified_vendor?: boolean; product_type?: string };
type ChatMessage = {
  id?: string;
  role: 'user' | 'agent';
  text: string;
  vendors?: AgentVendorLink[];
  products?: AgentProductLink[];
  services?: AgentServiceLink[];
  pages?: PageFeature[];
  pendingApproval?: { sessionId: number; messageId: number };
};

const STARTERS = ['Find professional services', 'Help me find products', 'Find a vendor near me', 'How do I track my order?'];

function pageContextForPath(pathname: string) {
  const product = pathname.match(/^\/products\/(\d+)$/);
  const service = pathname.match(/^\/services\/(\d+)$/);
  const orderPath = pathname.match(/^\/orders\/(\d+)$/);
  const orderQueryId = typeof window !== 'undefined' && pathname === '/orders' ? Number(new URLSearchParams(window.location.search).get('id')) : NaN;
  const order = orderPath ?? (Number.isSafeInteger(orderQueryId) && orderQueryId > 0 ? [String(orderQueryId), String(orderQueryId)] as RegExpMatchArray : null);
  const vendor = pathname.match(/^\/stores\/(\d+)$/);
  const match = product ?? service ?? order ?? vendor;
  if (!match) return { route: pathname.slice(0, 160) };
  const entityType = product ? 'product' : service ? 'service' : order ? 'order' : 'vendor';
  return { entityType, entityId: Number(match[1]), route: pathname.slice(0, 160) };
}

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

function groundedSearchReply(
  question: string,
  agentPayload: any,
  searchPayload: any,
  links: { vendors: AgentVendorLink[]; products: AgentProductLink[]; services: AgentServiceLink[] },
): string | undefined {
  if (!isMarketplaceSearchRequest(question)) return undefined;

  const hasSearchPayload = ['matches', 'services', 'vendors'].some((key) => Array.isArray(searchPayload?.[key]));
  const toolResults: Array<{ tool?: string; status?: string; data?: unknown }> =
    agentPayload?.toolResults ?? agentPayload?.aiMessage?.tools_used?.results ?? [];
  const hasAgentSearchResults = toolResults.some((result) =>
    ['catalog.search', 'services.search', 'vendors.search'].includes(String(result.tool)) &&
    result.status === 'COMPLETED' && Array.isArray(result.data),
  );
  if (!hasSearchPayload && !hasAgentSearchResults) return undefined;

  const groups = [
    links.products.length ? `${links.products.length} product${links.products.length === 1 ? '' : 's'}` : '',
    links.services.length ? `${links.services.length} service${links.services.length === 1 ? '' : 's'}` : '',
    links.vendors.length ? `${links.vendors.length} vendor store${links.vendors.length === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  if (!groups.length) {
    return `I couldn’t find any matching WMPC listings for “${question}”. Try a different keyword or refine your search.`;
  }
  return `I found ${groups.join(', ')} matching “${question}”. The closest matches are listed below.`;
}

function publicConversationHistory(messages: ChatMessage[]) {
  return messages
    .filter((message) => !(message.role === 'agent' && message.text.startsWith('Hello! I’m the native WMPC AI Agent.')))
    .slice(-8)
    .map((message) => {
      const context = [message.text];
      if (message.products?.length) {
        context.push(`Products shown: ${message.products.map((item) => `${item.name}${item.price ? ` (${item.currency ?? 'NGN'} ${item.price})` : ''}`).join('; ')}`);
      }
      if (message.services?.length) {
        context.push(`Services shown: ${message.services.map((item) => `${item.name}${item.price ? ` (${item.price})` : ''}`).join('; ')}`);
      }
      if (message.vendors?.length) {
        context.push(`Vendors shown: ${message.vendors.map((item) => item.name).join('; ')}`);
      }
      return {
        role: message.role === 'user' ? 'user' as const : 'assistant' as const,
        content: context.join('\n').slice(0, 1200),
      };
    });
}

function extractDiscoveryLinks(agentPayload: any, assistantPayload: any): { vendors: AgentVendorLink[]; products: AgentProductLink[]; services: AgentServiceLink[] } {
  const vendorMap = new Map<number, AgentVendorLink>();
  const productMap = new Map<number, AgentProductLink>();
  const serviceMap = new Map<number, AgentServiceLink>();

  const toolResults: Array<{ tool?: string; data?: unknown }> =
    agentPayload?.toolResults ?? agentPayload?.aiMessage?.tools_used?.results ?? [];

  for (const item of toolResults) {
    if (item?.tool === 'vendors.search' && Array.isArray(item.data)) {
      for (const row of item.data as Array<Record<string, unknown>>) {
        const id = Number(row.id ?? row.vendor_id);
        if (!Number.isSafeInteger(id) || id <= 0) continue;
        vendorMap.set(id, {
          vendor_id: id,
          name: String(row.name ?? 'WMPC Vendor'),
          is_verified: Boolean(row.isVerified ?? row.is_verified),
          vendor_type: String(row.vendorType ?? row.vendor_type ?? 'GENERAL'),
          store_url: String(row.storeUrl ?? row.store_url ?? `/stores/${id}`),
        });
      }
    }
    if (item?.tool === 'catalog.search' && Array.isArray(item.data)) {
      for (const row of item.data as Array<Record<string, unknown>>) {
        const id = Number(row.id ?? row.product_id);
        if (!Number.isSafeInteger(id) || id <= 0) continue;
        productMap.set(id, {
          product_id: id,
          name: String(row.name ?? 'Product'),
          price: row.price != null ? String(row.price) : undefined,
          currency: row.currency != null ? String(row.currency) : undefined,
        });
      }
    }
    if (item?.tool === 'services.search' && Array.isArray(item.data)) {
      for (const row of item.data as Array<Record<string, unknown>>) {
        const id = Number(row.id ?? row.product_id);
        if (!Number.isSafeInteger(id) || id <= 0) continue;
        serviceMap.set(id, {
          product_id: id,
          name: String(row.name ?? 'Professional service'),
          price: row.price != null ? String(row.price) : undefined,
          vendor_id: Number(row.vendor_id ?? (row.vendor as any)?.id ?? 0),
          vendor_name: String((row.vendor as any)?.vendor_profile?.business_name ?? 'WMPC service provider'),
          is_verified_vendor: Boolean((row.vendor as any)?.vendor_profile?.is_verified),
          product_type: String(row.product_type ?? 'SERVICE'),
        });
      }
    }
  }

  const assistantVendors = assistantPayload?.vendors;
  if (Array.isArray(assistantVendors)) {
    for (const row of assistantVendors as Array<Record<string, unknown>>) {
      const id = Number(row.vendor_id ?? row.id);
      if (!Number.isSafeInteger(id) || id <= 0 || vendorMap.has(id)) continue;
      vendorMap.set(id, {
        vendor_id: id,
        name: String(row.name ?? 'WMPC Vendor'),
        is_verified: Boolean(row.is_verified),
        vendor_type: String(row.vendor_type ?? 'GENERAL'),
        store_url: String(row.store_url ?? `/stores/${id}`),
      });
    }
  }

  const assistantMatches = assistantPayload?.matches;
  if (Array.isArray(assistantMatches)) {
    for (const row of assistantMatches as Array<Record<string, unknown>>) {
      const id = Number(row.product_id ?? row.id);
      if (!Number.isSafeInteger(id) || id <= 0 || productMap.has(id)) continue;
      productMap.set(id, {
        product_id: id,
        name: String(row.name ?? 'Product'),
        price: row.price != null ? String(row.price) : undefined,
        currency: row.currency != null ? String(row.currency) : undefined,
      });
    }
  }
  const assistantServices = assistantPayload?.services;
  if (Array.isArray(assistantServices)) {
    for (const row of assistantServices as Array<Record<string, unknown>>) {
      const id = Number(row.product_id ?? row.id);
      if (!Number.isSafeInteger(id) || id <= 0 || serviceMap.has(id)) continue;
      serviceMap.set(id, {
        product_id: id,
        name: String(row.name ?? 'Professional service'),
        price: row.price != null ? String(row.price) : undefined,
        vendor_id: Number(row.vendor_id ?? 0),
        vendor_name: String(row.vendor_name ?? 'WMPC service provider'),
        is_verified_vendor: Boolean(row.is_verified_vendor),
        product_type: String(row.product_type ?? 'SERVICE'),
      });
    }
  }

  return {
    vendors: [...vendorMap.values()].slice(0, 5),
    products: [...productMap.values()].slice(0, 5),
    services: [...serviceMap.values()].slice(0, 5),
  };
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
  const [runtimeOffline, setRuntimeOffline] = useState(false);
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
    setRuntimeOffline(false);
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

  async function authenticatedSession(): Promise<number | undefined> {
    if (sessionId) return sessionId;
    try {
      const pageContext = pageContextForPath(pathname);
      const contextType = pageContext.entityType === 'order' ? 'order_support' : ['product', 'service', 'vendor'].includes(String(pageContext.entityType)) ? 'product_discovery' : 'marketplace_assistant';
      const response = await api.post('/ai-agent/sessions', { contextType });
      const id = Number(response.data?.data?.id);
      if (id) setSessionId(id);
      return id || undefined;
    } catch { return undefined; }
  }

  async function send(preset?: string) {
    const text = (preset ?? draft).trim();
    if (!text || busy) return;
    setDraft(''); setBusy(true); setMessages(current => [...current, { role: 'user', text }]);
    const pageMatches = discoverPages(text, authenticated);
    const discoveryIntent = /where|find|open|go|page|how do i|how can i|does wmpc have|manage|want to|looking for|track|sell|password/i.test(text);
    const explicitPageNavigation = isExplicitPageNavigationRequest(text);
    const marketplaceSearchIntent = isMarketplaceSearchRequest(text);
    // A product/vendor/service search is a request for results, not a request
    // to be sent to a generic search page. Only an explicit page/navigation
    // question may take the page-discovery shortcut in that case.
    const answerWithPage = discoveryIntent && (!marketplaceSearchIntent || explicitPageNavigation);
    if (answerWithPage && pageMatches.length) {
      const first = pageMatches[0];
      const prefix = !authenticated && /order|wallet|account|return|delivery|track/i.test(text)
        ? 'Sign in first to access your private account information. After signing in, '
        : '';
      const reply = `${prefix}${first.description}${pageMatches.length > 1 ? ' Other relevant pages are also listed below.' : ''}`;
      setMessages(current => [...current, { role: 'agent', text: reply, pages: pageMatches }]);
      setBusy(false);
      return;
    }
    const privateAccountQuery = /(?:\b(?:my|mine|our)\s+(?:order|account|wallet|payment|refund|delivery)\b|\btrack\s+(?:my\s+)?order\b|\border\s*(?:#|number|status|tracking)\b|\brefund\s+(?:status|request)\b)/i.test(text);
    if (privateAccountQuery && !authenticated) {
      setMessages(current => [...current, { role: 'agent', text: 'Please sign in to ask about a private order, payment, wallet, refund or account record. You can continue browsing public WMPC listings here.' }]);
      setBusy(false);
      return;
    }
    try {
      const assistantPromise = privateAccountQuery ? Promise.resolve(null) : api.post('/recommendations/assistant', { query: text, limit: 6 }).then(r => r.data?.data ?? r.data).catch(() => null);
      let data: any;
      let activeSessionId: number | undefined;
      if (authenticated) {
        activeSessionId = await authenticatedSession();
        if (activeSessionId) data = (await api.post(`/ai-agent/sessions/${activeSessionId}/messages`, { message: text, context: pageContextForPath(pathname) }).catch(() => null))?.data?.data;
      }
      if (!data && privateAccountQuery) {
        setMessages(current => [...current, { role: 'agent', text: 'I could not access your authenticated account session, so I have not looked up or answered private account data. Please retry after signing in.' }]);
        return;
      }
      if (!data) {
        // Guest follow-ups need the earlier public turns (and any displayed
        // catalog results) so questions like “which one is cheaper?” resolve
        // against the correct items. Never forward an authenticated history to
        // the public, read-only endpoint.
        const history = authenticated ? [] : publicConversationHistory(messages);
        data = (await api.post('/ai-agent/public/messages', { message: text, history }).catch(() => null))?.data?.data;
      }
      const assistantData = await assistantPromise;
      const { vendors, products, services } = extractDiscoveryLinks(data, assistantData);
      const isOffline = !data || data?.runtime?.available === false;
      setRuntimeOffline(isOffline);

      let reply = data?.aiMessage?.message ?? data?.message ?? data?.response ?? 'I could not prepare a response.';
      if (isOffline && (vendors.length > 0 || products.length > 0 || services.length > 0)) {
        const parts: string[] = [];
        if (products.length > 0) parts.push(`${products.length} product${products.length === 1 ? '' : 's'}`);
        if (services.length > 0) parts.push(`${services.length} service${services.length === 1 ? '' : 's'}`);
        if (vendors.length > 0) parts.push(`${vendors.length} vendor store${vendors.length === 1 ? '' : 's'}`);
        reply = `I found ${parts.join(', ')} matching “${text}” in WMPC listings:`;
      }
      // Search results are authoritative. Do not let a generic language-model
      // answer hide or contradict the real listing results returned by WMPC.
      const groundedReply = groundedSearchReply(text, data, assistantData, { vendors, products, services });
      if (groundedReply) reply = groundedReply;
      const messageId = Number(data?.aiMessage?.id);
      const pendingApproval = authenticated && activeSessionId && messageId && data?.pendingApproval
        ? { sessionId: activeSessionId, messageId }
        : undefined;
      setMessages(current => [...current, { role: 'agent', text: String(reply), vendors, products, services, pendingApproval }]);
    } catch {
      setRuntimeOffline(true);
      setMessages(current => [...current, { role: 'agent', text: 'The local WMPC Agent is temporarily unavailable. Please use Customer Care or try again shortly.' }]);
    } finally { setBusy(false); }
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

  return <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-[100] sm:right-6 lg:bottom-6 lg:right-6">
    {open && <section className="mb-3 flex h-[min(620px,75vh)] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#A8B0BA] bg-white shadow-2xl lg:mb-4 lg:max-h-[calc(100dvh-7rem)]" role="dialog" aria-label="WMPC AI Agent chat">
      <header className="flex items-center justify-between border-b border-[#A8B0BA] wmpc-metallic-silver p-4 text-[#131A22]">
        <div className="flex items-center gap-3"><Image src="/brand/wmpc-ai-agent.png" alt="WMPC AI Agent" width={44} height={44} className="rounded-full border-2 border-white shadow-sm" priority/><div><strong className="block text-sm font-bold text-[#131A22]">WMPC AI Agent</strong><span className="text-[10px] font-medium text-[#232F3E]">Private local intelligence · inside WMPC</span></div></div>
        <button onClick={() => setOpen(false)} aria-label="Close AI Agent" className="rounded-full p-2 text-[#131A22] transition-colors hover:bg-black/10">✕</button>
      </header>
      {runtimeOffline && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[10px] text-amber-900">Local model currently unavailable. No request was sent to an external AI provider.</p>}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        {messages.map((message, index) => (
          <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${message.role === 'user' ? 'rounded-br-sm bg-[#232F3E] text-white' : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'}`}>
              <p>{message.text}</p>
              {message.pendingApproval && (
                <button type="button" onClick={() => void confirmPreparedAction(message.pendingApproval!)} disabled={busy || !authenticated} className="mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-[11px] font-bold text-white disabled:opacity-50">Confirm this action</button>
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
                    <Link key={service.product_id} href={`/services/${service.product_id}`} onClick={() => setOpen(false)} className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100">
                      <span className="min-w-0 truncate">🛠️ {service.name} · {service.vendor_name}{service.is_verified_vendor ? ' · ✓ Verified' : ''}</span>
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
                      key={p.product_id}
                      href={`/products/${p.product_id}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:border-slate-400 hover:bg-slate-100"
                    >
                      <span className="truncate">🛍️ {p.name}</span>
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
      <form onSubmit={event => { event.preventDefault(); void send(); }} className="border-t border-slate-200 bg-white p-3"><div className="flex gap-2"><input value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} placeholder="Ask WMPC about products, services, vendors or orders…" aria-label="Message WMPC AI Agent" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#232F3E]"/><button disabled={busy || !draft.trim()} className="rounded-xl border border-[#9CA3AF] wmpc-metallic-silver px-4 text-sm font-bold text-[#131A22] transition hover:brightness-95 disabled:opacity-40">Send</button></div>{!authenticated && <p className="mt-2 text-[9px] text-slate-600">Public help only. <Link href="/login" className="font-bold text-[#131A22] underline">Sign in</Link> for order and account help.</p>}</form>
    </section>}
    <button
      type="button"
      onClick={() => setOpen(value => !value)}
      aria-label={open ? 'Close WMPC AI Agent' : 'Open WMPC AI Agent'}
      aria-expanded={open}
      aria-haspopup="dialog"
      title="Ask WMPC AI"
      data-wmpc-chat-launcher=""
      className={`ml-auto ${showMobileBottomNavigation(pathname) ? 'hidden md:flex' : 'flex'} items-center gap-2 rounded-full border border-[#9CA3AF] wmpc-metallic-silver p-2.5 pr-4 text-[#131A22] shadow-xl shadow-slate-900/20 transition hover:scale-105 hover:brightness-105 md:h-16 md:w-16 md:items-center md:justify-center md:gap-0 md:rounded-full md:border-[3px] md:border-white md:p-0 md:shadow-[0_10px_25px_-5px_rgba(15,23,42,0.45),0_8px_16px_-8px_rgba(15,23,42,0.35)] md:ring-1 md:ring-slate-900/10 md:hover:scale-[1.06] md:focus-visible:outline-none md:focus-visible:ring-4 md:focus-visible:ring-primary-500/60 md:focus-visible:ring-offset-2`}
    >
      <Image
        src="/brand/wmpc-ai-agent.png"
        alt=""
        width={42}
        height={42}
        priority
        className="rounded-full border border-white/80 md:h-full md:w-full md:border-0"
      />
      <span className="text-xs font-bold text-[#131A22] md:hidden">Ask WMPC AI</span>
    </button>
  </div>;
}
