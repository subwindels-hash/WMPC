'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';

interface Ticket { id: number; subject: string; description: string; priority: string; status: string; created_at: string; updated_at: string }
function SupportPortal() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [form, setForm] = useState({ subject: '', description: '', priority: 'MEDIUM' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => { try { const response = await api.get('/crm/support-tickets/mine'); setTickets(response.data.data ?? []); } catch (e: any) { setError(e?.response?.data?.error?.message || 'Could not load support requests'); } }, []);
  useEffect(() => { void load(); }, [load]);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError('');
    try { await api.post('/crm/support-tickets', form); setForm({ subject: '', description: '', priority: 'MEDIUM' }); await load(); }
    catch (err: any) { setError(err?.response?.data?.error?.message || 'Could not create support request'); }
    finally { setBusy(false); }
  }
  return <div className="space-y-6" data-testid="support-portal"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Help and incident reporting</p><h1 className="mt-1 text-3xl font-bold">Support requests</h1><p className="mt-1 text-sm text-gray-500">Report a problem and track its real workflow status.</p></div>{error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}<section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Create request</h2><form onSubmit={submit} className="mt-4 grid max-w-2xl gap-3"><Input id="support-subject" label="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required minLength={3} /><label className="text-sm font-medium">Priority<select aria-label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="mt-1 block w-full rounded-lg border px-3 py-2"><option>LOW</option><option>MEDIUM</option><option>HIGH</option><option>CRITICAL</option></select></label><label className="text-sm font-medium">What happened?<textarea aria-label="What happened?" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required minLength={10} rows={5} className="mt-1 block w-full rounded-lg border px-3 py-2" /></label><div><Button type="submit" isLoading={busy}>Submit request</Button></div></form></section><section className="rounded-xl border bg-white p-5"><h2 className="font-semibold">Your requests</h2><div className="mt-3 space-y-3">{tickets.map((ticket) => <article key={ticket.id} className="rounded-lg border p-4"><div className="flex flex-wrap justify-between gap-2"><strong>#{ticket.id} · {ticket.subject}</strong><span className="text-xs font-bold">{ticket.priority} · {ticket.status}</span></div><p className="mt-2 text-sm text-gray-600">{ticket.description}</p><p className="mt-2 text-xs text-gray-400">Opened {new Date(ticket.created_at).toLocaleString()}</p></article>)}{tickets.length === 0 && <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">No support requests yet.</p>}</div></section></div>;
}
export default function SupportPage() { return <ProtectedRoute><DashboardLayout><SupportPortal /></DashboardLayout></ProtectedRoute>; }
