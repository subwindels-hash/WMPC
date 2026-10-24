'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';
import SuspiciousApplausePanel from '@/components/applause/SuspiciousApplausePanel';

interface ModerationData {
  summary: { flaggedReviews: number; flaggedMessages: number };
  reviews: Array<{ id: number; status: string; title?: string | null; body?: string | null; product?: { name: string } | null; user?: { first_name: string; last_name: string } | null }>;
  messages: Array<{ id: number; body?: string | null; moderation_status: string; sender?: { first_name: string; last_name: string } | null; created_at: string }>;
}

function Moderation() {
  const [data, setData] = useState<ModerationData | null>(null);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadError('');
    try {
      const res = await api.get('/admin/moderation');
      const payload = res.data?.data;
      // Degrade to the visible error state instead of crashing when the
      // payload does not carry the moderation shape.
      if (payload && (typeof payload !== 'object' || Array.isArray(payload) || !payload.summary)) {
        setLoadError('The moderation summary returned an unexpected payload.');
        return;
      }
      setData(payload ?? null);
    } catch (e: any) {
      setLoadError(e?.response?.data?.error?.message || 'The moderation queue could not be loaded.');
    }
  }
  useEffect(() => { load(); }, []);

  async function actReview(id: number, action: 'PUBLISHED' | 'HIDDEN' | 'REJECTED') {
    try { await api.put(`/admin/moderation/reviews/${id}`, { action }); toast.success(`Review ${action.toLowerCase()}`); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }
  async function actMessage(id: number, action: 'CLEAN' | 'FLAGGED' | 'HIDDEN') {
    try { await api.put(`/admin/moderation/messages/${id}`, { action }); toast.success(`Message ${action.toLowerCase()}`); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Content moderation</h1>
        <p className="text-sm text-gray-500">Flagged reviews &amp; chat messages across the platform.</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError} Counts below may be stale.{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Card title="Flagged reviews"><p className="text-2xl font-bold text-amber-600">{data?.summary?.flaggedReviews ?? 0}</p></Card>
        <Card title="Flagged messages"><p className="text-2xl font-bold text-amber-600">{data?.summary?.flaggedMessages ?? 0}</p></Card>
      </div>

      <Card title="Reviews awaiting review">
        {(data?.reviews?.length ?? 0) === 0 ? (
          <p className="text-sm text-gray-500">None.</p>
        ) : (
          <div className="space-y-2">
            {(data?.reviews ?? []).map((r) => (
              <div key={r.id} className="rounded-lg border border-gray-100 p-3">
                <p className="text-sm text-gray-900">{r.body || r.title} <span className="text-xs text-gray-400">· {r.product?.name}</span></p>
                <p className="text-xs text-gray-500">by {r.user ? `${r.user.first_name} ${r.user.last_name}` : 'unknown'} · {r.status}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => actReview(r.id, 'PUBLISHED')}>Publish</Button>
                  <Button size="sm" variant="danger" onClick={() => actReview(r.id, 'HIDDEN')}>Hide</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Marketplace Applause — engagement that tripped the burst heuristic.
          Read-only by design: the follow-up actions go through the existing
          per-content kill switch and the existing account controls. */}
      <SuspiciousApplausePanel />

      <Card title="Flagged chat messages">
        {(data?.messages?.length ?? 0) === 0 ? (
          <p className="text-sm text-gray-500">None.</p>
        ) : (
          <div className="space-y-2">
            {(data?.messages ?? []).map((m) => (
              <div key={m.id} className="rounded-lg border border-gray-100 p-3">
                <p className="text-sm text-gray-900">{m.body}</p>
                <p className="text-xs text-gray-500">by {m.sender ? `${m.sender.first_name} ${m.sender.last_name}` : 'unknown'} · {formatDate(m.created_at)} · {m.moderation_status}</p>
                <div className="mt-2 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => actMessage(m.id, 'CLEAN')}>Clear</Button>
                  <Button size="sm" variant="danger" onClick={() => actMessage(m.id, 'HIDDEN')}>Hide</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function ContentModerationPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Moderation />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
