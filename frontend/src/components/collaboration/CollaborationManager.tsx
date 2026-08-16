'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 188 pure helpers (mirror of backend/src/services/collaboration.service.ts)
function workspacePermission(role: string, action: string) {
  if (role === 'OWNER') return true;
  if (role === 'ADMIN') return action !== 'delete';
  if (role === 'MEMBER') return action === 'message' || action === 'record';
  if (role === 'GUEST') return action === 'message';
  return false;
}
function messageSanitize(content: string, maxLength = 4000) {
  if (!content.trim()) return { ok: false, error: 'empty message' };
  if (content.length > maxLength) return { ok: false, error: `exceeds ${maxLength} chars` };
  return { ok: true, trimmed: content.trim() };
}
function aiMeetingSummary(messages: Array<{ content: string; user_id: number }>) {
  const participants = new Set(messages.map(m => m.user_id)).size;
  const all = messages.map(m => m.content).join(' ');
  const actionItems = (all.match(/\b(todo|action|follow up|please|need to)\b/gi) ?? []).slice(0, 5);
  return { summary: messages.length ? `Meeting with ${participants} participant(s), ${messages.length} messages, ${actionItems.length} action keyword(s) detected.` : 'No messages yet.', actionItems, participants };
}

export default function CollaborationManager() {
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [name, setName] = useState('Ops War Room');
  const [wsType, setWsType] = useState('TEAM');
  const [workspaceId, setWorkspaceId] = useState('1');
  const [sessionType, setSessionType] = useState('CHAT');
  const [message, setMessage] = useState('Team, please action the vendor payout review by Friday');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/collaboration/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/collaboration/workspaces`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setWorkspaces(d.data ?? [])).catch(() => {});
  }, []);

  const createWs = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('workspaces', { name, workspaceType: wsType });
    if (d) { setWorkspaces([d, ...workspaces]); setMsg(`Workspace "${name}" created`); setTimeout(() => setMsg(''), 4000); }
  };

  const openSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('sessions', { workspaceId: parseInt(workspaceId), sessionType });
    if (d) { setSessions([d, ...sessions]); setMsg(`${sessionType} session opened`); setTimeout(() => setMsg(''), 4000); }
  };

  const send = async () => {
    const d = await post('messages', { sessionId: sessions[0]?.id ?? 1, content: message, messageType: 'TEXT' });
    if (d) setMsg('Message sent');
  };

  const perm = workspacePermission('MEMBER', 'record');
  const clean = messageSanitize(message);
  const summary = aiMeetingSummary([
    { content: 'Payout review status?', user_id: 1 },
    { content: 'todo: escalate vendor #42 payout', user_id: 2 },
    { content: 'please action the refund approvals too', user_id: 3 },
    { content: 'action: schedule follow up Monday', user_id: 1 },
  ]);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Workspaces (internal collaboration) — {workspaces.length}</h3>
          <form onSubmit={createWs} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={wsType} onChange={e => setWsType(e.target.value)}>{['TEAM','PROJECT','DEPARTMENT'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {workspaces.map((w: any) => (
              <div key={w.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{w.name} — {w.workspace_type}</span><span className="text-gray-500">owner {w.owner_id} • {w.is_archived ? 'archived' : 'active'}</span></div>
            ))}
            {workspaces.length === 0 && <div className="text-gray-500">Workspace TEAM|PROJECT|DEPARTMENT + WorkspaceMember role OWNER|ADMIN|MEMBER|GUEST. workspacePermission(role, action) — MEMBER can message/record but not delete/manage. Distinct from customer-facing Step 126 messaging — this is internal enterprise collaboration.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Sessions (CHAT/VOICE/VIDEO/SCREEN_SHARE/WHITEBOARD) — {sessions.length}</h3>
          <form onSubmit={openSession} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 w-16" value={workspaceId} onChange={e => setWorkspaceId(e.target.value)} required />
            <select className="border rounded p-2" value={sessionType} onChange={e => setSessionType(e.target.value)}>{['CHAT','VOICE','VIDEO','SCREEN_SHARE','WHITEBOARD'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Open Session</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {sessions.map((s: any) => (
              <div key={s.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{s.session_type} — workspace {s.workspace_id}</span><span className="text-gray-500">{s.started_at ? new Date(s.started_at).toLocaleTimeString() : ''}{s.recording_url ? ' • recording' : ''}</span></div>
            ))}
            {sessions.length === 0 && <div className="text-gray-500">CollaborationSession workspace_id/session_type/recording_url — Socket.io infra (Step 3/20) powers realtime; Whiteboard board_data JSON; MeetingNote AI_SUMMARY|TRANSCRIPT|ACTION_ITEM.</div>}
          </div>
          <div className="flex gap-2 mt-2 flex-wrap">
            <input className="border rounded p-2 flex-1 text-xs" value={message} onChange={e => setMessage(e.target.value)} />
            <button onClick={send} className="bg-black text-white px-3 rounded text-xs">Send</button>
          </div>
          <div className={`text-xs mt-1 ${clean.ok ? 'text-green-600' : 'text-red-600'}`}>{clean.ok ? `✓ message valid (${clean.trimmed?.length} chars)` : `✗ ${clean.error}`}</div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
          <h4 className="font-semibold text-sm">AI Meeting Summary</h4>
          <div className="text-xs mt-2">{summary.summary}</div>
          <div className="text-gray-500 text-xs mt-1">Action keywords: {summary.actionItems.join(', ') || 'none'}</div>
          <div className="text-gray-500 text-xs mt-1">AI summaries + translation/live captions via AiModel Step 149; meeting recordings via Step 187 Content Intelligence.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Presence & Permissions</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>MEMBER can record? <b>{String(perm)}</b> (workspacePermission)</div>
            <div className="text-gray-500">presenceState online/offline per workspace; presence/cursors in Whiteboard; file collaboration via DAM URLs; guest roles limited to messaging.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Realtime Infrastructure</h4>
          <div className="text-xs mt-2">Socket.io rooms per workspace/session (Step 3/20); notification delivery via Notification Center Step 152; escalation to customer-facing Step 126 via shared context — one realtime stack.</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
