'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface DataRequest {
  id: number;
  type: string;
  status: string;
  user_id: number;
  created_at: string;
}

function Compliance() {
  const [requests, setRequests] = useState<DataRequest[]>([]);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadError('');
    try {
      const res = await api.get('/legal/admin/data-requests');
      setRequests(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (e: any) {
      // Unanswered GDPR requests carry legal deadlines; a failed load must
      // never present as an empty queue.
      setLoadError(e?.response?.data?.error?.message || 'Data requests could not be loaded.');
    }
  }
  useEffect(() => { load(); }, []);

  async function fulfill(id: number) {
    try {
      await api.put(`/legal/admin/data-requests/${id}/fulfill`);
      toast.success('Marked completed');
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Legal &amp; compliance</h1>
        <p className="text-sm text-gray-500">GDPR data requests + financial summary export.</p>
      </div>

      <Card title="GDPR / data requests">
        {loadError ? (
          <p role="alert" className="text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
          </p>
        ) : requests.length === 0 ? (
          <p className="text-sm text-gray-500">No data requests.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {requests.map((r) => (
              <div key={r.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-gray-900">{r.type} <span className="text-xs text-gray-400">· user#{r.user_id}</span></p>
                  <p className="text-xs text-gray-500">{formatDate(r.created_at)} · {r.status}</p>
                </div>
                {r.status !== 'COMPLETED' && <Button size="sm" onClick={() => fulfill(r.id)}>Fulfill</Button>}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Financial summary export">
        <Button
          variant="secondary"
          onClick={async () => {
            try {
              const res = await api.get('/admin/reports/financial-summary.csv', { responseType: 'blob' });
              const url = window.URL.createObjectURL(res.data);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'wmpc-financial-summary.csv';
              a.click();
              window.URL.revokeObjectURL(url);
            } catch { toast.error('Export failed'); }
          }}
        >
          Download financial CSV
        </Button>
      </Card>
    </div>
  );
}

export default function CompliancePage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Compliance />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
