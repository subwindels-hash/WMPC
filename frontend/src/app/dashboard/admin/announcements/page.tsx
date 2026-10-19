'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';

const LOCATIONS = ['HOMEPAGE', 'MARKETPLACE', 'PRODUCT_PAGE', 'CUSTOMER_DASHBOARD', 'VENDOR_DASHBOARD', 'CHECKOUT', 'MOBILE_APP', 'WEB_APP'];
const CHANNELS = ['IN_APP', 'PUSH', 'EMAIL', 'SMS', 'WHATSAPP'];
const TYPES = ['PROMOTIONAL', 'INFORMATIONAL', 'EMERGENCY_SYSTEM', 'FEATURE_UPDATE', 'EVENT', 'VENDOR_PROMOTION'];
const PRIORITIES = ['GENERAL_INFORMATION', 'VENDOR_PROMOTION', 'PROMOTIONAL', 'IMPORTANT_PLATFORM', 'SECURITY', 'CRITICAL_SYSTEM'];

interface AnnouncementRow {
  id: number;
  title: string;
  type: string;
  priority: string;
  status: string;
  locations?: string[];
}

interface AnnouncementAnalytics {
  impressions: number;
  uniqueViewers: number;
  clicks: number;
  ctr: number;
  dismissals: number;
}

