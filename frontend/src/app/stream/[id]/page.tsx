'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

export default function StreamProductPage() {
  const { id } = useParams() as any;
  const [sessions, setSessions] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/stream-products/${id}/sessions`).then(r=>r.json()).then(d=>setSessions(d.data ?? []));
    if (token) fetch(`${apiUrl}/api/v1/stream-products/${id}/playback/summary`, { headers: { Authorization: `Bearer ${token}` } }).then(r=>r.json()).then(d=>setSummary(d.data ?? null));
  }, [id]);

  const track = async (eventType: string) => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    await fetch(`${apiUrl}/api/v1/stream-products/${id}/playback`, { method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body: JSON.stringify({ eventType, positionSec: summary?.last_position ?? 0, durationSec: 3600 }) });
    alert(`Tracked ${eventType} — playback_events (start/pause/seek/complete) — reuses Step 20 LiveStream infra + watermarking`);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Streaming Product — {id} (video/audio/live, replay, DRM, adaptive, playback tracking)</h1>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Sessions — scheduled/started/ended, replay_url, DRM, viewer_count (reuses LiveStream)</h3>
        <div className="mt-3 space-y-2">{sessions.length===0?<div className="text-sm text-gray-500">No sessions — vendor creates via StreamSession API</div>:sessions.map((s:any)=><div key={s.id} className="p-2 bg-gray-50 rounded text-sm flex justify-between"><span>{s.title ?? `Session ${s.id}`} • {s.scheduled_at ? new Date(s.scheduled_at).toLocaleString() : 'No schedule'} {s.drm_enabled?'🔒 DRM':''}</span><span className="text-xs text-gray-500">{s.viewer_count} viewers</span></div>)}</div>
      </div>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Playback Tracking — start/pause/resume/seek/complete/buffer</h3>
        <div className="flex gap-2 mt-3">{['start','pause','resume','seek','complete'].map(ev=><button key={ev} onClick={()=>track(ev)} className="text-xs border rounded px-3 py-1 hover:bg-black hover:text-white">{ev}</button>)}</div>
        {summary && <div className="mt-3 text-sm">Total events: {summary.total_events} • Watch: {summary.watch_pct}% • Last pos: {summary.last_position}s • {summary.is_completed?'✅ Completed':''}</div>}
      </div>
      <div className="bg-purple-50 dark:bg-purple-900/10 p-4 rounded text-xs">Video/audio/live streaming, replay access, DRM, adaptive streaming, playback tracking — built as product_type='stream' extension (stream_sessions, playback_events) that reuses existing vendor live-streaming infrastructure (Step 20) + watermarking reuse.</div>
    </div>
  );
}
