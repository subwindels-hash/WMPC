'use client';

import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import Link from 'next/link';
import { RootState } from '@/store';
import api from '@/lib/api';
import { getSocket } from '@/lib/socket';
import toast from 'react-hot-toast';

interface ChatMsg {
  id: number;
  conversation_id: number;
  body?: string | null;
  type: string;
  created_at: string;
  sender?: { id: number; first_name?: string; last_name?: string } | null;
}

function extractMessages(payload: unknown): ChatMsg[] {
  const data = (payload as { data?: ChatMsg[] | { items?: ChatMsg[] } } | null)?.data;
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

/**
 * Session 5 (Step 43) — live stream chat panel.
 * Backend: a GROUP conversation linked 1:1 to the stream (open-join via
 * POST /livestreams/:id/chat/join). Transport: the existing socket conv
 * protocol, with REST history + a slow poll as the always-on fallback.
 */
export default function StreamChatPanel({ streamId }: { streamId: number }) {
  const user = useSelector((state: RootState) => state.auth.user);
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const joinedRef = useRef(false);

  // Join the room + load history
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    joinedRef.current = false;
    (async () => {
      try {
        const res = await api.post(`/livestreams/${streamId}/chat/join`);
        const convId = Number(res.data?.data?.conversation?.id);
        if (cancelled || !convId) return;
        setConversationId(convId);
        joinedRef.current = true;
        getSocket()?.emit('conversation:join', convId);
        const history = await api.get(`/chat/conversations/${convId}/messages`, { params: { limit: 30 } });
        if (!cancelled) setMessages(extractMessages(history.data));
      } catch (err: any) {
        if (!cancelled) {
          toast.error(err?.response?.data?.error?.message || 'Chat unavailable');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [streamId, user]);

  // Live receive + slow-poll fallback
  useEffect(() => {
    if (!conversationId || !user) return;
    const socket = getSocket();
    const onMessage = (msg: ChatMsg) => {
      if (msg?.conversation_id !== conversationId) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };
    socket?.on('message:new', onMessage);

    const poll = setInterval(async () => {
      try {
        const history = await api.get(`/chat/conversations/${conversationId}/messages`, { params: { limit: 30 } });
        setMessages((prev) => {
          const fresh = extractMessages(history.data);
          const known = new Set(fresh.map((m) => m.id));
          const mine = prev.filter((m) => !known.has(m.id));
          return [...fresh, ...mine];
        });
      } catch {
        /* poll is best-effort */
      }
    }, 12_000);

    return () => {
      socket?.off('message:new', onMessage);
      clearInterval(poll);
    };
  }, [conversationId, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length]);

  async function send() {
    const body = text.trim();
    if (!body || !conversationId || sending) return;
    setSending(true);
    setText('');
    const socket = getSocket();
    let sent = false;
    if (socket?.connected) {
      sent = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(() => resolve(false), 3000);
        socket.emit('message:send', { conversationId, body }, (res: { ok: boolean }) => {
          clearTimeout(timer);
          resolve(Boolean(res?.ok));
        });
      });
    }
    if (!sent) {
      // REST fallback (socket offline) — message lands immediately in UI and on server.
      try {
        const res = await api.post(`/chat/conversations/${conversationId}/messages`, { body });
        const msg = res.data?.data as ChatMsg | undefined;
        if (msg) setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      } catch (err: any) {
        toast.error(err?.response?.data?.error?.message || 'Message not sent');
        setText(body);
      }
    }
    setSending(false);
  }

  if (!user) {
    return (
      <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>💬 Sign in to chat live with the seller and other shoppers.</span>
        <Link
          href={`/login?redirect=/live?stream=${streamId}`}
          className="rounded-lg bg-primary-700 px-3 py-1.5 font-semibold text-white hover:bg-primary-800"
        >
          Sign in to chat
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-5 border-t border-gray-100 pt-4">
      <h3 className="font-semibold text-gray-900 mb-2">💬 Live chat</h3>
      <div className="h-56 overflow-y-auto rounded-xl bg-gray-50 p-3 space-y-2">
        {messages.length === 0 && (
          <p className="text-xs text-gray-400 text-center py-8">No messages yet — say hello 👋</p>
        )}
        {messages.map((m) => {
          const name = m.sender ? `${m.sender.first_name ?? ''} ${m.sender.last_name ?? ''}`.trim() || 'Viewer' : 'Viewer';
          const mine = m.sender?.id === user.id;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-xl px-3 py-1.5 text-sm ${mine ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200 text-gray-800'}`}>
                {!mine && <p className="text-[10px] font-semibold text-primary-600">{name}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label htmlFor={`stream-chat-input-${streamId}`} className="sr-only">
          Message the live chat
        </label>
        <input
          id={`stream-chat-input-${streamId}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={500}
          placeholder="Message the live chat…"
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}
