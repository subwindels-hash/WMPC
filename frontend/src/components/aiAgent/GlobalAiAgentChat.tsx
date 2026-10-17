'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';

type ChatMessage = { role: 'user' | 'agent'; text: string };

const STARTERS = ['What can I do on WMPC?', 'Help me find products', 'How do I become a vendor?'];

/** Website-wide entry point to WMPC's private local Agent runtime. */
export default function GlobalAiAgentChat() {
  const authenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<number>();
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'agent', text: 'Hello! I’m the native WMPC AI Agent. How can I help you use WINDELS Marketplace Community?' }]);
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
    try {
      let data: any;
      if (authenticated) {
        const id = await authenticatedSession();
        if (id) data = (await api.post(`/ai-agent/sessions/${id}/messages`, { message: text })).data?.data;
      }
      if (!data) data = (await api.post('/ai-agent/public/messages', { message: text })).data?.data;
      const reply = data?.aiMessage?.message ?? data?.message ?? data?.response ?? 'I could not prepare a response.';
      setRuntimeOffline(data?.runtime?.available === false);
      setMessages(current => [...current, { role: 'agent', text: String(reply) }]);
    } catch {
      setRuntimeOffline(true);
      setMessages(current => [...current, { role: 'agent', text: 'The local WMPC Agent is temporarily unavailable. Please use Customer Care or try again shortly.' }]);
    } finally { setBusy(false); }
  }

  return <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-[100] sm:right-6 lg:bottom-1">
    {open && <section className="mb-3 flex h-[min(620px,75vh)] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-primary-200 bg-white shadow-2xl" role="dialog" aria-label="WMPC AI Agent chat">
      <header className="flex items-center justify-between bg-gradient-to-r from-primary-800 to-primary-700 p-4 text-white">
        <div className="flex items-center gap-3"><Image src="/brand/wmpc-ai-agent.png" alt="WMPC AI Agent" width={44} height={44} className="rounded-full border-2 border-white/70" priority/><div><strong className="block text-sm">WMPC AI Agent</strong><span className="text-[10px] text-primary-100">Private local intelligence · inside WMPC</span></div></div>
        <button onClick={() => setOpen(false)} aria-label="Close AI Agent" className="rounded-full p-2 hover:bg-white/10">✕</button>
      </header>
      {runtimeOffline && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-[10px] text-amber-900">Local model currently unavailable. No request was sent to an external AI provider.</p>}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
        {messages.map((message, index) => <div key={index} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}><p className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${message.role === 'user' ? 'rounded-br-sm bg-primary-700 text-white' : 'rounded-bl-sm border bg-white text-slate-700'}`}>{message.text}</p></div>)}
        {busy && <p className="text-xs text-primary-700">WMPC Agent is working…</p>}
        {messages.length === 1 && <div className="flex flex-wrap gap-2">{STARTERS.map(item => <button key={item} onClick={() => send(item)} className="rounded-full border border-primary-200 bg-white px-3 py-1.5 text-[10px] font-semibold text-primary-800">{item}</button>)}</div>}
      </div>
      <form onSubmit={event => { event.preventDefault(); void send(); }} className="border-t bg-white p-3"><div className="flex gap-2"><input value={draft} onChange={event => setDraft(event.target.value)} maxLength={1000} placeholder="Ask WMPC…" aria-label="Message WMPC AI Agent" className="min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-sm outline-none focus:border-primary-500"/><button disabled={busy || !draft.trim()} className="rounded-xl bg-primary-700 px-4 text-sm font-bold text-white disabled:opacity-40">Send</button></div>{!authenticated && <p className="mt-2 text-[9px] text-slate-500">Public help only. <Link href="/login" className="font-bold text-primary-700">Sign in</Link> for order and account help.</p>}</form>
    </section>}
    <button onClick={() => setOpen(value => !value)} aria-label={open ? 'Close WMPC AI Agent' : 'Open WMPC AI Agent'} className="ml-auto flex items-center gap-2 rounded-full bg-primary-800 p-2.5 pr-4 text-white shadow-xl transition hover:scale-105"><Image src="/brand/wmpc-ai-agent.png" alt="" width={42} height={42} className="rounded-full"/><span className="text-xs font-bold">Ask WMPC AI</span></button>
  </div>;
}
