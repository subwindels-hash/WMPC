'use client';
import { useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';

interface Msg { role: 'user' | 'assistant'; text: string; actions?: Array<{ label: string; href: string }>; emergency?: boolean }

export default function HealthAssistantPage() {
  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', text: 'Hello — I\'m the WMPC Health Assistant. I provide general health education and help you use WMPC Health. I am not a doctor: I cannot diagnose, prescribe, or replace professional care. In an emergency call your local emergency number immediately.' }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    const q = input.trim();
    if (!q || busy) return;
    setMessages((m) => [...m, { role: 'user', text: q }]);
    setInput(''); setBusy(true);
    try {
      const r = await api.post('/pharmacy/assistant', { question: q });
      const d = r.data?.data ?? {};
      setMessages((m) => [...m, { role: 'assistant', text: `${d.answer ?? ''}\n\n${d.disclaimer ?? ''}`, actions: d.actions, emergency: d.category === 'EMERGENCY' }]);
    } catch (e) {
      const err = e as { response?: { status?: number; data?: { error?: { message?: string } } } };
      setMessages((m) => [...m, { role: 'assistant', text: err?.response?.status === 401 ? 'Please sign in to use the Health Assistant, so your questions stay attached to your private account.' : err?.response?.data?.error?.message ?? 'The assistant is unavailable right now. For urgent symptoms, seek care immediately.' }]);
    } finally { setBusy(false); }
  }

  return (
    <PublicFeaturePage path="/health/assistant" eyebrow="WMPC Health · Assistant" title="WMPC Health Assistant" description="General health education and navigation help — never diagnosis, prescribing, or a substitute for professional medical care.">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="max-h-[480px] space-y-3 overflow-y-auto pr-1" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`max-w-[85%] whitespace-pre-wrap rounded-2xl p-3 text-xs leading-5 ${m.role === 'user' ? 'ml-auto bg-primary-700 text-white' : m.emergency ? 'border border-red-300 bg-red-50 text-red-900' : 'bg-slate-100 text-slate-800'}`}>
              {m.text}
              {m.actions && <span className="mt-2 flex flex-wrap gap-2">{m.actions.map((a) => <Link key={a.href} href={a.href} className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-primary-700 ring-1 ring-slate-300">{a.label}</Link>)}</span>}
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <input value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Ask about a health term, medicines, booking, providers…" className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs" aria-label="Ask the Health Assistant" />
          <button type="button" onClick={send} disabled={busy} className="rounded-lg bg-primary-700 px-5 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">{busy ? '…' : 'Send'}</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {['What is hypertension?', 'How do I upload my prescription?', 'Book a doctor appointment', 'Explain antibiotics'].map((q) => (
            <button key={q} type="button" onClick={() => setInput(q)} className="rounded-full bg-slate-100 px-3 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-200">{q}</button>
          ))}
        </div>
      </section>
    </PublicFeaturePage>
  );
}
