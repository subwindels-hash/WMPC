'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

// Session 32 — Financial Event Bus monitor (Revenue Guardian ↔ Payment Intent ↔ Vendor Settlement)

const STATUS_STYLES: Record<string, string> = {
  RECEIVED: 'bg-blue-100 text-blue-800',
  DELIVERED: 'bg-green-100 text-green-800',
  PARTIAL: 'bg-amber-100 text-amber-800',
  DEAD: 'bg-red-100 text-red-800',
};

const CONSUMER_COLORS: Record<string, string> = {
  'vendor-settlement': 'border-indigo-400 bg-indigo-50',
  'revenue-guardian': 'border-emerald-400 bg-emerald-50',
  'vendor-notifier': 'border-orange-400 bg-orange-50',
};

export default function FinancialEventBus() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [consumers, setConsumers] = useState<any[]>([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [expanded, setExpanded] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    const headers = { Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` };
    setLoading(true);
    const q = new URLSearchParams();
    if (typeFilter) q.set('type', typeFilter);
    if (statusFilter) q.set('status', statusFilter);
    Promise.all([
      fetch(`${API}/api/v1/financial-events/dashboard`, { headers }).then((r) => r.json()).catch(() => null),
      fetch(`${API}/api/v1/financial-events/?${q.toString()}`, { headers }).then((r) => r.json()).catch(() => null),
      fetch(`${API}/api/v1/financial-events/consumers`, { headers }).then((r) => r.json()).catch(() => null),
    ]).then(([dash, evts, cons]) => {
      setDashboard(dash?.data ?? null);
      setEvents(evts?.data?.items ?? evts?.data ?? []);
      setConsumers(cons?.data ?? []);
      setLoading(false);
    });
  }, [typeFilter, statusFilter]);

  useEffect(() => { load(); }, [load]);

  const replay = async (id: number) => {
    setMsg('');
    const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('wmpc_access_token')}` };
    const res = await fetch(`${API}/api/v1/financial-events/${id}/replay`, { method: 'POST', headers, body: '{}' });
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? `Event ${id} replayed → ${d?.data?.status ?? 'done'}` : d?.error?.message ?? 'Replay failed');
    load();
  };

  const eventTypes = dashboard ? Object.keys(dashboard.byType).sort() : [];

  return (
    <div className="space-y-6">
      {/* Flow diagram */}
      <div className="border rounded-lg p-4 bg-white">
        <h2 className="font-semibold mb-3">Financial event flow</h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="border rounded px-3 py-2 bg-gray-50">
            <div className="font-semibold">Emitters</div>
            <div>Payment Engine (S30) · Settlement Engine (S31) · Revenue Guardian (S29) · Webhook Gateway</div>
          </div>
          <span>→</span>
          <div className="border-2 border-blue-400 rounded px-3 py-2 bg-blue-50">
            <div className="font-semibold">Financial Event Bus</div>
            <div>event_key idempotency · durable audit · deliveries · replay</div>
          </div>
          <span>→</span>
          {consumers.filter((c) => c.registered).map((c) => (
            <div key={c.name} className={`border-2 rounded px-3 py-2 ${CONSUMER_COLORS[c.name] ?? 'bg-gray-50'}`}>
              <div className="font-semibold">{c.name}</div>
              <div>{c.routes.length} event types</div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-gray-500 mt-2">
          AI consumers only raise alerts / recommendations / record activity — ledger, escrow, refunds, credit limits and settlement execution stay human-approved (AI_MUST_NOT, Session 29).
        </p>
      </div>

      {/* Dashboard tiles */}
      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Tile label="Total events" value={dashboard.total} />
          <Tile label="Delivered" value={dashboard.byStatus?.DELIVERED ?? 0} tone="green" />
          <Tile label="Partial" value={dashboard.byStatus?.PARTIAL ?? 0} tone="amber" />
          <Tile label="Dead-lettered" value={dashboard.deadLettered} tone="red" />
          <Tile label="Dispatch" value={dashboard.async ? 'async (BullMQ)' : 'inline'} small />
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center text-sm">
        <select className="border rounded px-2 py-1" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="">all event types</option>
          {eventTypes.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="border rounded px-2 py-1" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">all statuses</option>
          {['RECEIVED', 'DELIVERED', 'PARTIAL', 'DEAD'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <button className="border rounded px-3 py-1 bg-gray-50 hover:bg-gray-100" onClick={load}>refresh</button>
        {msg && <span className="text-xs text-blue-700">{msg}</span>}
      </div>

      {/* Event table */}
      <div className="border rounded-lg overflow-x-auto bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left">
            <tr>
              <th className="p-2">Event</th>
              <th className="p-2">Type</th>
              <th className="p-2">Emitted by</th>
              <th className="p-2">Status</th>
              <th className="p-2">Deliveries</th>
              <th className="p-2">Occurred</th>
              <th className="p-2"></th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td className="p-3 text-gray-400" colSpan={7}>loading…</td></tr>}
            {!loading && events.length === 0 && <tr><td className="p-3 text-gray-400" colSpan={7}>no events yet — financial events appear here as payments settle, settlements run and the Revenue Guardian reacts</td></tr>}
            {events.map((e) => (
              <Fragment key={e.id}>
                <tr className="border-t hover:bg-gray-50 cursor-pointer" onClick={() => setExpanded(expanded === e.id ? null : e.id)}>
                  <td className="p-2 font-mono text-xs">{e.event_key}</td>
                  <td className="p-2">{e.event_type}</td>
                  <td className="p-2 text-xs">{e.emitted_by}</td>
                  <td className="p-2"><span className={`px-2 py-0.5 rounded text-xs ${STATUS_STYLES[e.status] ?? 'bg-gray-100'}`}>{e.status}</span></td>
                  <td className="p-2 text-xs">{Array.isArray(e.deliveries) ? e.deliveries.length : 0} ({e.attempts}×)</td>
                  <td className="p-2 text-xs">{String(e.occurred_at ?? '').replace('T', ' ').slice(0, 19)}</td>
                  <td className="p-2">
                    <button
                      className="text-xs border rounded px-2 py-0.5 hover:bg-gray-100"
                      onClick={(ev) => { ev.stopPropagation(); replay(e.id); }}
                    >replay</button>
                  </td>
                </tr>
                {expanded === e.id && (
                  <tr className="bg-gray-50 border-t">
                    <td className="p-3 text-xs align-top" colSpan={3}>
                      <div className="font-semibold mb-1">payload</div>
                      <pre className="whitespace-pre-wrap break-all">{JSON.stringify(e.payload, null, 2)}</pre>
                      {e.last_error && <div className="text-red-600 mt-1">last error: {e.last_error}</div>}
                    </td>
                    <td className="p-3 text-xs align-top" colSpan={4}>
                      <div className="font-semibold mb-1">deliveries (audit trail)</div>
                      <ul className="space-y-1">
                        {(Array.isArray(e.deliveries) ? e.deliveries : []).map((d: any, i: number) => (
                          <li key={i} className={d.ok ? 'text-green-700' : 'text-red-600'}>
                            {d.ok ? '✓' : '✗'} <b>{d.consumer}</b> — {d.detail} <span className="text-gray-400">({String(d.at ?? '').slice(11, 19)})</span>
                          </li>
                        ))}
                        {(!Array.isArray(e.deliveries) || e.deliveries.length === 0) && <li className="text-gray-400">no deliveries recorded</li>}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Consumer registry */}
      <div className="border rounded-lg p-4 bg-white">
        <h2 className="font-semibold mb-2">Consumer registry</h2>
        <div className="space-y-2 text-xs">
          {consumers.map((c) => (
            <div key={c.name} className="flex flex-wrap gap-2 items-center">
              <span className={`px-2 py-0.5 rounded ${c.registered ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>{c.registered ? 'registered' : 'NOT REGISTERED'}</span>
              <b>{c.name}</b>
              <span className="text-gray-500">{c.routes.join(' · ') || 'no routes'}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value, tone, small }: { label: string; value: any; tone?: 'green' | 'amber' | 'red'; small?: boolean }) {
  const colors = { green: 'text-green-700', amber: 'text-amber-700', red: 'text-red-700' } as const;
  return (
    <div className="border rounded-lg p-3 bg-white">
      <div className="text-[11px] text-gray-500 uppercase tracking-wide">{label}</div>
      <div className={`${small ? 'text-sm' : 'text-2xl'} font-bold ${tone ? colors[tone] : ''}`}>{value}</div>
    </div>
  );
}
