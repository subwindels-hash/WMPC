'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import api from '@/lib/api';

interface Message {
  id: number;
  role: string;
  content: string;
  metadata?: { intent?: string; confidence?: number; generated?: boolean };
  created_at: string;
}

interface Session {
  id: number;
  session_key: string;
  role: string;
  context_type: string;
  status: string;
  messages: Message[];
  created_at: string;
}

interface IntentConfig {
  label: string;
  contextType: string;
  placeholder: string;
}

const INTENT_CONFIGS: Record<string, IntentConfig> = {
  shopping_assistant: { label: '🛍️ Shopping Assistant', contextType: 'shopping_assistant', placeholder: 'Ask me about products, recommendations, or anything shopping related...' },
  product_discovery: { label: '🔍 Product Discovery', contextType: 'product_discovery', placeholder: 'Search or describe what you\'re looking for...' },
  order_support: { label: '📦 Order Support', contextType: 'order_support', placeholder: 'Ask about your order status, returns, or delivery...' },
  gift_finder: { label: '🎁 Gift Finder', contextType: 'gift_finder', placeholder: 'Tell me about the recipient and occasion...' },
};

const QUICK_ACTIONS = [
  { label: 'Find products', message: 'I need help finding products' },
  { label: 'Track order', message: 'Where is my order?' },
  { label: 'Compare items', message: 'Help me compare products' },
  { label: 'Gift ideas', message: 'I need gift ideas' },
  { label: 'Return help', message: 'I want to return something' },
  { label: 'Check cart', message: 'Show my cart' },
];

function formatTimestamp(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
}

