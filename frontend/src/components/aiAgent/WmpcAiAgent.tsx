'use client';
import { useEffect, useState } from 'react';
import api from '@/lib/api';

type Message = { id?: number; sender: string; message: string; intent?: string; tools_used?: { results?: Array<{ tool: string; status: string }> }; pendingApproval?: boolean };
type Runtime = { available: boolean; provider: string; model: string; error?: string };

export default function WmpcAiAgent() {
  const [contextType, setContextType] = useState('marketplace_assistant');
  const [sessionId, setSessionId] = useState<number>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [runtime, setRuntime] = useState<Runtime>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { api.get('/ai-agent/runtime/health').then(r => setRuntime(r.data.data)).catch(e => setRuntime(e.response?.data?.data ?? { available: false, provider: 'LOCAL', model: 'unknown', error: 'Runtime unavailable' })); }, []);

  async function createSession() {
    setError('');
    try { const response = await api.post('/ai-agent/sessions', { contextType }); setSessionId(response.data.data.id); setMessages([]); }
    catch (e: any) { setError(e.response?.data?.error?.message ?? 'Unable to create a session'); }
  }

  async function send() {
    if (!sessionId || !input.trim() || busy) return;
    const text = input.trim(); setInput(''); setBusy(true); setError('');
    setMessages(current => [...current, { sender: 'user', message: text }]);
    try {
      const response = await api.post(`/ai-agent/sessions/${sessionId}/messages`, { message: text });
      const data = response.data.data;
      setRuntime(data.runtime);
      setMessages(current => [...current, { ...data.aiMessage, pendingApproval: data.pendingApproval }]);
    } catch (e: any) { setError(e.response?.data?.error?.message ?? 'The Agent request failed'); }
    finally { setBusy(false); }
  }

  async function approve(message: Message) {
    if (!sessionId || !message.id) return;
    setBusy(true); setError('');
    try {
      const response = await api.post(`/ai-agent/sessions/${sessionId}/messages/${message.id}/approve`);
      setMessages(current => current.map(item => item.id === message.id ? { ...item, pendingApproval: false } : item).concat(response.data.data.message));
    } catch (e: any) { setError(e.response?.data?.error?.message ?? 'Approval failed'); }
    finally { setBusy(false); }
  }

  return <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">WMPC AI Agent</h2><p className="text-xs text-gray-500">Understand → plan → retrieve → use authorized tools → monitor</p></div>
      <div className={`rounded-full px-3 py-1 text-xs ${runtime?.available ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{runtime?.available ? `${runtime.provider} · ${runtime.model}` : 'Local model unavailable'}</div>
    </div>
    {runtime && !runtime.available && <div className="rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">WMPC tools remain available, but generated language responses are degraded. {runtime.error}</div>}
    <div className="flex flex-wrap gap-2">
      <select value={contextType} onChange={e => setContextType(e.target.value)} className="rounded border p-2 text-sm">{['marketplace_assistant','product_discovery','order_support','content_studio','business_analytics','operations'].map(value => <option key={value}>{value}</option>)}</select>
      <button onClick={createSession} className="rounded bg-black px-4 py-2 text-sm text-white">New session</button>
    </div>
    {sessionId && <>
      <div className="max-h-96 space-y-2 overflow-y-auto rounded border bg-gray-50 p-3">{messages.map((message, index) => <div key={message.id ?? index} className={`rounded p-3 text-sm ${message.sender === 'user' ? 'ml-10 bg-blue-100' : 'mr-10 bg-white'}`}>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-gray-500">{message.sender} {message.intent && `· ${message.intent}`}</div><p>{message.message}</p>
        {message.tools_used?.results && <div className="mt-2 text-[10px] text-gray-500">{message.tools_used.results.map(result => `${result.tool}: ${result.status}`).join(' · ')}</div>}
        {message.pendingApproval && <button disabled={busy} onClick={() => approve(message)} className="mt-3 rounded bg-amber-600 px-3 py-1 text-xs text-white">Review complete — approve action</button>}
      </div>)}</div>
      <div className="flex gap-2"><input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Ask, search, analyze, draft, or request an operation…" className="flex-1 rounded border p-3 text-sm"/><button disabled={busy} onClick={send} className="rounded bg-black px-5 text-sm text-white disabled:opacity-50">{busy ? 'Working…' : 'Send'}</button></div>
    </>}
    {error && <p className="text-sm text-red-600">{error}</p>}
    <p className="text-xs text-gray-500">Reads run immediately within your tenant and role. Writes and irreversible operations require explicit approval.</p>
  </section>;
}
