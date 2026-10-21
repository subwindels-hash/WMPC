'use client';

import Image from 'next/image';
import { discoverPages, type PageFeature } from '@/lib/pageDiscovery';
import Link from 'next/link';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import { matchSampleFoodVendors } from '@/components/food/demoFoodVendors';

type AgentVendorLink = { vendor_id: number; name: string; is_verified?: boolean; vendor_type?: string; store_url: string };
type AgentProductLink = { product_id: number; name: string; price?: string; currency?: string };
type ChatMessage = {
  role: 'user' | 'agent';
  text: string;
  vendors?: AgentVendorLink[];
  products?: AgentProductLink[];
  pages?: PageFeature[];
};

const STARTERS = ['What can I do on WMPC?', 'Help me find products', 'Find a vendor store', 'How do I become a vendor?'];

function extractDiscoveryLinks(agentPayload: any, assistantPayload: any): { vendors: AgentVendorLink[]; products: AgentProductLink[] } {
  const vendorMap = new Map<number, AgentVendorLink>();
  const productMap = new Map<number, AgentProductLink>();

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

  return {
    vendors: [...vendorMap.values()].slice(0, 5),
    products: [...productMap.values()].slice(0, 5),
  };
}

/** Website-wide entry point to WMPC's private local Agent runtime. */
export default function GlobalAiAgentChat() {
  const authenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<number>();
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'agent', text: 'Hello! I’m the native WMPC AI Agent. Ask me to find products, vendor stores, or help with WINDELS Marketplace Community.' }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [runtimeOffline, setRuntimeOffline] = useState(false);

  async function authenticatedSession(): Promise<number | undefined> {
    if (sessionId) return sessionId;
    try {
      const response = await api.post('/ai-agent/sessions', { contextType: 'marketplace_assistant' });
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
    if (discoveryIntent && pageMatches.length) {
      const first = pageMatches[0];
      const prefix = !authenticated && /order|wallet|account|return|delivery|track/i.test(text)
        ? 'Sign in first to access your private account information. After signing in, '
        : '';
      const reply = `${prefix}${first.description}${pageMatches.length > 1 ? ' Other relevant pages are also listed below.' : ''}`;
      setMessages(current => [...current, { role: 'agent', text: reply, pages: pageMatches }]);
      setBusy(false);
      return;
    }
    try {
      const assistantPromise = api.post('/recommendations/assistant', { query: text, limit: 6 }).then(r => r.data?.data ?? r.data).catch(() => null);
      let data: any;
      if (authenticated) {
        const id = await authenticatedSession();
        if (id) data = (await api.post(`/ai-agent/sessions/${id}/messages`, { message: text }).catch(() => null))?.data?.data;
      }
      if (!data) data = (await api.post('/ai-agent/public/messages', { message: text }).catch(() => null))?.data?.data;
      const assistantData = await assistantPromise;
      const { vendors: rawVendors, products } = extractDiscoveryLinks(data, assistantData);
      const sampleVendors = matchSampleFoodVendors(text);
      const seenIds = new Set(rawVendors.map((v) => v.vendor_id));
      const vendors = [...rawVendors, ...sampleVendors.filter((v) => !seenIds.has(v.vendor_id))].slice(0, 5);
      const isOffline = !data || data?.runtime?.available === false;
      setRuntimeOffline(isOffline);

      let reply = data?.aiMessage?.message ?? data?.message ?? data?.response ?? 'I could not prepare a response.';
      if (isOffline && (vendors.length > 0 || products.length > 0)) {
        const parts: string[] = [];
        if (vendors.length > 0) parts.push(`${vendors.length} vendor store${vendors.length === 1 ? '' : 's'}`);
        if (products.length > 0) parts.push(`${products.length} product${products.length === 1 ? '' : 's'}`);
        reply = `I found ${parts.join(' and ')} matching “${text}” on WMPC:`;
      }
      setMessages(current => [...current, { role: 'agent', text: String(reply), vendors, products }]);
    } catch {
      setRuntimeOffline(true);
      setMessages(current => [...current, { role: 'agent', text: 'The local WMPC Agent is temporarily unavailable. Please use Customer Care or try again shortly.' }]);
    } finally { setBusy(false); }
  }

  return <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-[100] sm:right-6 lg:bottom-1">
    {open && <section className="mb-3 flex h-[min(620px,75vh)] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-[#A8B0BA] bg-white shadow-2xl" role="dialog" aria-label="WMPC AI Agent chat">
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
      <form onSubmit={event => { event.preventDefault(); void send(); }} className="border-t border-slate-200 bg-white p-3"><div className="flex gap-2"><input value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} placeholder="Ask WMPC for products or vendors…" aria-label="Message WMPC AI Agent" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-[#232F3E]"/><button disabled={busy || !draft.trim()} className="rounded-xl border border-[#9CA3AF] wmpc-metallic-silver px-4 text-sm font-bold text-[#131A22] transition hover:brightness-95 disabled:opacity-40">Send</button></div>{!authenticated && <p className="mt-2 text-[9px] text-slate-600">Public help only. <Link href="/login" className="font-bold text-[#131A22] underline">Sign in</Link> for order and account help.</p>}</form>
    </section>}
    <button onClick={() => setOpen(value => !value)} aria-label={open ? 'Close WMPC AI Agent' : 'Open WMPC AI Agent'} className="ml-auto flex items-center gap-2 rounded-full border border-[#9CA3AF] wmpc-metallic-silver p-2.5 pr-4 text-[#131A22] shadow-xl shadow-slate-900/20 transition hover:scale-105 hover:brightness-105"><Image src="/brand/wmpc-ai-agent.png" alt="" width={42} height={42} className="rounded-full border border-white/80"/><span className="text-xs font-bold text-[#131A22]">Ask WMPC AI</span></button>
  </div>;
}