export default function AiCommerceAssistantChat({ initialContextType }: { initialContextType?: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [contextType, setContextType] = useState(initialContextType || 'shopping_assistant');
  const [loading, setLoading] = useState(false);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [feedback, setFeedback] = useState<Record<number, number>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);

  // Load sessions list
  const loadSessions = useCallback(async () => {
    try {
      const res = await api.get('/ai-commerce-assistant/sessions?limit=20');
      setSessions(res.data.data?.items || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadSessions(); }, [loadSessions]);

  // Create a new session
  const createSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.post('/ai-commerce-assistant/sessions', {
        contextType,
        metadata: { channel: 'web' },
      });
      const newSession = res.data.data;
      setSession(newSession);
      setMessages(newSession.messages || []);
      await loadSessions();
    } catch (err) {
      console.error('Failed to create session', err);
    } finally {
      setLoading(false);
    }
  }, [contextType, loadSessions]);

  // Load an existing session
  const loadSession = useCallback(async (sessionId: number) => {
    setLoading(true);
    try {
      const res = await api.get(`/ai-commerce-assistant/sessions/${sessionId}`);
      const s = res.data.data;
      setSession(s);
      setMessages(s.messages || []);
      setShowHistory(false);
    } catch (err) {
      console.error('Failed to load session', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Send a message
  const sendMessage = useCallback(async (text?: string) => {
    const message = text || input;
    if (!message.trim() || !session) return;

    const userMsg: Message = {
      id: Date.now(),
      role: 'USER',
      content: message,
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.post(`/ai-commerce-assistant/sessions/${session.id}/messages`, {
        message,
      });
      const data = res.data.data;
      if (data.assistantMessage) {
        setMessages(prev => [...prev, data.assistantMessage]);
      }
    } catch (err) {
      console.error('Failed to send message', err);
      setMessages(prev => [...prev, {
        id: Date.now() + 1,
        role: 'ASSISTANT',
        content: 'I apologize, but I encountered an error processing your request. Please try again.',
        metadata: { intent: 'error' },
        created_at: new Date().toISOString(),
      }]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }, [input, session]);

  // Quick action click
  const handleQuickAction = useCallback((msg: string) => {
    if (!session) {
      createSession().then(() => {
        setTimeout(() => sendMessage(msg), 500);
      });
    } else {
      sendMessage(msg);
    }
  }, [session, createSession, sendMessage]);

  // Submit feedback
  const handleFeedback = useCallback(async (messageId: number, rating: number) => {
    setFeedback(prev => ({ ...prev, [messageId]: rating }));
    if (!session) return;
    try {
      await api.post(`/ai-commerce-assistant/sessions/${session.id}/feedback`, {
        messageId,
        rating,
      });
    } catch { /* ignore */ }
  }, [session]);

  // Key press handler
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }, [sendMessage]);

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      {/* Sidebar - Sessions */}
      <div className="w-64 flex-shrink-0 border rounded-lg bg-white overflow-hidden">
        <div className="p-3 border-b bg-gray-50">
          <div className="flex gap-2">
            <select
              className="flex-1 border rounded p-1 text-xs"
              value={contextType}
              onChange={(e) => { setContextType(e.target.value); setSession(null); setMessages([]); }}
            >
              {Object.entries(INTENT_CONFIGS).map(([key, cfg]) => (
                <option key={key} value={key}>{cfg.label}</option>
              ))}
            </select>
            <button
              onClick={createSession}
              disabled={loading}
              className="text-xs bg-black text-white px-3 py-1 rounded hover:bg-gray-800 disabled:opacity-50 whitespace-nowrap"
            >
              + New
            </button>
          </div>
        </div>
        <div className="overflow-y-auto h-full">
          <button
            onClick={() => setShowHistory(!showHistory)}
            className="w-full text-left px-3 py-2 text-xs font-medium text-gray-600 hover:bg-gray-50 border-b"
          >
            {showHistory ? '▾ Hide History' : '▾ Session History'}
          </button>
          {showHistory && sessions.map((s) => (
            <button
              key={s.id}
              onClick={() => loadSession(s.id)}
              className={`w-full text-left px-3 py-2 text-xs border-b hover:bg-gray-50 ${s.id === session?.id ? 'bg-blue-50 font-medium' : ''}`}
            >
              <div className="font-medium truncate">{INTENT_CONFIGS[s.context_type]?.label || s.context_type}</div>
              <div className="text-[10px] text-gray-400">{new Date(s.created_at).toLocaleDateString()}</div>
              <div className="text-[10px] text-gray-500">{s.status}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col border rounded-lg bg-white overflow-hidden">
        {/* Chat header */}
        {session && (
          <div className="p-3 border-b bg-gray-50 flex items-center justify-between">
            <div>
              <span className="font-semibold text-sm">
                {INTENT_CONFIGS[session.context_type]?.label || session.context_type}
              </span>
              <span className="ml-2 text-xs text-gray-500">
                Session #{session.id} · {session.status}
              </span>
            </div>
            <button
              onClick={async () => {
                try {
                  await api.patch(`/ai-commerce-assistant/sessions/${session.id}/close`);
                  setSession(null);
                  setMessages([]);
                  await loadSessions();
                } catch {}
              }}
              className="text-xs text-gray-500 hover:text-red-500"
            >
              Close
            </button>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {!session ? (
            <div className="flex flex-col items-center justify-center h-full text-center text-gray-500 space-y-4">
              <div className="text-4xl">🤖</div>
              <div className="text-lg font-medium">WMPC Commerce Assistant</div>
              <p className="text-sm max-w-md">
                I can help you find products, track orders, compare items,
                assist with checkout, and answer your commerce questions.
              </p>
              <div className="flex flex-wrap gap-2 justify-center max-w-md mt-4">
                {QUICK_ACTIONS.map((action, i) => (
                  <button
                    key={i}
                    onClick={() => handleQuickAction(action.message)}
                    className="px-3 py-1.5 text-xs border rounded-full hover:bg-gray-50 hover:border-gray-300 transition-colors"
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg, i) => (
                <div key={msg.id || i} className={`flex ${msg.role === 'USER' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[75%] rounded-lg p-3 text-sm ${
                      msg.role === 'USER'
                        ? 'bg-blue-600 text-white rounded-br-sm'
                        : 'bg-gray-100 text-gray-900 rounded-bl-sm'
                    }`}
                  >
                    {msg.role === 'ASSISTANT' && (
                      <div className="flex items-center gap-1 mb-1">
                        <span className="text-xs">🤖</span>
                        {msg.metadata?.intent && (
                          <span className="text-[10px] opacity-60">{msg.metadata.intent}</span>
                        )}
                        {msg.metadata?.generated === false && (
                          <span className="text-[10px] opacity-40">· deterministic</span>
                        )}
                      </div>
                    )}
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-[10px] opacity-60">
                        {formatTimestamp(msg.created_at)}
                      </span>
                      {msg.role === 'ASSISTANT' && i === messages.length - 1 && (
                        <div className="flex gap-1 ml-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              onClick={() => handleFeedback(msg.id, star)}
                              className={`text-xs ${
                                (feedback[msg.id] || 0) >= star
                                  ? 'text-yellow-400'
                                  : 'text-gray-300'
                              } hover:text-yellow-400`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="bg-gray-100 rounded-lg p-3 text-sm text-gray-500">
                    <span className="animate-pulse">Thinking...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </>
          )}
        </div>

        {/* Input */}
        {session && (
          <div className="p-3 border-t">
            <div className="flex gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={INTENT_CONFIGS[contextType]?.placeholder || 'Type your message...'}
                disabled={loading}
                className="flex-1 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
              />
              <button
                onClick={() => sendMessage()}
                disabled={!input.trim() || loading}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Send
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}