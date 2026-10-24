'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface AcceptanceStatus {
  pending: Array<{ type: string; documentId: number }>;
  accepted: number[];
}
interface DataRequest { id: number; type: string; status: string; created_at: string }

function Legal() {
  const [status, setStatus] = useState<AcceptanceStatus | null>(null);
  const [requests, setRequests] = useState<DataRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoading(true);
    setLoadError('');
    const [s, r] = await Promise.allSettled([
      api.get('/legal/acceptance'),
      api.get('/legal/data-requests'),
    ]);
    if (s.status === 'fulfilled') {
      // Only accept the documented acceptance shape; anything else falls back
      // to the honest "status is unavailable" panel instead of crashing.
      const acceptance = s.value.data?.data;
      setStatus(acceptance && typeof acceptance === 'object' && !Array.isArray(acceptance) && Array.isArray(acceptance.pending) ? acceptance : null);
    }
    if (r.status === 'fulfilled') setRequests(Array.isArray(r.value.data?.data) ? r.value.data.data : []);
    if (s.status === 'rejected' || r.status === 'rejected') {
      setLoadError('Your privacy information could not be loaded. Please retry — nothing has been changed.');
    }
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function accept(documentId: number) {
    try { await api.post(`/legal/accept/${documentId}`); toast.success('Accepted'); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  async function requestData(type: 'ACCESS' | 'ERASE' | 'PORTABLE') {
    try { await api.post('/legal/data-requests', { type }); toast.success('Request submitted'); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  async function exportData() {
    try {
      const res = await api.get('/legal/export-my-data', { responseType: 'blob' });
      const url = window.URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wmpc-my-data.json';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch { toast.error('Export failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Privacy &amp; legal</h1>
        <p className="text-sm text-gray-500">Accept policies, request your data, or download a copy (GDPR).</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <Card title="Policy acceptance">
        {loading ? (
          <div className="h-16 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
        ) : loadError || !status ? (
          // Never claim "all accepted" unless the server actually confirmed it.
          <p className="text-sm text-gray-500">Policy acceptance status is unavailable right now.</p>
        ) : status.pending.length === 0 ? (
          <p className="text-sm text-emerald-600">✅ You&apos;ve accepted all current policies.</p>
        ) : (
          <div className="space-y-2">
            {status?.pending.map((p) => (
              <div key={p.documentId} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                <span className="text-sm font-medium text-gray-900">{p.type.replace(/_/g, ' ')}</span>
                <Button size="sm" onClick={() => accept(p.documentId)}>Accept</Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Your data (GDPR)">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => requestData('ACCESS')}>Request data access</Button>
          <Button variant="secondary" onClick={() => requestData('PORTABLE')}>Request portable copy</Button>
          <Button variant="danger" onClick={() => requestData('ERASE')}>Request erasure</Button>
          <Button onClick={exportData}>Download my data now</Button>
        </div>
        {requests.length > 0 && (
          <div className="mt-4 divide-y divide-gray-100 text-sm">
            {requests.map((r) => (
              <div key={r.id} className="flex justify-between py-1.5">
                <span>{r.type}</span>
                <span className="text-gray-500">{r.status} · {formatDate(r.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function LegalPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <Legal />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
