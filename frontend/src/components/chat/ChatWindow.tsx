'use client';

import { useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState, AppDispatch } from '@/store';
import { fetchConversations, fetchMessages, setActiveConversation, appendMessage } from '@/store/session3Slices';
import { getSocket } from '@/lib/socket';
import { Conversation, ChatMessage } from '@/types/session3.types';
import api from '@/lib/api';

export default function ChatWindow() {
  const dispatch = useDispatch<AppDispatch>();
  const { conversations, active, messages } = useSelector((state: RootState) => state.chat);
  const currentUserId = useSelector((state: RootState) => state.auth.user?.id);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState<Record<number, boolean>>({});
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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

    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
    };
  }, [dispatch, active]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  function openConversation(conversation: Conversation) {
    dispatch(setActiveConversation(conversation));
    dispatch(fetchMessages(conversation.id) as never);
    const socket = getSocket();
    socket?.emit('conversation:join', conversation.id);
    socket?.emit('message:read', conversation.id);
  }

  function sendMessage() {
    if (!active || !text.trim()) return;
    const socket = getSocket();
    socket?.emit('message:send', { conversationId: active.id, body: text }, (res: { ok: boolean }) => {
      if (res.ok) setText('');
    });
    setText('');
  }

  function onTypingChange(typingNow: boolean) {
    if (!active) return;
    const socket = getSocket();
    if (typingNow) socket?.emit('typing:start', active.id);
    else socket?.emit('typing:stop', active.id);
  }

  async function sendFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !active) return;
    const form = new FormData();
    form.append('file', file);
    const res = await api.post('/chat/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
    const uploaded = res.data.data;
    const socket = getSocket();
    socket?.emit('message:send', {
      conversationId: active.id,
      type: file.type.startsWith('image/') ? 'IMAGE' : 'FILE',
      attachmentUrl: uploaded.url,
      attachmentName: uploaded.name,
      attachmentSize: uploaded.size,
    });
    if (fileRef.current) fileRef.current.value = '';
  }

  function otherParticipantName(conversation: Conversation): string {
    const other = conversation.participants?.find((p) => p.user_id !== currentUserId);
    const user = other?.user;
    return user ? `${user.first_name} ${user.last_name}` : conversation.title || 'Conversation';
  }

  return (
    <div className="flex h-[calc(100vh-8rem)] bg-white rounded-2xl border border-gray-200 overflow-hidden">
      {/* Conversation list */}
      <div className="w-64 border-r border-gray-100 flex flex-col">
        <div className="p-3 border-b border-gray-100 font-semibold text-sm">Messages</div>
        <div className="flex-1 overflow-y-auto">
          {conversations.map((conv) => (
            <button
              key={conv.id}
              onClick={() => openConversation(conv)}
              className={`w-full text-left p-3 border-b border-gray-50 hover:bg-gray-50 ${active?.id === conv.id ? 'bg-primary-50' : ''}`}
            >
              <div className="text-sm font-medium truncate">{otherParticipantName(conv)}</div>
              <div className="text-xs text-gray-500 truncate">{conv.messages?.[0]?.body || 'No messages yet'}</div>
            </button>
          ))}
          {conversations.length === 0 && <div className="p-4 text-sm text-gray-500">No conversations yet</div>}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 flex flex-col">
        {!active ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            Select a conversation to start chatting
          </div>
        ) : (
          <>
            <div className="p-3 border-b border-gray-100 font-medium text-sm">
              {otherParticipantName(active)}
              {typing[active.id] && <span className="ml-2 text-xs text-primary-600 animate-pulse">typing…</span>}
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-gray-50">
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
            <div className="p-3 border-t border-gray-100 flex items-center gap-2">
              <input ref={fileRef} type="file" hidden onChange={sendFile} />
              <button onClick={() => fileRef.current?.click()} className="p-2 rounded-lg hover:bg-gray-100" title="Attach file">📎</button>
              <input
                value={text}
                onChange={(e) => { setText(e.target.value); onTypingChange(true); }}
                onBlur={() => onTypingChange(false)}
                onKeyDown={(e) => { if (e.key === 'Enter') sendMessage(); if (e.key === 'Escape') onTypingChange(false); }}
                placeholder="Type a message…"
                className="flex-1 rounded-full border border-gray-300 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
              <button onClick={sendMessage} className="bg-primary-600 text-white rounded-full px-4 py-2 text-sm hover:bg-primary-700">
                Send
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
