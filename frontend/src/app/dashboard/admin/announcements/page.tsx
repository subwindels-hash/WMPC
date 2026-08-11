'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';

const LOCATIONS = ['HOMEPAGE', 'MARKETPLACE', 'PRODUCT_PAGE', 'CUSTOMER_DASHBOARD', 'VENDOR_DASHBOARD', 'CHECKOUT', 'MOBILE_APP', 'WEB_APP'];
const CHANNELS = ['IN_APP', 'PUSH', 'EMAIL', 'SMS', 'WHATSAPP'];
const TYPES = ['PROMOTIONAL', 'INFORMATIONAL', 'EMERGENCY_SYSTEM', 'FEATURE_UPDATE', 'EVENT', 'VENDOR_PROMOTION'];
const PRIORITIES = ['GENERAL_INFORMATION', 'VENDOR_PROMOTION', 'PROMOTIONAL', 'IMPORTANT_PLATFORM', 'SECURITY', 'CRITICAL_SYSTEM'];

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ title: '', message: '', type: 'INFORMATIONAL', priority: 'GENERAL_INFORMATION', ctaText: 'Open', locations: ['HOMEPAGE', 'MARKETPLACE'], channels: ['IN_APP'], publish: true });
  const [msg, setMsg] = useState('');

  useEffect(() => { api.get('/announcements').then((r) => setItems(r.data?.data ?? [])).catch(() => undefined); }, []);
  const update = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));
  const toggleList = (key: 'locations' | 'channels', value: string) => update({ [key]: form[key].includes(value) ? form[key].filter((x: string) => x !== value) : [...form[key], value] });

  async function save() {
    setMsg('Saving...');
    const res = await api.post('/announcements', {
      ...form,
      startAt: form.startAt ? new Date(form.startAt).toISOString() : undefined,
      endAt: form.endAt ? new Date(form.endAt).toISOString() : undefined,
      targetAudience: { allUsers: true, ...(form.targetAudience ? JSON.parse(form.targetAudience) : {}) },
    });
    setMsg(`Saved #${res.data?.data?.id}`);
    setItems((prev) => [res.data?.data, ...prev]);
  }

  async function status(id: number, status: string) {
    await api.post(`/announcements/${id}/status`, { status });
    setItems((prev) => prev.map((x) => x.id === id ? { ...x, status } : x));
  }

  async function dispatch(id: number) {
    setMsg('Dispatching through Notification Center...');
    await api.post(`/announcements/${id}/dispatch`);
    setMsg('Dispatched');
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Announcement Bar & Notifications</h1>
            <p className="text-sm text-gray-500">One Notification Center, Communication Hub, Campaign/Promotion, Analytics and Audit system.</p>
          </div>

          <div className="rounded-xl border bg-white p-5 space-y-4">
            <h2 className="font-semibold">Create announcement</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <input className="border rounded p-2" placeholder="Title" value={form.title} onChange={(e) => update({ title: e.target.value })} />
              <select className="border rounded p-2" value={form.type} onChange={(e) => update({ type: e.target.value })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              <textarea className="border rounded p-2 md:col-span-2" placeholder="Message" value={form.message} onChange={(e) => update({ message: e.target.value })} />
              <input className="border rounded p-2" placeholder="CTA text" value={form.ctaText} onChange={(e) => update({ ctaText: e.target.value })} />
              <input className="border rounded p-2" placeholder="CTA destination/internal URL" value={form.internalUrl || ''} onChange={(e) => update({ internalUrl: e.target.value, ctaDestination: e.target.value })} />
              <input type="datetime-local" className="border rounded p-2" onChange={(e) => update({ startAt: e.target.value })} />
              <input type="datetime-local" className="border rounded p-2" onChange={(e) => update({ endAt: e.target.value })} />
              <select className="border rounded p-2" value={form.priority} onChange={(e) => update({ priority: e.target.value })}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
              <input className="border rounded p-2" placeholder="Coupon code (optional)" value={form.couponCode || ''} onChange={(e) => update({ couponCode: e.target.value })} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div><div className="text-sm font-medium mb-2">Locations</div><div className="flex flex-wrap gap-2">{LOCATIONS.map((l) => <label key={l} className="text-xs flex gap-1"><input type="checkbox" checked={form.locations.includes(l)} onChange={() => toggleList('locations', l)} />{l.replace(/_/g,' ')}</label>)}</div></div>
              <div><div className="text-sm font-medium mb-2">Channels</div><div className="flex flex-wrap gap-2">{CHANNELS.map((c) => <label key={c} className="text-xs flex gap-1"><input type="checkbox" checked={form.channels.includes(c)} onChange={() => toggleList('channels', c)} />{c}</label>)}</div></div>
            </div>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={form.publish} onChange={(e) => update({ publish: e.target.checked })} />Publish/activate now or schedule</label>
            <button onClick={save} className="rounded-lg bg-black px-4 py-2 text-sm text-white">Save announcement</button>
            {msg && <p className="text-sm text-emerald-700">{msg}</p>}
          </div>

          <div className="rounded-xl border bg-white">
            <div className="border-b p-4 font-semibold">Scheduled, active and archived announcements</div>
            <div className="divide-y">
              {items.map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-60">
                    <div className="font-medium">{a.title}</div>
                    <div className="text-xs text-gray-500">{a.type} • {a.priority} • {a.status} • {a.locations?.join(', ')}</div>
                  </div>
                  <button onClick={() => dispatch(a.id)} className="rounded border px-3 py-1 text-sm">Dispatch</button>
                  <button onClick={() => status(a.id, 'PAUSED')} className="rounded border px-3 py-1 text-sm">Pause</button>
                  <button onClick={() => status(a.id, 'ACTIVE')} className="rounded border px-3 py-1 text-sm">Resume</button>
                  <button onClick={() => status(a.id, 'ARCHIVED')} className="rounded border px-3 py-1 text-sm">Archive</button>
                  <a href={`/announcements/${a.id}/analytics`} className="text-xs underline">Analytics</a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
