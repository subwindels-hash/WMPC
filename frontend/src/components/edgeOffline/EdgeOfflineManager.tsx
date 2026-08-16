'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Step 189 pure helpers (mirror of backend/src/services/edgeOffline.service.ts)
function syncStrategy(status: string, syncMode: string, queueDepth: number) {
  if (status !== 'ONLINE') return { strategy: 'DEFERRED', reason: 'device offline — queue locally' };
  if (syncMode === 'PUSH' || syncMode === 'HYBRID') {
    if (queueDepth > 100) return { strategy: 'BATCH', reason: `queue depth ${queueDepth} — batch sync` };
    return { strategy: 'IMMEDIATE', reason: 'online + push — sync immediately' };
  }
  if (syncMode === 'PULL') return { strategy: 'BATCH', reason: 'pull mode — sync on schedule' };
  return { strategy: 'DEFERRED', reason: 'manual mode — operator-initiated' };
}
function conflictResolution(local: Record<string, unknown>, remote: Record<string, unknown>, policy: string) {
  if (policy === 'LOCAL_WINS') return { resolution: 'LOCAL_WINS', payload: local, needsManual: false };
  if (policy === 'REMOTE_WINS') return { resolution: 'REMOTE_WINS', payload: remote, needsManual: false };
  if (policy === 'MERGE') return { resolution: 'MERGED', payload: { ...remote, ...local }, needsManual: false };
  return { resolution: 'MANUAL', payload: {}, needsManual: true };
}
function queueBackoff(retries: number, baseMs = 1000, maxMs = 60000) {
  return Math.min(maxMs, baseMs * Math.pow(2, retries));
}
function bandwidthOptimization(size: number, connection: string) {
  if (connection === 'WIFI') return { compress: size > 5000000, delayMs: 0, reason: 'wifi — minimal delay' };
  if (connection === '4G') return { compress: size > 2000000, delayMs: 500, reason: '4G — compress large payloads' };
  if (connection === '3G') return { compress: true, delayMs: 2000, reason: '3G — compress + defer' };
  return { compress: true, delayMs: 10000, reason: '2G — compress + heavy deferral' };
}

export default function EdgeOfflineManager() {
  const [devices, setDevices] = useState<any[]>([]);
  const [queue, setQueue] = useState<any[]>([]);
  const [name, setName] = useState('Lagos Mall POS-03');
  const [deviceType, setDeviceType] = useState('POS');
  const [syncMode, setSyncMode] = useState('HYBRID');
  const [payloadSize, setPayloadSize] = useState('3000000');
  const [connection, setConnection] = useState('4G');
  const [conflictPolicy, setConflictPolicy] = useState('LOCAL_WINS');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/edge/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };

  useEffect(() => {
    fetch(`${API}/api/v1/edge/devices`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setDevices(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/edge/queue`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setQueue(d.data ?? [])).catch(() => {});
  }, []);

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('devices', { name, deviceType, location: 'Ikeja City Mall, Lagos', syncMode });
    if (d) { setDevices([d, ...devices]); setMsg(`Edge device "${name}" registered`); setTimeout(() => setMsg(''), 4000); }
  };

  const enqueue = async (e: React.FormEvent) => {
    e.preventDefault();
    const d = await post('queue', { deviceId: devices[0]?.id ?? 1, operation: 'create_order', payload: { order_id: 1042, total: 12500, offline: true } });
    if (d) { setQueue([d, ...queue]); setMsg(`Offline operation queued (${d.status})`); setTimeout(() => setMsg(''), 4000); }
  };

  const ss = syncStrategy('ONLINE', syncMode, queue.length);
  const cr = conflictResolution({ quantity: 10, price: 500 }, { quantity: 7, price: 550 }, conflictPolicy);
  const bo = bandwidthOptimization(parseInt(payloadSize) || 0, connection);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Edge Devices (offline-first) — {devices.length}</h3>
          <form onSubmit={register} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={deviceType} onChange={e => setDeviceType(e.target.value)}>{['POS','MOBILE','KIOSK','BRANCH','GATEWAY'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <select className="border rounded p-2" value={syncMode} onChange={e => setSyncMode(e.target.value)}>{['HYBRID','PUSH','PULL','MANUAL'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <button className="bg-black text-white px-3 rounded">Register</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {devices.map((d: any) => (
              <div key={d.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{d.name} — {d.device_type}</span><span className="text-gray-500">{d.status} • sync {d.sync_mode}{d.location ? ` • ${d.location}` : ''}</span></div>
            ))}
            {devices.length === 0 && <div className="text-gray-500">EdgeDevice POS|MOBILE|KIOSK|BRANCH|GATEWAY/status ONLINE|OFFLINE|DEGRADED|DEACTIVATED/sync_mode HYBRID|PUSH|PULL|MANUAL. EdgeCache per device+entity (unique) with version/expiry; OfflineQueue PENDING→SYNCING→CONFLICT→DONE|FAILED with retries.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Sync Strategy — {queue.length} queued ops</h3>
          <form onSubmit={enqueue} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value="create_order — ₦12,500 (offline)" readOnly />
            <button className="bg-black text-white px-3 rounded">Queue Offline Op</button>
          </form>
          <div className="text-xs mt-2">syncStrategy(online, {syncMode}, {queue.length}) → <b>{ss.strategy}</b> — {ss.reason}</div>
          <div className="mt-2 text-xs space-y-1 max-h-28 overflow-auto">
            {queue.map((q: any) => (
              <div key={q.id} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded flex justify-between"><span>{q.operation}</span><span className="text-gray-500">{q.status} • {q.retries} retries • backoff {queueBackoff(q.retries)}ms</span></div>
            ))}
            {queue.length === 0 && <div className="text-gray-500">queueBackoff: base 1s × 2^retries capped 60s. markSynced flips to DONE with synced_at; background sync via BullMQ when device reconnects.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Conflict Resolution (policy: {conflictPolicy})</h4>
          <select className="border rounded p-2 mt-2 text-xs" value={conflictPolicy} onChange={e => setConflictPolicy(e.target.value)}>{['LOCAL_WINS','REMOTE_WINS','MERGE','MANUAL'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <div className="text-xs mt-2">local {JSON.stringify({ quantity: 10, price: 500 })} vs remote {JSON.stringify({ quantity: 7, price: 550 })} → <b>{cr.resolution}</b>{cr.needsManual ? ' ⚠ manual review' : ` → ${JSON.stringify(cr.payload)}`}</div>
          <div className="text-gray-500 text-xs mt-1">SyncConflict local/remote payloads + resolution LOCAL_WINS|REMOTE_WINS|MERGED|MANUAL; openConflict marks queue CONFLICT.</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Bandwidth Optimization</h4>
          <div className="flex gap-2 mt-2 items-center text-xs">
            <input className="border rounded p-2 w-28" value={payloadSize} onChange={e => setPayloadSize(e.target.value)} title="payload bytes" />
            <select className="border rounded p-2" value={connection} onChange={e => setConnection(e.target.value)}>{['WIFI','4G','3G','2G'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          </div>
          <div className="text-xs mt-2">{(parseInt(payloadSize) || 0).toLocaleString()} B on {connection} → {bo.compress ? 'compress ✓' : 'no compression'} + {bo.delayMs}ms delay — {bo.reason}</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Offline POS & Local AI</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>Offline POS reuses omnichannel POS channel (Step 143) — no second POS core; local caching via EdgeCache; local AI inference where supported (edge models) else defer to Step 181 agents.</div>
            <div className="text-gray-500">cacheFreshness(updatedAt, maxAge) gates stale reads; remote-branch support for franchise locations (Step 156).</div>
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
