'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

interface Refund {
  id: number;
  amount: string;
  reason: string;
  status: string;
  created_at: string;
  order: { id: number; order_number: string; customer_id: number };
}

function Refunds() {
  const [items, setItems] = useState<Refund[]>([]);

  async function load() {
    const res = await api.get('/refunds').catch(() => null);
    if (res?.data?.data) setItems(res.data.data);
  }
  useEffect(() => { load(); }, []);

  async function approve(id: number) {
    try { await api.put(`/refunds/${id}/approve`); toast.success('Refund approved'); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }
  async function reject(id: number) {
    try { await api.put(`/refunds/${id}/reject`); toast.success('Refund rejected'); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Refunds &amp; chargebacks</h1>
        <p className="text-sm text-gray-500">Approve or reject customer refund requests (escrow-sourced).</p>
      </div>
      <Card title="Refund requests">
        {items.length === 0 ? (
          <p className="text-sm text-gray-500">No refund requests.</p>
        ) : (
          <div className="space-y-2">
            {items.map((r) => (
              <div key={r.id} className="rounded-lg border border-gray-100 p-3 flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-900">{r.order.order_number} · {formatNaira(Number(r.amount))}</p>
                  <p className="text-xs text-gray-500">{r.reason}</p>
                  <p className="text-xs text-gray-400">{formatDate(r.created_at)} · {r.status}</p>
                </div>
                {r.status === 'PENDING' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => approve(r.id)}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => reject(r.id)}>Reject</Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function RefundsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Refunds />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
