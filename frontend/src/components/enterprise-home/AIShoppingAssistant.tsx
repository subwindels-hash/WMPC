'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';

interface ChatMessage { sender: 'user' | 'ai'; text: string }

const GUEST_PROMPTS: Array<{ label: string; href: string }> = [
  { label: 'Phones under ₦500,000', href: '/search?q=phones&maxPrice=500000' },
  { label: 'Laptops for video editing', href: '/search?q=laptop video editing' },
  { label: 'Wedding photographers near me', href: '/search?q=wedding photographer' },
  { label: 'Affordable generators', href: '/search?q=generator' },
  { label: 'Everything for a new apartment', href: '/search?q=apartment essentials' },
  { label: 'Highly rated sellers', href: '/store' },
];

export default function AIShoppingAssistant() {
  const isAuthenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || !isAuthenticated || sessionId) return;
    let cancelled = false;
    api.post('/ai-copilot/sessions', { role: 'SHOPPER', contextType: 'SHOPPING_ASSISTANT' })
      .then(res => { if (!cancelled) setSessionId(Number(res.data?.data?.id)); })
      .catch(() => { /* stay in prompt mode */ });
    return () => { cancelled = true; };
  }, [open, isAuthenticated, sessionId]);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onEscape);
    return () => document.removeEventListener('keydown', onEscape);
  }, [open]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setDraft('');
    setMessages(prev => [...prev, { sender: 'user', text: message }]);
    if (!sessionId) { window.location.href = `/search?q=${encodeURIComponent(message)}`; return; }
    setBusy(true);
    try {
      const res = await api.post(`/ai-copilot/sessions/${sessionId}/messages`, { message, sender: 'user' });
      const data = res.data?.data;
      const reply = data?.aiMessage?.message || data?.aiMessage || 'I found some options for you. Try refining your search.';
      setMessages(prev => [...prev, { sender: 'ai', text: String(reply) }]);
    } catch {
      setMessages(prev => [...prev, { sender: 'ai', text: 'I could not reach the assistant right now. Try searching the marketplace instead.' }]);
    } finally { setBusy(false); }
  }

  return (
    <>
      <button
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        aria-label="Open Ask Windels AI shopping assistant"
        className="fixed bottom-24 right-4 z-[82] flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-700 to-fuchsia-600 px-4 py-3 text-xs font-extrabold text-white shadow-2xl shadow-violet-900/30 transition hover:scale-105 sm:bottom-6 sm:right-6"
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/20">✨</span>
        <span className="hidden sm:inline">Ask Windels AI</span>
      </button>
      {open && (
        <div className="fixed bottom-40 right-3 z-[90] flex max-h-[70vh] w-[calc(100vw-1.5rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:bottom-24 sm:right-6" role="dialog" aria-modal="true" aria-label="Ask Windels AI">
          <div className="flex items-center justify-between bg-gradient-to-r from-violet-700 to-fuchsia-600 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">✨</span>
              <div>
                <strong className="block text-sm font-extrabold">Ask Windels AI</strong>
                <span className="block text-[9px] text-violet-200">Recommendations from the real marketplace catalog</span>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close assistant" className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"><MarketplaceIcon name="close" className="h-4 w-4" /></button>
          </div>
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.length === 0 && (
              <div className="space-y-2">
                <p className="text-center text-[10px] text-slate-400">Try asking something like…</p>
                {GUEST_PROMPTS.slice(0, 4).map(prompt => (
                  <button key={prompt.label} onClick={() => send(prompt.label)} className="block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left text-xs font-semibold text-slate-700 transition hover:border-violet-300 hover:text-violet-700">
                    “{prompt.label}”
                  </button>
                ))}
              </div>
            )}
            {messages.map((message, index) => (
              <div key={index} className={`flex ${message.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <span className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${message.sender === 'user' ? 'rounded-br-md bg-violet-700 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-700'}`}>{message.text}</span>
              </div>
            ))}
            {busy && <div className="flex justify-start"><span className="flex items-center gap-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500"><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-500" /><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-500 [animation-delay:120ms]" /><span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-500 [animation-delay:240ms]" /></span></div>}
          </div>
          <form onSubmit={event => { event.preventDefault(); send(draft); }} className="flex items-center gap-2 border-t border-slate-200 bg-white p-3">
            <input value={draft} onChange={event => setDraft(event.target.value)} placeholder={isAuthenticated ? 'Ask about products, budgets, comparisons…' : 'Ask a question…'} aria-label="Message Windels AI" className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs outline-none focus:border-violet-500" />
            <button type="submit" disabled={busy || !draft.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-700 text-white transition hover:bg-violet-800 disabled:bg-slate-200" aria-label="Send"><MarketplaceIcon name="arrowRight" className="h-4 w-4" /></button>
          </form>
          {!isAuthenticated && (
            <p className="border-t border-slate-100 bg-white px-4 py-2 text-center text-[9px] text-slate-400">
              Guests get instant search suggestions. <Link href="/login" className="font-bold text-violet-700 hover:underline">Sign in</Link> for a personal assistant.
            </p>
          )}
        </div>
      )}
    </>
  );
}
