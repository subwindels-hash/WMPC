'use client';

import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '@/store';
import { fetchConversations, fetchMessages, setActiveConversation, appendMessage } from '@/store/session3Slices';
import { getSocket } from '@/lib/socket';
import { Conversation, ChatMessage } from '@/types/session3.types';
import api from '@/lib/api';
import { trackGoogleAdsEvent } from '@/lib/googleAds/tag';

export default function ChatWindow({ recipientId }: { recipientId?: number | null } = {}) {
  const dispatch = useDispatch<AppDispatch>();
  const { conversations, active, messages, loading, error, messagesLoading, messagesError } = useSelector((state: RootState) => state.chat);
  const currentUserId = useSelector((state: RootState) => state.auth.user?.id);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const text = active ? drafts[active.id] || '' : '';
  const activeId = useRef(active?.id);
  activeId.current = active?.id;
  const sendLock = useRef(false);
  const [sending, setSending] = useState(false);
  const [attachment, setAttachment] = useState<{ id: number; file: File } | null>(null);
  const [sendError, setSendError] = useState<{ id: number; message: string } | null>(null);
  const [typing, setTyping] = useState<Record<number, boolean>>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [recipient, setRecipient] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [inquiryError, setInquiryError] = useState('');
  useEffect(() => { const id = recipientId === undefined ? Number(new URLSearchParams(window.location.search).get('recipientId')) : recipientId; setRecipient(typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null); setInquiryError(''); }, [recipientId]);
  async function startInquiry() {
    if (!recipient || starting) return;
    const requestedRecipient = recipient;
    setStarting(true); setInquiryError('');
    try { const res = await api.post('/chat/conversations/direct', { userId: recipient }); if (!res.data?.data?.id) throw new Error('Invalid conversation response'); trackGoogleAdsEvent('contact', { inquiry_type: 'vendor_conversation' }); openConversation(res.data.data); dispatch(fetchConversations()); setRecipient(current => current === requestedRecipient ? null : current); }
    catch { setInquiryError('Could not open the supplier conversation. Please try again.'); }
    finally { setStarting(false); }
  }


  useEffect(() => {
    dispatch(fetchConversations() as never);
  }, [dispatch]);

  // Socket events
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;

    const onMessage = (msg: ChatMessage) => {
      if (active && msg.conversation_id === active.id) {
        dispatch(appendMessage(msg));
      }
      dispatch(fetchConversations() as never);
    };
    const onTyping = (data: { conversationId: number; userId: number; typing: boolean }) => {
      setTyping((prev) => ({ ...prev, [data.conversationId]: data.typing }));
    };

    const onConnect = () => {
      dispatch(fetchConversations() as never);
      if (activeId.current) {
        socket.emit('conversation:join', activeId.current);
        socket.emit('message:read', activeId.current);
        dispatch(fetchMessages(activeId.current));
      }
    };
    const onDurableEvent = (event: CustomEvent<{ eventType?: string; entityId?: number | null }>) => {
      if (!event.detail?.eventType?.startsWith('message.')) return;
      dispatch(fetchConversations() as never);
      if (!activeId.current || event.detail.entityId === activeId.current) {
        if (activeId.current) dispatch(fetchMessages(activeId.current));
      }
    };

    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    socket.on('connect', onConnect);
    window.addEventListener('wmpc:realtime', onDurableEvent as EventListener);
    if (socket.connected) onConnect();
    return () => {
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
      socket.off('connect', onConnect);
      window.removeEventListener('wmpc:realtime', onDurableEvent as EventListener);
    };
  }, [dispatch, active]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [messages.length]);

  const currentConversationId = active?.id;
  useEffect(() => {
    if (!currentConversationId) return;
    dispatch(fetchMessages(currentConversationId));
    const socket = getSocket();
    socket?.emit('conversation:join', currentConversationId);
    socket?.emit('message:read', currentConversationId);
  }, [dispatch, currentConversationId]);

  function openConversation(conversation: Conversation) {
    dispatch(setActiveConversation(conversation));
  }

  async function deliver(payload: { conversationId: number; body?: string; type?: string; attachmentUrl?: string; attachmentName?: string; attachmentSize?: number }) {
    const socket = getSocket();
    if (!socket?.connected) throw new Error('Messaging is disconnected. Your draft or selected file has been kept. Reconnect before sending.');
    const message = await new Promise<ChatMessage | undefined>((resolve, reject) => {
      socket.timeout(10000).emit('message:send', payload, (timeout: Error | null, response?: { ok: boolean; message?: ChatMessage }) => {
        if (timeout) reject(new Error('Delivery was not confirmed. Check the conversation before retrying to avoid sending twice.'));
        else if (!response?.ok) reject(new Error('The message was not accepted. Your draft or selected file has been kept.'));
        else resolve(response.message);
      });
    });
    if (message && activeId.current === payload.conversationId) dispatch(appendMessage(message));
  }

  async function sendMessage() {
    if (!active || !text.trim() || sendLock.current) return;
    const conversationId = active.id; const body = text;
    sendLock.current = true; setSending(true); setSendError(null);
    try {
      await deliver({ conversationId, body });
      setDrafts(current => current[conversationId] === body ? { ...current, [conversationId]: '' } : current);
    } catch (cause) { setSendError({ id: conversationId, message: cause instanceof Error ? cause.message : 'Message delivery failed. Your draft has been kept.' }); }
    finally { sendLock.current = false; setSending(false); }
  }

  function onTypingChange(typingNow: boolean) {
    if (!active) return;
    const socket = getSocket();
    if (typingNow) socket?.emit('typing:start', active.id);
    else socket?.emit('typing:stop', active.id);
  }

  async function sendFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !active || sendLock.current) return;
    const conversationId = active.id;
    setAttachment({ id: conversationId, file });
    await sendAttachment(file, conversationId);
  }

  async function sendAttachment(file: File, conversationId: number) {
    if (sendLock.current) return;
    sendLock.current = true; setSending(true); setSendError(null);
    try {
      if (!getSocket()?.connected) throw new Error('Messaging is disconnected. Your selected file has been kept. Reconnect before sending.');
      const form = new FormData(); form.append('file', file);
      const response = await api.post('/chat/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      const uploaded = response.data?.data;
      if (!uploaded?.url) throw new Error('File upload was not confirmed. Your selected file has been kept.');
      await deliver({ conversationId, type: file.type.startsWith('image/') ? 'IMAGE' : 'FILE', attachmentUrl: uploaded.url, attachmentName: uploaded.name, attachmentSize: uploaded.size });
      setAttachment(current => current?.id === conversationId && current.file === file ? null : current);
      if (fileRef.current) fileRef.current.value = '';
    } catch (cause) { setSendError({ id: conversationId, message: cause instanceof Error ? cause.message : 'Attachment could not be sent. Your selected file has been kept.' }); }
    finally { sendLock.current = false; setSending(false); }
  }

  function otherParticipantName(conversation: Conversation): string {
    const other = conversation.participants?.find((p) => p.user_id !== currentUserId);
    const user = other?.user;
    return user ? `${user.first_name} ${user.last_name}` : conversation.title || 'Conversation';
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] min-h-[480px] min-w-0 bg-white rounded-2xl border border-gray-200 overflow-hidden">
      {/* Conversation list */}
      <div className={`${active ? 'hidden sm:flex' : 'flex'} w-36 shrink-0 sm:w-56 border-r border-gray-100 flex-col`}>
        <div className="p-3 border-b border-gray-100 font-semibold text-sm">Messages</div>
        <div className="flex-1 overflow-y-auto">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => openConversation(conv)}
              className={`w-full text-left p-3 border-b border-gray-50 hover:bg-gray-50 ${active?.id === conv.id ? 'bg-[#E5E7EB]' : ''}`}
            >
              <div className="text-sm font-medium truncate">{otherParticipantName(conv)}</div>
              <div className="text-xs text-gray-500 truncate">{conv.messages?.[0]?.body || 'No messages yet'}</div>
            </button>
          ))}
          {loading && <p role="status" className="p-3 text-xs">Loading conversations…</p>}
          {error && <div role="alert" className="p-3 text-xs text-red-800">{error}<button className="mt-2 block underline" onClick={() => dispatch(fetchConversations())}>Retry conversations</button></div>}
          {!loading && !error && conversations.length === 0 && <div className="p-4 text-sm text-gray-500">No conversations yet</div>}
        </div>
      </div>

      {/* Messages */}
      <div className="min-w-0 flex-1 flex flex-col">
        {recipient && <div className="border-b border-[#A8B0BA] bg-[#E5E7EB] p-3"><p className="mb-2 text-xs">Start a direct inquiry with the selected supplier.</p><button disabled={starting} onClick={startInquiry} className="rounded bg-orange-800 px-3 py-2 text-xs font-semibold text-white">{starting ? 'Opening…' : 'Start supplier inquiry'}</button>{inquiryError && <p role="alert" className="mt-2 text-xs text-red-700">{inquiryError}</p>}</div>}
        {!active ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            Select a conversation to start chatting
          </div>
        ) : (
          <>
            <div className="p-3 border-b border-gray-100 font-medium text-sm">
              <button className="mr-2 text-xs text-orange-800 sm:hidden" onClick={() => dispatch(setActiveConversation(null))}>← Conversations</button>{otherParticipantName(active)}
              {typing[active.id] && <span className="ml-2 text-xs text-primary-600 animate-pulse">typing…</span>}
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-50">
              {messagesLoading && <p role="status" className="text-xs">Loading messages…</p>}
              {messagesError && <div role="alert" className="text-xs text-red-800">{messagesError}<button className="ml-2 underline" onClick={() => dispatch(fetchMessages(active.id))}>Retry messages</button></div>}
              {messages.map((msg) => {
                const isOwn = msg.sender_id === currentUserId;
                return (
                  <div key={msg.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm ${isOwn ? 'bg-primary-600 text-white' : 'bg-white border border-gray-200'}`}>
                      {msg.type === 'IMAGE' && msg.attachment_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={msg.attachment_url} alt="attachment" className="rounded-lg max-h-48 mb-1" />
                      )}
                      {msg.type === 'FILE' && msg.attachment_url && (
                        <a href={msg.attachment_url} target="_blank" rel="noreferrer" className="underline">📎 {msg.attachment_name || 'File'}</a>
                      )}
                      {msg.body && <div>{msg.body}</div>}
                      <div className={`text-[10px] mt-0.5 ${isOwn ? 'text-primary-100' : 'text-gray-400'}`}>
                        {new Date(msg.created_at).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>
            {sendError?.id === active.id && <p role="alert" className="px-3 py-2 text-xs text-red-800">{sendError.message}{attachment?.id === active.id && <button disabled={sending} className="ml-2 underline" onClick={() => void sendAttachment(attachment.file, attachment.id)}>Retry attachment</button>}</p>}
            <div className="p-3 border-t border-gray-100 flex items-center gap-2">
              <input ref={fileRef} aria-label="Message attachment" type="file" disabled={sending} hidden onChange={sendFile} />
              <button disabled={sending} onClick={() => fileRef.current?.click()} className="p-2 rounded-lg hover:bg-gray-100" aria-label="Attach file" title="Attach file">📎</button>
              <input
                value={text}
                onChange={(event) => { const value = event.target.value; setDrafts(current => ({ ...current, [active.id]: value })); onTypingChange(true); }}
                onBlur={() => onTypingChange(false)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void sendMessage(); } if (e.key === 'Escape') onTypingChange(false); }}
                aria-label="Message to supplier" placeholder="Type a message…"
                className="min-w-0 flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              <button disabled={sending || !text.trim()} onClick={sendMessage} className="bg-primary-600 text-white rounded-full px-4 py-2 text-sm hover:bg-primary-700">
                {sending ? 'Sending…' : 'Send'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
