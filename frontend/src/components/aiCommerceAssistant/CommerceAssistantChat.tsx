'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

interface Message {
  id: number;
  role: 'USER' | 'ASSISTANT' | 'SYSTEM';
  content: string;
  intent?: string | null;
  grounded?: boolean;
  feedback_rating?: number | null;
  created_at?: string;
}

interface Session {
  id: number;
  session_key: string;
  title: string;
  status: string;
}

const SUGGESTED_REPLIES = [
  'Where is my order?',
  'Search for wireless headphones',
  'What is your refund policy?',
  'How many loyalty points do I have?',
  'Track my package',
];

/** Minimal renderer for the assistant's plain-text replies (**bold** + newlines). */
function renderReply(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br/>');
}

/**
 * AI commerce assistant: answers are grounded in the signed-in customer's
 * verified orders, products, payments and loyalty data. Conversations are
 * private to the account and never shown to signed-out visitors.
 */
export default function CommerceAssistantChat() {
  const isAuthenticated = useIsAuthenticated();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const loadSessions = useCallback(() => {
    api
      .get('/ai-commerce-assistant/sessions')
      .then((res) => setSessions(res.data ?? []))
      .catch(() => setSessions([]));
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadSessions();
  }, [isAuthenticated, loadSessions]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  async function createSession() {
    setError('');
    try {
      const res = await api.post('/ai-commerce-assistant/sessions', { title: 'New conversation' });
      const session = res.data as Session;
      setSessions((prev) => [session, ...prev]);
      setActiveKey(session.session_key);
      setMessages([]);
    } catch {
      setError('Could not start a conversation. Are you signed in?');
    }
  }

  async function openSession(key: string) {
    setActiveKey(key);
    setError('');
    setTyping(true);
    try {
      const res = await api.get(`/ai-commerce-assistant/sessions/${key}`);
      setMessages(res.data?.messages ?? []);
    } catch {
      setMessages([]);
      setError('Could not load this conversation.');
    } finally {
      setTyping(false);
    }
  }

  async function send(text?: string) {
    const content = (text ?? input).trim();
    if (!content || !activeKey || sending) return;
    setInput('');
    setSending(true);
    setError('');
    setMessages((prev) => [...prev, { id: Date.now(), role: 'USER', content }]);
    setTyping(true);
    try {
      const res = await api.post(`/ai-commerce-assistant/sessions/${activeKey}/messages`, { content });
      const assistant = res.data?.reply ?? '';
      const messageId = res.data?.message_ids?.[1];
      setMessages((prev) => [
        ...prev,
        { id: messageId ?? Date.now(), role: 'ASSISTANT', content: assistant, intent: res.data?.intent, grounded: res.data?.grounded },
      ]);
      loadSessions();
    } catch (e: any) {
      setError(e?.response?.data?.message ?? 'Could not reach the assistant. Please try again.');
    } finally {
      setTyping(false);
      setSending(false);
    }
  }

  async function rate(messageId: number, rating: number) {
    if (!messageId) return;
    try {
      await api.post(`/ai-commerce-assistant/messages/${messageId}/feedback`, { rating });
      setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback_rating: rating } : m)));
    } catch {
      // best-effort feedback
    }
  }

  async function escalate() {
    if (!activeKey) return;
    try {
      await api.post(`/ai-commerce-assistant/sessions/${activeKey}/escalate`);
      setMessages((prev) => [
        ...prev,
        { id: Date.now(), role: 'SYSTEM', content: 'Escalated to a human agent with full conversation context.' },
      ]);
      loadSessions();
    } catch {
      setError('Could not escalate — please contact support directly.');
    }
  }

  if (!isAuthenticated) {
    return (
      <section className="rounded-2xl border border-[#A8B0BA] bg-white p-8 text-center shadow-sm">
        <span className="text-3xl" aria-hidden="true">✨</span>
        <h2 className="mt-3 text-lg font-extrabold text-slate-900">Your private shopping assistant</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">
          Sign in to ask about your orders, products, refunds and rewards. Answers are generated only from your verified
          account data — never from anyone else&apos;s.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/login?redirect=%2Fai-commerce-assistant" className="rounded-lg border border-[#9CA3AF] bg-[#C0C0C0] bg-[linear-gradient(135deg,#E5E7EB_0%,#C0C0C0_55%,#B0B6BF_100%)] px-5 py-2.5 text-xs font-bold text-[#131A22] hover:brightness-95">Sign in</Link>
          <Link href="/register" className="rounded-lg border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50">Create account</Link>
          <Link href="/help" className="rounded-lg border border-slate-300 px-5 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50">Browse help</Link>
        </div>
      </section>
    );
  }

  return (
    <div className="grid md:grid-cols-[260px_1fr] gap-4 h-[70vh]">
      {/* session list */}
      <aside className="border rounded-xl p-3 space-y-2 overflow-y-auto bg-gray-50">
        <button
          type="button"
          onClick={createSession}
          className="w-full text-sm font-semibold bg-blue-600 text-white rounded-lg py-2 hover:bg-blue-700"
        >
          + New conversation
        </button>
        {sessions.length === 0 ? (
          <p className="text-xs text-gray-400 px-2 pt-2">No conversations yet.</p>
        ) : (
          sessions.map((s) => (
            <button
              key={s.session_key}
              type="button"
              onClick={() => openSession(s.session_key)}
              className={`w-full text-left text-sm rounded-lg px-3 py-2 border ${
                activeKey === s.session_key ? 'bg-blue-50 border-blue-300' : 'bg-white border-gray-200 hover:border-blue-300'
              }`}
            >
              <span className="block truncate font-medium">{s.title}</span>
              <span className="block text-[10px] text-gray-400 uppercase">{s.status}</span>
            </button>
          ))
        )}
      </aside>

      {/* chat thread */}
      <div className="border rounded-xl flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50">
          {messages.length === 0 && !typing ? (
            <div className="text-center py-10 text-sm text-gray-500">
              <p className="font-semibold text-gray-700">WMPC Commerce Assistant</p>
              <p className="mt-1">Ask about your orders, products, refunds or loyalty — always from verified data.</p>
              <div className="flex flex-wrap justify-center gap-2 mt-4">
                {SUGGESTED_REPLIES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => send(r)}
                    className="text-xs border border-blue-200 bg-white rounded-full px-3 py-1.5 hover:bg-blue-50"
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((m) =>
                m.role === 'SYSTEM' ? (
                  <div key={m.id} className="text-center text-xs text-gray-400 italic">
                    {m.content}
                  </div>
                ) : m.role === 'ASSISTANT' ? (
                  <div key={m.id} className="max-w-[80%] bg-white border rounded-2xl rounded-tl-sm px-4 py-2.5 text-sm">
                    <div dangerouslySetInnerHTML={{ __html: renderReply(m.content) }} />
                    {m.grounded ? (
                      <span className="inline-block mt-1 text-[10px] text-emerald-600 font-medium">✓ verified data</span>
                    ) : null}
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-[10px] text-gray-400">Was this helpful?</span>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => rate(m.id, star)}
                          className={`text-xs ${m.feedback_rating && star <= m.feedback_rating ? 'text-amber-500' : 'text-gray-300'} hover:text-amber-500`}
                          aria-label={`Rate ${star}`}
                        >
                          ★
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div key={m.id} className="max-w-[80%] ml-auto bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm whitespace-pre-wrap">
                    {m.content}
                  </div>
                ),
              )}
              {typing ? (
                <div className="max-w-[80%] bg-white border rounded-2xl rounded-tl-sm px-4 py-3 text-sm flex gap-1">
                  <span className="animate-bounce">●</span>
                  <span className="animate-bounce [animation-delay:120ms]">●</span>
                  <span className="animate-bounce [animation-delay:240ms]">●</span>
                </div>
              ) : null}
            </>
          )}
          <div ref={bottomRef} />
        </div>

        {error ? <div className="px-4 py-2 text-xs text-red-600 bg-red-50 border-t">{error}</div> : null}

        <div className="border-t p-3 flex gap-2 items-center">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') send();
            }}
            placeholder={activeKey ? 'Type a message…' : 'Start or pick a conversation first'}
            disabled={!activeKey || sending}
            className="flex-1 border rounded-lg px-3 py-2 text-sm disabled:bg-gray-100"
          />
          <button
            type="button"
            onClick={() => send()}
            disabled={!activeKey || sending || !input.trim()}
            className="bg-blue-600 text-white text-sm font-semibold rounded-lg px-4 py-2 disabled:opacity-50"
          >
            Send
          </button>
          <button
            type="button"
            onClick={escalate}
            disabled={!activeKey}
            className="border text-sm rounded-lg px-3 py-2 text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            title="Escalate to a human agent"
          >
            Escalate
          </button>
        </div>
      </div>
    </div>
  );
}
