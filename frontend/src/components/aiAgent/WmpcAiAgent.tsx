'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { safeInternalPath } from '@/lib/safeInternalPath';

type VendorLink = { id: number; name: string; isVerified?: boolean; storeUrl: string };
type ProductLink = { id: number; name: string };
type WebsiteContentCard = {
  title: string;
  contentType: string;
  description: string;
  url: string;
  publishedAt?: string | null;
  category?: string | null;
  parentCategory?: string | null;
  subcategories?: Array<{ title: string; url: string }>;
  author?: string | null;
  navigationPath?: string | null;
  requiresAuth?: boolean;
};
type Message = {
  id?: number;
  sender: string;
  message: string;
  intent?: string;
  tools_used?: { results?: Array<{ tool: string; status: string; data?: unknown }> };
  pendingApproval?: boolean;
  vendors?: VendorLink[];
  products?: ProductLink[];
  websiteCards?: WebsiteContentCard[];
};
type Runtime = { available: boolean; provider: string; model: string; error?: string };

export function extractAgentWebsiteCards(
  toolResults?: Array<{ tool: string; status: string; data?: unknown }>,
): WebsiteContentCard[] {
  if (!Array.isArray(toolResults)) return [];
  const seen = new Set<string>();
  const cards: WebsiteContentCard[] = [];

  const pushCard = (raw: Record<string, unknown> | null | undefined, fallbackType = 'page') => {
    const url = raw && safeInternalPath(raw.url);
    if (!raw || !url) return;
    const title = String(raw.title ?? '').trim();
    if (!title) return;
    const key = `${String(raw.contentType ?? fallbackType)}:${url}:${title.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    const rawSubs = Array.isArray(raw.subcategories) ? raw.subcategories : [];
    const subcategories = rawSubs.flatMap((value) => {
      if (!value || typeof value !== 'object') return [];
      const subcategory = value as Record<string, unknown>;
      const subcategoryUrl = safeInternalPath(subcategory.url);
      return subcategoryUrl
        ? [{ title: String(subcategory.title ?? ''), url: subcategoryUrl }]
        : [];
    });
    cards.push({
      title,
      contentType: String(raw.contentType ?? fallbackType),
      description: String(raw.description ?? '').trim(),
      url,
      publishedAt: typeof raw.publishedAt === 'string' ? raw.publishedAt : null,
      category: typeof raw.category === 'string' ? raw.category : null,
      parentCategory: typeof raw.parentCategory === 'string' ? raw.parentCategory : null,
      subcategories,
      author: typeof raw.author === 'string' ? raw.author : null,
      navigationPath: typeof raw.navigationPath === 'string' ? raw.navigationPath : null,
      requiresAuth: Boolean(raw.requiresAuth),
    });
  };

  for (const res of toolResults) {
    if (res.status !== 'COMPLETED' || !res.data || typeof res.data !== 'object') continue;
    const payload = res.data as Record<string, unknown>;
    if (res.tool === 'website.discover' && Array.isArray(payload.items)) {
      for (const item of payload.items) {
        if (item && typeof item === 'object') pushCard(item as Record<string, unknown>, 'page');
      }
    } else if (res.tool === 'website.navigate') {
      if (payload.destination && typeof payload.destination === 'object') {
        const dest = payload.destination as Record<string, unknown>;
        pushCard(
          {
            ...dest,
            contentType: dest.contentType ?? 'navigation',
            navigationPath:
              typeof payload.navigationPath === 'string'
                ? payload.navigationPath
                : Array.isArray(payload.menuLocations) && payload.menuLocations.length > 0
                  ? String(payload.menuLocations[0])
                  : dest.navigationPath,
          },
          'navigation',
        );
      }
      if (Array.isArray(payload.relatedPages)) {
        for (const rel of payload.relatedPages) {
          if (rel && typeof rel === 'object') pushCard(rel as Record<string, unknown>, 'navigation');
        }
      }
      if (Array.isArray(payload.relatedItems)) {
        for (const rel of payload.relatedItems) {
          if (rel && typeof rel === 'object') pushCard(rel as Record<string, unknown>, 'navigation');
        }
      }
    }
  }
  return cards.slice(0, 6);
}

function formatWebsiteBadge(contentType: string): string {
  switch (contentType) {
    case 'post':
      return 'Blog Post';
    case 'article':
      return 'Help Article';
    case 'category':
      return 'Category';
    case 'subcategory':
      return 'Subcategory';
    case 'tag':
      return 'Topic Tag';
    case 'link':
      return 'Direct Link';
    case 'navigation':
      return 'Navigation';
    case 'forum_discussion':
      return 'Community Forum';
    case 'vendor_store':
      return 'Vendor Store';
    default:
      return 'Website Page';
  }
}

export default function WmpcAiAgent() {
  const [contextType, setContextType] = useState('marketplace_assistant');
  const [sessionId, setSessionId] = useState<number>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [runtime, setRuntime] = useState<Runtime>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { api.get('/ai-agent/runtime/health').then(r => setRuntime(r.data.data)).catch(e => setRuntime(e.response?.data?.data ?? { available: false, provider: 'LOCAL', model: 'unknown', error: 'Runtime unavailable' })); }, []);

  async function createSession() {
    setError('');
    try { const response = await api.post('/ai-agent/sessions', { contextType }); setSessionId(response.data.data.id); setMessages([]); }
    catch (e: any) { setError(e.response?.data?.error?.message ?? 'Unable to create a session'); }
  }

  async function send() {
    if (!sessionId || !input.trim() || busy) return;
    const text = input.trim(); setInput(''); setBusy(true); setError('');
    setMessages(current => [...current, { sender: 'user', message: text }]);
    try {
      const [response, assistantRes] = await Promise.all([
        api.post(`/ai-agent/sessions/${sessionId}/messages`, { message: text }),
        api.post('/recommendations/assistant', { query: text, limit: 6 }).catch(() => null),
      ]);
      const data = response.data.data;
      const assistantData = assistantRes?.data?.data ?? assistantRes?.data;
      setRuntime(data.runtime);
      const websiteCards = extractAgentWebsiteCards(data.aiMessage?.tools_used?.results);
      const isPureWebsiteIntent =
        websiteCards.length > 0 &&
        (data.aiMessage?.intent === 'website_discovery' || data.aiMessage?.intent === 'website_navigation');
      const vendors: VendorLink[] =
        !isPureWebsiteIntent && Array.isArray(assistantData?.vendors)
          ? assistantData.vendors.flatMap((v: any) => {
              const id = Number(v.vendor_id ?? v.id);
              if (!Number.isSafeInteger(id) || id <= 0) return [];
              const storeUrl = safeInternalPath(v.store_url) ?? `/stores/${id}`;
              return [{ id, name: String(v.name ?? 'WMPC Vendor'), isVerified: Boolean(v.is_verified), storeUrl }];
            })
          : [];
      const products: ProductLink[] =
        !isPureWebsiteIntent && Array.isArray(assistantData?.matches)
          ? assistantData.matches.flatMap((p: any) => {
              const id = Number(p.product_id ?? p.id);
              return Number.isSafeInteger(id) && id > 0 ? [{ id, name: String(p.name ?? 'Product') }] : [];
            })
          : [];
      setMessages(current => [
        ...current,
        { ...data.aiMessage, pendingApproval: data.pendingApproval, vendors, products, websiteCards },
      ]);
    } catch (e: any) { setError(e.response?.data?.error?.message ?? 'The Agent request failed'); }
    finally { setBusy(false); }
  }

  async function approve(message: Message) {
    if (!sessionId || !message.id) return;
    setBusy(true); setError('');
    try {
      const response = await api.post(`/ai-agent/sessions/${sessionId}/messages/${message.id}/approve`);
      setMessages(current => current.map(item => item.id === message.id ? { ...item, pendingApproval: false } : item).concat(response.data.data.message));
    } catch (e: any) { setError(e.response?.data?.error?.message ?? 'Approval failed'); }
    finally { setBusy(false); }
  }

  return <section className="wmpc-moving-gold-border overflow-hidden rounded-xl border border-[#A8B0BA] bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#A8B0BA] wmpc-metallic-silver px-5 py-4 text-[#131A22]">
      <div><h2 className="text-lg font-semibold text-[#131A22]">WMPC AI Agent</h2><p className="text-xs text-[#232F3E]">Understand → plan → retrieve → use authorized tools → monitor</p></div>
      <div className={`rounded-full px-3 py-1 text-xs font-semibold ${runtime?.available ? 'bg-emerald-100 text-emerald-900' : 'bg-white/90 text-[#131A22]'}`}>{runtime?.available ? `${runtime.provider} · ${runtime.model}` : 'Local model unavailable'}</div>
    </div>
    <div className="space-y-4 p-5">
    {runtime && !runtime.available && <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">WMPC tools remain available, but generated language responses are degraded. {runtime.error}</div>}
    <div className="flex flex-wrap gap-2">
      <select aria-label="Agent session context" value={contextType} onChange={e => setContextType(e.target.value)} className="rounded border p-2 text-sm">{['marketplace_assistant','product_discovery','order_support','content_studio','business_analytics','operations'].map(value => <option key={value}>{value}</option>)}</select>
      <button onClick={createSession} className="rounded border border-[#9CA3AF] wmpc-metallic-silver px-4 py-2 text-sm font-semibold text-[#131A22] transition hover:brightness-95">New session</button>
    </div>
    {sessionId && <>
      <div className="max-h-96 space-y-2 overflow-y-auto rounded border bg-gray-50 p-3">{messages.map((message, index) => <div key={message.id ?? index} className={`rounded p-3 text-sm ${message.sender === 'user' ? 'ml-10 bg-slate-200 text-[#131A22]' : 'mr-10 bg-white'}`}>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-gray-600">{message.sender} {message.intent && `· ${message.intent}`}</div><p>{message.message}</p>
        {(() => {
          const cards = message.websiteCards ?? extractAgentWebsiteCards(message.tools_used?.results);
          if (!cards.length) return null;
          return (
            <div data-testid="agent-website-content-cards" className="mt-2.5 grid gap-2">
              {cards.map((card, cIdx) => (
                <div
                  key={`${card.url}-${cIdx}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-800">
                      {formatWebsiteBadge(card.contentType)}
                    </span>
                    {card.publishedAt && (
                      <span className="text-[11px] text-slate-700">
                        {String(card.publishedAt).slice(0, 10)}
                      </span>
                    )}
                  </div>
                  <Link
                    href={card.url}
                    className="mt-1 block font-semibold text-blue-800 underline-offset-2 hover:underline"
                  >
                    {card.title} →
                  </Link>
                  {card.description && (
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-700">{card.description}</p>
                  )}
                  {(card.category || card.author || card.requiresAuth) && (
                    <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-slate-700">
                      {card.category && <span>Category: {card.category}</span>}
                      {card.author && <span>By {card.author}</span>}
                      {card.requiresAuth && <span>Sign-in required</span>}
                    </div>
                  )}
                  {card.navigationPath && (
                    <p className="mt-1 text-[11px] text-slate-700">📍 {card.navigationPath}</p>
                  )}
                  {card.subcategories && card.subcategories.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {card.subcategories.slice(0, 5).map((sub) => (
                        <Link
                          key={sub.url}
                          href={sub.url}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                        >
                          {sub.title}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })()}
        {message.vendors && message.vendors.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {message.vendors.map(v => (
              <Link key={v.id} href={v.storeUrl} className="rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-[#131A22] hover:bg-slate-200">
                🏪 {v.name}{v.isVerified ? ' · ✓ Verified' : ''} →
              </Link>
            ))}
          </div>
        )}
        {message.products && message.products.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {message.products.map(p => (
              <Link key={p.id} href={`/products/${p.id}`} className="rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-800 hover:bg-gray-100">
                🛍️ {p.name} →
              </Link>
            ))}
          </div>
        )}
        {message.tools_used?.results && <div className="mt-2 text-[10px] text-gray-600">{message.tools_used.results.map(result => `${result.tool}: ${result.status}`).join(' · ')}</div>}
        {message.pendingApproval && <button disabled={busy} onClick={() => approve(message)} className="mt-3 rounded bg-amber-700 px-3 py-1 text-xs font-semibold text-white">Review complete — approve action</button>}
      </div>)}</div>
      <div className="flex gap-2"><input aria-label="Message WMPC AI Agent" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Ask about pages, blog posts, policies, categories, products, vendors, or operations…" className="flex-1 rounded border p-3 text-sm"/><button disabled={busy} onClick={send} className="rounded border border-[#9CA3AF] wmpc-metallic-silver px-5 text-sm font-semibold text-[#131A22] transition hover:brightness-95 disabled:opacity-50">{busy ? 'Working…' : 'Send'}</button></div>
    </>}
    {error && <p className="text-sm text-red-700">{error}</p>}
    <p className="text-xs text-gray-600">Reads run immediately within your tenant and role. Writes and irreversible operations require explicit approval.</p>
    </div>
  </section>;
}
