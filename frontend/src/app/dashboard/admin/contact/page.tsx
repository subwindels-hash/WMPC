'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

// ============================================================
// Customer Marketplace Experience §36 — admin side of Contact WMPC.
//
// The customer-facing form at /contact posts into the EXISTING support
// system: a signed-in customer's message also opens a real SupportTicket.
// This queue exists for the guest messages that cannot open a ticket
// (tickets are user-scoped) and to give admins one place to triage both.
// ============================================================

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
const CATEGORIES = ['GENERAL', 'ORDER', 'PAYMENT', 'VENDOR', 'TECHNICAL', 'OTHER'] as const;

type Status = (typeof STATUSES)[number];

interface ContactMessage {
  id: number;
  reference: string;
  user_id: number | null;
  name: string;
  email: string;
  phone: string | null;
  category: string;
  order_number: string | null;
  message: string;
  status: Status;
  ticket_id: number | null;
  created_at: string;
}

const STATUS_STYLES: Record<Status, string> = {
  OPEN: 'bg-amber-100 text-amber-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  RESOLVED: 'bg-green-100 text-green-800',
  CLOSED: 'bg-gray-100 text-gray-700',
};

function ContactQueue() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [status, setStatus] = useState<string>('OPEN');
  const [category, setCategory] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/contact/admin', {
        params: { status: status || undefined, category: category || undefined },
      });
      setMessages(response.data.data ?? []);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message ?? 'Could not load contact messages');
    } finally {
      setLoading(false);
    }
  }, [status, category]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(message: ContactMessage, next: Status) {
    setSavingId(message.id);
    try {
      await api.put(`/contact/admin/${message.id}/status`, { status: next });
      toast.success(`${message.reference} marked ${next.toLowerCase().replace('_', ' ')}`);
      // The customer is notified by the backend; refresh so the row leaves
      // the queue when it no longer matches the active filter.
      await load();
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message ?? 'Could not update status');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Contact WMPC</h1>
        <p className="mt-1 text-sm text-gray-500">
          Messages from the public contact form. Signed-in customers also have a support ticket; guests appear here only.
        </p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">All</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace('_', ' ')}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
            >
              <option value="">All</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <Button variant="secondary" onClick={load}>
            Refresh
          </Button>
        </div>
      </Card>

      {loading ? (
        <Card>
          <p className="text-sm text-gray-500">Loading messages…</p>
        </Card>
      ) : messages.length === 0 ? (
        <Card>
          <p className="text-sm text-gray-500">No messages match this filter.</p>
        </Card>
      ) : (
        <div className="space-y-4">
          {messages.map((m) => (
            <Card key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-gray-900">{m.reference}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[m.status]}`}>
                      {m.status.replace('_', ' ')}
                    </span>
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-700">{m.category}</span>
                    {m.ticket_id ? (
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-800">
                        Ticket #{m.ticket_id}
                      </span>
                    ) : (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Guest</span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-gray-900">
                    {m.name} · {m.email}
                    {m.phone ? ` · ${m.phone}` : ''}
                  </p>
                  {m.order_number && (
                    <p className="mt-1 text-xs text-gray-500">Order referenced: {m.order_number}</p>
                  )}
                  <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{m.message}</p>
                  <p className="mt-2 text-xs text-gray-400">{formatDate(m.created_at)}</p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {STATUSES.filter((s) => s !== m.status).map((s) => (
                    <Button
                      key={s}
                      variant={s === 'RESOLVED' ? 'primary' : 'secondary'}
                      disabled={savingId === m.id}
                      onClick={() => changeStatus(m, s)}
                    >
                      {s.replace('_', ' ')}
                    </Button>
                  ))}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminContactPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <ContactQueue />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