function errorMessage(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
  return message || fallback;
}

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementRow[]>([]);
  const [form, setForm] = useState<any>({ title: '', message: '', type: 'INFORMATIONAL', priority: 'GENERAL_INFORMATION', ctaText: 'Open', locations: ['HOMEPAGE', 'MARKETPLACE'], channels: ['IN_APP'], publish: true });
  const [msg, setMsg] = useState('');
  const [msgIsError, setMsgIsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [analytics, setAnalytics] = useState<Record<number, AnnouncementAnalytics>>({});
  const [analyticsBusyId, setAnalyticsBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/announcements');
      setItems(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err) {
      setLoadError(errorMessage(err, 'Announcements could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = (patch: any) => setForm((f: any) => ({ ...f, ...patch }));
  const toggleList = (key: 'locations' | 'channels', value: string) => update({ [key]: form[key].includes(value) ? form[key].filter((x: string) => x !== value) : [...form[key], value] });

  function showMsg(text: string, isError = false) {
    setMsg(text);
    setMsgIsError(isError);
  }

  async function save() {
    if (!form.title.trim() || !form.message.trim()) {
      showMsg('Title and message are required.', true);
      return;
    }
    let targetAudience: Record<string, unknown> = { allUsers: true };
    if (form.targetAudience) {
      try {
        targetAudience = { allUsers: true, ...JSON.parse(form.targetAudience) };
      } catch {
        showMsg('Target audience must be valid JSON (or left empty).', true);
        return;
      }
    }
    setSaving(true);
    showMsg('Saving…');
    try {
      const res = await api.post('/announcements', {
        ...form,
        startAt: form.startAt ? new Date(form.startAt).toISOString() : undefined,
        endAt: form.endAt ? new Date(form.endAt).toISOString() : undefined,
        targetAudience,
      });
      const created = res.data?.data as AnnouncementRow | undefined;
      showMsg(`Saved${created?.id ? ` #${created.id}` : ''}`);
      if (created) setItems((prev) => [created, ...prev]);
      else void load();
      setForm((f: any) => ({ ...f, title: '', message: '' }));
    } catch (err) {
      showMsg(errorMessage(err, 'Announcement could not be saved.'), true);
    } finally {
      setSaving(false);
    }
  }

  async function status(id: number, nextStatus: string) {
    setBusyId(id);
    try {
      await api.post(`/announcements/${id}/status`, { status: nextStatus });
      setItems((prev) => prev.map((x) => (x.id === id ? { ...x, status: nextStatus } : x)));
      toast.success(`Announcement ${nextStatus.toLowerCase()}`);
    } catch (err) {
      toast.error(errorMessage(err, 'Status change failed'));
    } finally {
      setBusyId(null);
    }
  }

  async function dispatch(id: number) {
    setBusyId(id);
    showMsg('Dispatching through Notification Center…');
    try {
      await api.post(`/announcements/${id}/dispatch`);
      showMsg('Dispatched');
    } catch (err) {
      showMsg(errorMessage(err, 'Dispatch failed.'), true);
    } finally {
      setBusyId(null);
    }
  }

  async function toggleAnalytics(id: number) {
    if (analytics[id]) {
      setAnalytics((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }
    setAnalyticsBusyId(id);
    try {
      const res = await api.get(`/announcements/${id}/analytics`);
      setAnalytics((prev) => ({ ...prev, [id]: res.data?.data as AnnouncementAnalytics }));
    } catch (err) {
      toast.error(errorMessage(err, 'Analytics could not be loaded'));
    } finally {
      setAnalyticsBusyId(null);
    }
  }

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Announcement Bar & Notifications</h1>
            <p className="text-sm text-gray-500">One Notification Center, Communication Hub, Campaign/Promotion, Analytics and Audit system.</p>
          </div>

          {loadError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {loadError}{' '}
              <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
            </div>
          )}

          <div className="rounded-xl border bg-white p-5 space-y-4">
            <h2 className="font-semibold">Create announcement</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <input className="border rounded p-2" placeholder="Title" value={form.title} onChange={(e) => update({ title: e.target.value })} aria-label="Title" />
              <select className="border rounded p-2" value={form.type} onChange={(e) => update({ type: e.target.value })} aria-label="Type">{TYPES.map((t) => <option key={t}>{t}</option>)}</select>
              <textarea className="border rounded p-2 md:col-span-2" placeholder="Message" value={form.message} onChange={(e) => update({ message: e.target.value })} aria-label="Message" />
              <input className="border rounded p-2" placeholder="CTA text" value={form.ctaText} onChange={(e) => update({ ctaText: e.target.value })} aria-label="CTA text" />
              <input className="border rounded p-2" placeholder="CTA destination/internal URL" value={form.internalUrl || ''} onChange={(e) => update({ internalUrl: e.target.value, ctaDestination: e.target.value })} aria-label="CTA destination" />
              <input type="datetime-local" className="border rounded p-2" onChange={(e) => update({ startAt: e.target.value })} aria-label="Starts at" />
              <input type="datetime-local" className="border rounded p-2" onChange={(e) => update({ endAt: e.target.value })} aria-label="Ends at" />
              <select className="border rounded p-2" value={form.priority} onChange={(e) => update({ priority: e.target.value })} aria-label="Priority">{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select>
              <input className="border rounded p-2" placeholder="Coupon code (optional)" value={form.couponCode || ''} onChange={(e) => update({ couponCode: e.target.value })} aria-label="Coupon code" />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div><div className="text-sm font-medium mb-2">Locations</div><div className="flex flex-wrap gap-2">{LOCATIONS.map((l) => <label key={l} className="text-xs flex gap-1"><input type="checkbox" checked={form.locations.includes(l)} onChange={() => toggleList('locations', l)} />{l.replace(/_/g,' ')}</label>)}</div></div>
              <div><div className="text-sm font-medium mb-2">Channels</div><div className="flex flex-wrap gap-2">{CHANNELS.map((c) => <label key={c} className="text-xs flex gap-1"><input type="checkbox" checked={form.channels.includes(c)} onChange={() => toggleList('channels', c)} />{c}</label>)}</div></div>
            </div>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={form.publish} onChange={(e) => update({ publish: e.target.checked })} />Publish/activate now or schedule</label>
            <button onClick={() => void save()} disabled={saving} className="rounded-lg bg-black px-4 py-2 text-sm text-white disabled:opacity-50">
              {saving ? 'Saving…' : 'Save announcement'}
            </button>
            {msg && <p role={msgIsError ? 'alert' : 'status'} className={`text-sm ${msgIsError ? 'text-red-700' : 'text-emerald-700'}`}>{msg}</p>}
          </div>

          <div className="rounded-xl border bg-white">
            <div className="border-b p-4 font-semibold">Scheduled, active and archived announcements</div>
            {loading ? (
              <div className="h-24 rounded-lg bg-gray-100 animate-pulse m-4" aria-busy="true" />
            ) : items.length === 0 ? (
              <p className="p-4 text-sm text-gray-500">No announcements yet.</p>
            ) : (
              <div className="divide-y">
                {items.map((a) => (
                  <div key={a.id} className="p-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="flex-1 min-w-60">
                        <div className="font-medium">{a.title}</div>
                        <div className="text-xs text-gray-500">{a.type} • {a.priority} • {a.status} • {a.locations?.join(', ')}</div>
                      </div>
                      <button onClick={() => void dispatch(a.id)} disabled={busyId === a.id} className="rounded border px-3 py-1 text-sm disabled:opacity-50">Dispatch</button>
                      <button onClick={() => void status(a.id, 'PAUSED')} disabled={busyId === a.id} className="rounded border px-3 py-1 text-sm disabled:opacity-50">Pause</button>
                      <button onClick={() => void status(a.id, 'ACTIVE')} disabled={busyId === a.id} className="rounded border px-3 py-1 text-sm disabled:opacity-50">Resume</button>
                      <button onClick={() => void status(a.id, 'ARCHIVED')} disabled={busyId === a.id} className="rounded border px-3 py-1 text-sm disabled:opacity-50">Archive</button>
                      <button onClick={() => void toggleAnalytics(a.id)} disabled={analyticsBusyId === a.id} className="text-xs underline disabled:opacity-50">
                        {analyticsBusyId === a.id ? 'Loading…' : analytics[a.id] ? 'Hide analytics' : 'Analytics'}
                      </button>
                    </div>
                    {analytics[a.id] && (
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                        {[
                          ['Impressions', analytics[a.id].impressions],
                          ['Unique viewers', analytics[a.id].uniqueViewers],
                          ['Clicks', analytics[a.id].clicks],
                          ['CTR %', analytics[a.id].ctr],
                          ['Dismissals', analytics[a.id].dismissals],
                        ].map(([label, value]) => (
                          <div key={label as string} className="rounded-lg bg-gray-50 p-2">
                            <div className="text-gray-500">{label}</div>
                            <div className="text-sm font-bold text-gray-900">{String(value)}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
