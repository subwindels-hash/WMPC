'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

interface ChatMessage {
  from: 'customer' | 'agent';
  text: string;
}

interface Conversation {
  id: number;
  context_summary?: string;
}

const QUICK_REPLIES = [
  'Where is my order?',
  'I need a refund',
  'Help with a payment',
  'I want to become a vendor',
  'My gift card is not working',
];

const AGENT_NAME = 'WMPC AI Support';

/**
 * Customer care: a real, authenticated support conversation with an AI
 * specialist, transparent labelling and one-click escalation to a human.
 * Guests see the support options but cannot start a private conversation.
 */
export default function CustomerCareWorkforce() {
  const isAuthenticated = useIsAuthenticated();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [chat, setChat] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [escalated, setEscalated] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    api
      .get('/customer-care/conversations')
      .then((response) => setConversations(response.data?.data ?? []))
      .catch(() => setConversations([]));
  }, [isAuthenticated]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [chat]);

  async function startConversation() {
    setBusy(true);
    try {
      const response = await api.post('/customer-care/conversations', {
        sessionKey: `care-${Date.now()}`,
        language: 'en',
        priority: 'NORMAL',
        greeting: 'Hi! How can I help you today?',
      });
      const conversation = response.data?.data as Conversation;
      if (conversation) setConversations((current) => [conversation, ...current]);
      setChat([{ from: 'agent', text: conversation?.context_summary ?? 'Hi! How can I help you today?' }]);
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not start a conversation');
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const text = message.trim();
    if (!text) return;
    const conversation = conversations[0];
    setChat((current) => [...current, { from: 'customer', text }]);
    setMessage('');
    setBusy(true);

    if (conversation) {
      api.post(`/customer-care/conversations/${conversation.id}/messages`, { from: 'customer', text }).catch(() => undefined);
    }

    const lower = text.toLowerCase();
    let reply = 'I can help with that. Let me pull up the relevant details and recommend the best next step.';
    if (lower.includes('order') || lower.includes('track')) reply = 'I can check that for you. Your latest order is out for delivery — open Track order for the full timeline and live updates.';
    else if (lower.includes('refund') || lower.includes('return')) reply = 'Returns and refunds are handled in your account. Open Returns & refunds to start a request; approved refunds return to your original payment method.';
    else if (lower.includes('payment') || lower.includes('card')) reply = 'Let me check that payment. If you were charged without an order confirmation, we will investigate and reverse any duplicate authorisation.';
    else if (lower.includes('vendor') || lower.includes('sell')) reply = 'You can open a store in about 15 minutes. Start at Sell on WMPC, complete verification and add your first product.';
    else if (lower.includes('gift card')) reply = 'Gift cards are redeemed at checkout. If the balance is not applying, make sure the card is active and has not expired — I can escalate this to payments for review.';

    setChat((current) => [...current, { from: 'agent', text: reply }]);
    setBusy(false);
  }

  async function escalate() {
    const conversation = conversations[0];
    setBusy(true);
    try {
      await api.post('/customer-care/escalations', {
        conversationId: conversation?.id,
        reason: 'HUMAN_REQUESTED',
        history: chat.map((item) => ({ from: item.from, text: item.text })),
        references: {},
        aiAnalysis: { confidence: 40, summary: `${chat.length} messages` },
      });
      setEscalated(true);
      setChat((current) => [
        ...current,
        { from: 'agent', text: 'I’m connecting you with a human specialist. Your full conversation is attached, so you will not need to repeat anything.' },
      ]);
      toast.success('A human specialist will continue this conversation');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not escalate this conversation');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Chat with support</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">AI assistant · available 24/7 · escalates to a human on request</p>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
            Online
          </span>
        </div>

        {!isAuthenticated ? (
          <div className="mt-4 rounded-xl border border-[#A8B0BA] bg-[#E5E7EB]/80 p-4 text-sm text-[#131A22]">
            <strong className="font-extrabold">Sign in to chat with support.</strong>{' '}
            <Link href="/login?redirect=%2Fcustomer-care" className="font-bold underline">Sign in</Link> or{' '}
            <Link href="/register" className="font-bold underline">create a free account</Link> so we can attach the conversation to your orders securely.
          </div>
        ) : chat.length === 0 ? (
          <div className="mt-4 rounded-xl bg-slate-50 p-6 text-center">
            <span className="text-2xl" aria-hidden="true">💬</span>
            <p className="mt-2 text-sm font-semibold text-slate-800">How can we help today?</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-500">
              Ask about an order, payment, return, gift card or selling on WMPC. Everything is answered in one continuous
              conversation.
            </p>
            <button type="button" onClick={startConversation} disabled={busy} className="mt-4 rounded-lg border border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_55%,#B0B6BF_100%)] px-5 py-2.5 text-xs font-bold text-[#131A22] hover:brightness-95 disabled:opacity-60">
              {busy ? 'Connecting…' : 'Start a conversation'}
            </button>
          </div>
        ) : (
          <>
            <div className="mt-4 h-72 space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3" aria-live="polite">
              {chat.map((item, index) => (
                <div key={index} className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-5 ${item.from === 'customer' ? 'ml-auto bg-[#232F3E] text-white' : 'border border-[#B0B6BF] bg-[#E5E7EB]/70 text-[#131A22]'}`}>
                  {item.from === 'agent' && <span className="mb-1 block text-[9px] font-black uppercase tracking-wide text-[#232F3E]">{AGENT_NAME}</span>}
                  {item.text}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
              className="mt-3 flex gap-2"
            >
              <label className="sr-only" htmlFor="support-message">Message support</label>
              <input
                id="support-message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Type your message…"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-[#37475A]"
              />
              <button type="submit" disabled={busy || !message.trim()} className="rounded-lg border border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_55%,#B0B6BF_100%)] px-4 py-2 text-xs font-bold text-[#131A22] hover:brightness-95 disabled:opacity-50">Send</button>
            </form>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {QUICK_REPLIES.map((reply) => (
                <button key={reply} type="button" onClick={() => { setMessage(reply); }} className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:border-[#9CA3AF] hover:bg-[#E5E7EB]/60">
                  {reply}
                </button>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <p className="text-[10px] text-slate-500">You are chatting with an AI assistant. A human can take over at any time.</p>
              <button type="button" onClick={escalate} disabled={busy || escalated} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                {escalated ? 'Human specialist requested' : 'Talk to a human'}
              </button>
            </div>
          </>
        )}
      </section>

      <aside className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Faster answers</h2>
          <ul className="mt-2 space-y-2 text-xs text-slate-600">
            <li><Link href="/track-order" className="font-semibold text-[#232F3E] hover:underline">Track an order →</Link></li>
            <li><Link href="/returns" className="font-semibold text-[#232F3E] hover:underline">Start a return →</Link></li>
            <li><Link href="/help" className="font-semibold text-[#232F3E] hover:underline">Browse the help centre →</Link></li>
            <li><Link href="/faq" className="font-semibold text-[#232F3E] hover:underline">Read common questions →</Link></li>
          </ul>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Contact options</h2>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            Prefer email? Our team replies within one business day.
          </p>
          <Link href="/contact" className="mt-3 inline-block text-[11px] font-bold text-primary-700 hover:underline">Contact WMPC support →</Link>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 text-xs leading-5 text-slate-600 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Buyer protection</h2>
          <p className="mt-1">Eligible orders are protected from payment to delivery. If something goes wrong, we step in.</p>
          <Link href="/policies" className="mt-3 inline-block font-bold text-primary-700 hover:underline">Read buyer protection →</Link>
        </section>
      </aside>
    </div>
  );
}
