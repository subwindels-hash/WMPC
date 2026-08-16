'use client';
import { useEffect, useState } from 'react';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
const WEEKDAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// Step 173 pure helpers (mirror of backend/src/services/schedulingCalendar.service.ts)
function hasConflict(a: { start: Date; end: Date }, b: { start: Date; end: Date }) { return a.start < b.end && b.start < a.end; }
function findFirstFreeSlot(avail: Array<{ start: Date; end: Date }>, durationMin: number, startFrom = new Date()) {
  const sorted = [...avail].sort((a, b) => a.start.getTime() - b.start.getTime());
  let cursor = new Date(startFrom);
  for (const slot of sorted) {
    if (slot.end <= cursor) continue;
    if (slot.start > cursor) cursor = new Date(slot.start);
    if (slot.end.getTime() - cursor.getTime() >= durationMin * 60000) return new Date(cursor);
  }
  return null;
}
function capacityUtilization(capacity: number, booked: number) {
  return { utilizationPct: capacity ? Math.round((booked / capacity) * 100) : 0, available: Math.max(0, capacity - booked), isFull: booked >= capacity };
}

export default function CalendarPlatform() {
  const [resources, setResources] = useState<any[]>([]);
  const [availability, setAvailability] = useState<any[]>([]);
  const [syncs, setSyncs] = useState<any[]>([]);
  const [name, setName] = useState('Meeting Room A');
  const [resourceType, setResourceType] = useState('ROOM');
  const [capacity, setCapacity] = useState('8');
  const [dayOfWeek, setDayOfWeek] = useState('1');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [duration, setDuration] = useState('45');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/calendar/resources`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setResources(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/calendar/availability`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setAvailability(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/calendar/syncs`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setSyncs(d.data ?? [])).catch(() => {});
  }, []);

  const createResource = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/calendar/resources`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, resourceType, capacity: parseInt(capacity) }),
    });
    if (res.ok) { const d = await res.json(); setResources([d.data, ...resources]); setMsg(`Resource ${name} created`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const createAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/calendar/availability`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ dayOfWeek: parseInt(dayOfWeek), startTime, endTime }),
    });
    if (res.ok) { const d = await res.json(); setAvailability([d.data, ...availability]); setMsg(`Availability ${WEEKDAYS[parseInt(dayOfWeek)]} ${startTime}-${endTime}`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const slot = findFirstFreeSlot(
    [{ start: new Date(`${new Date().toISOString().slice(0, 10)}T09:00:00`), end: new Date(`${new Date().toISOString().slice(0, 10)}T10:00:00`) },
     { start: new Date(`${new Date().toISOString().slice(0, 10)}T11:30:00`), end: new Date(`${new Date().toISOString().slice(0, 10)}T14:00:00`) }],
    parseInt(duration) || 45,
  );
  const util = capacityUtilization(parseInt(capacity) || 1, 5);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Resources (rooms/equipment/staff/vehicles/venues) — {resources.length}</h3>
          <form onSubmit={createResource} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <select className="border rounded p-2" value={resourceType} onChange={e => setResourceType(e.target.value)}>{['ROOM','EQUIPMENT','STAFF','VEHICLE','VENUE'].map(t => <option key={t} value={t}>{t}</option>)}</select>
            <input className="border rounded p-2 w-16" value={capacity} onChange={e => setCapacity(e.target.value)} title="capacity" />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {resources.map((r: any) => (
              <div key={r.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{r.name} — {r.resource_type}</span><span className="text-gray-500">capacity {r.capacity} • {r.is_active ? 'active' : 'inactive'}</span></div>
            ))}
            {resources.length === 0 && <div className="text-gray-500">CalendarResource name/resource_type/capacity/timezone. Appointment Bookings (Step 129 product type) reuse this engine — never a second calendar system. CalendarEvent owner_id/event_type MEETING|APPOINTMENT|REMINDER|BLOCK/attendees/status via /intelligence/calendar.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Availability Windows (recurring weekly) — {availability.length}</h3>
          <form onSubmit={createAvailability} className="flex gap-2 mt-3 flex-wrap">
            <select className="border rounded p-2" value={dayOfWeek} onChange={e => setDayOfWeek(e.target.value)}>{WEEKDAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}</select>
            <input className="border rounded p-2 w-24" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} />
            <input className="border rounded p-2 w-24" type="time" value={endTime} onChange={e => setEndTime(e.target.value)} />
            <button className="bg-black text-white px-3 rounded">Add Window</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {availability.map((a: any) => (
              <div key={a.id} className="p-2 bg-white/70 dark:bg-gray-800 rounded">{WEEKDAYS[a.day_of_week]} {a.start_time}-{a.end_time} ({a.timezone})</div>
            ))}
            {availability.length === 0 && <div className="text-gray-500">CalendarAvailability resource_id|owner_id/day_of_week 0-6/start_time/end_time/timezone. isInAvailability checks the window; findFirstFreeSlot returns the next open {duration}-min slot: <b>{slot ? slot.toLocaleTimeString() : 'none today'}</b>.</div>}
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">Conflict Detection + Recurrence</h4>
          <div className="text-xs mt-2 space-y-1">
            <div>hasConflict(09:00-10:00 vs 09:30-10:30) → <b>{String(hasConflict({ start: new Date('2026-08-10T09:00'), end: new Date('2026-08-10T10:00') }, { start: new Date('2026-08-10T09:30'), end: new Date('2026-08-10T10:30') }))}</b> — overlapping windows conflict</div>
            <div className="text-gray-500">RecurringRule event_id/frequency DAILY|WEEKLY|MONTHLY|YEARLY/interval/count/until — recurringOccurrences generates up to 20 instances. CalendarSync user_id/provider google|outlook|apple|ical for 2-way sync; timezoneConvert via Intl.</div>
          </div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold text-sm">AI Scheduling Assistant</h4>
          <div className="text-xs mt-2">Next free {duration}-min slot from availability: <b>{slot ? slot.toLocaleString() : 'none'}</b> — finds first gap ≥ duration across sorted windows (findFirstFreeSlot). Vendor availability + delivery scheduling reuse the same engine.</div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h4 className="font-semibold text-sm">Capacity Planning (capacityUtilization)</h4>
          <div className="text-xs mt-2">capacity {capacity}, 5 booked → <b>{util.utilizationPct}%</b> ({util.available} free) — {util.isFull ? 'FULL' : 'seats open'}. Syncs: {syncs.length} (e.g. {syncs[0]?.provider ?? '—'})</div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
