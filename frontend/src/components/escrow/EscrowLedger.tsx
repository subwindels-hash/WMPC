'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import Loading from '@/components/ui/Loading';
import Button from '@/components/ui/Button';

export default function EscrowLedger() {
  const [records, setRecords] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [recRes, statRes] = await Promise.all([
          api.get('/escrow?limit=20'),
          api.get('/escrow/stats'),
        ]);
        setRecords(recRes.data.data);
        setStats(statRes.data.data);
      } catch (err) {
        console.error('Failed to load escrow:', err);
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, []);

  const fmt = (val: any) => `₦${Number(val || 0).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

  const statusVariant = (s: string) => {
    switch (s) {
      case 'HELD': return 'warning';
      case 'RELEASED': return 'success';
      case 'REFUNDED': return 'info';
      case 'FROZEN': return 'danger';
      default: return 'default';
    }
  };

  if (isLoading) return <Loading text="Loading escrow..." />;

  return (
    <div className="space-y-6">
      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-yellow-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{fmt(stats.totalHeld)}</p>
            <p className="text-sm text-gray-500">Held in Escrow</p>
          </div>
          <div className="bg-green-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{fmt(stats.totalReleased)}</p>
            <p className="text-sm text-gray-500">Released</p>
          </div>
          <div className="bg-blue-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{fmt(stats.totalRefunded)}</p>
            <p className="text-sm text-gray-500">Refunded</p>
          </div>
          <div className="bg-red-50 rounded-xl p-4">
            <p className="text-2xl font-bold">{stats.countFrozen || 0}</p>
            <p className="text-sm text-gray-500">Frozen</p>
          </div>
        </div>
      )}

      {/* Table */}
      <Card title="Escrow Ledger" subtitle="All escrow records">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-2 px-2 font-medium text-gray-500">Order</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Customer</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Vendor</th>
                <th className="text-right py-2 px-2 font-medium text-gray-500">Amount</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Status</th>
                <th className="text-left py-2 px-2 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r: any) => (
                <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="py-2 px-2 font-medium">{r.order?.order_number || `#${r.order_id}`}</td>
                  <td className="py-2 px-2 text-gray-500">
                    {r.order?.customer ? `${r.order.customer.first_name} ${r.order.customer.last_name}` : '—'}
                  </td>
                  <td className="py-2 px-2 text-gray-500">
                    {r.order?.vendor ? `${r.order.vendor.first_name} ${r.order.vendor.last_name}` : '—'}
                  </td>
                  <td className="py-2 px-2 text-right font-medium">{fmt(r.amount_held)}</td>
                  <td className="py-2 px-2"><Badge variant={statusVariant(r.status) as any}>{r.status}</Badge></td>
                  <td className="py-2 px-2">
                    {r.status === 'HELD' && (
                      <div className="flex gap-1">
                        <Button size="sm" variant="primary" onClick={async () => {
                          await api.post(`/escrow/${r.id}/release`, { reason: 'Manual release' });
                          window.location.reload();
                        }}>Release</Button>
                        <Button size="sm" variant="danger" onClick={async () => {
                          await api.post(`/escrow/${r.id}/refund`, { reason: 'Manual refund' });
                          window.location.reload();
                        }}>Refund</Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
