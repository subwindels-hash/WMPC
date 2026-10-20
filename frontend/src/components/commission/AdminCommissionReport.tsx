'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import { formatNaira, formatDate } from '@/lib/constants';

interface AdminCommissionRecord {
  id: number;
  order_id: number;
  order_amount: string;
  commission_rate: string;
  commission_amount: string;
  status: 'PENDING' | 'PAID' | 'VOID';
  created_at: string;
  vendor: { id: number; email: string; vendor_profile: { business_name: string } | null } | null;
  order: { order_number: string } | null;
}

/**
 * Platform-wide commission console for the Admin dashboard.
 *
 * The vendor-facing CommissionReport reads /commissions/vendor/summary,
 * which is scoped to the caller — rendering it for an admin showed the
 * admin's own (empty) vendor summary. This component reads the admin
 * console endpoint instead (GET /commissions/admin/records, admin:manage).
 */
export default function AdminCommissionReport() {
  const [records, setRecords] = useState<AdminCommissionRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'PAID' | 'VOID'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/commissions/admin/records', {
        params: { limit: 100, ...(statusFilter !== 'ALL' ? { status: statusFilter } : {}) },
      });
      setRecords(Array.isArray(res.data?.data) ? res.data.data : []);
      setTotal(res.data?.meta?.pagination?.total ?? (Array.isArray(res.data?.data) ? res.data.data.length : 0));
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Commission records could not be loaded.');
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    const sum = (status: string) =>
      records.filter((r) => r.status === status).reduce((acc, r) => acc + Number(r.commission_amount || 0), 0);
    return {
      pending: sum('PENDING'),
      pendingCount: records.filter((r) => r.status === 'PENDING').length,
      paid: sum('PAID'),
      paidCount: records.filter((r) => r.status === 'PAID').length,
    };
  }, [records]);

  const truncated = total > records.length;

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Pending commission</div>
          <div className="text-2xl font-bold text-amber-600">{loading ? '…' : formatNaira(totals.pending)}</div>
          <div className="text-xs text-gray-400">{totals.pendingCount} orders{truncated ? ' (in latest 100)' : ''}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Paid commission</div>
          <div className="text-2xl font-bold text-green-600">{loading ? '…' : formatNaira(totals.paid)}</div>
          <div className="text-xs text-gray-400">{totals.paidCount} orders{truncated ? ' (in latest 100)' : ''}</div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-gray-900">Commission records{total ? ` (${total})` : ''}</h3>
          <label className="text-sm text-gray-600">
            Status{' '}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="ml-1 rounded-lg border border-gray-300 px-2 py-1 text-sm"
            >
              <option value="ALL">All</option>
              <option value="PENDING">Pending</option>
              <option value="PAID">Paid</option>
              <option value="VOID">Void</option>
            </select>
          </label>
        </div>
        {loading ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
        ) : records.length === 0 ? (
          <p className="text-sm text-gray-500">No commission records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2">Order</th>
                  <th>Vendor</th>
                  <th>Order amount</th>
                  <th>Rate</th>
                  <th>Commission</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id} className="border-b last:border-0">
                    <td className="py-2">{r.order?.order_number || `#${r.order_id}`}</td>
                    <td className="py-2 text-gray-600">{r.vendor?.vendor_profile?.business_name || r.vendor?.email || '—'}</td>
                    <td className="py-2">{formatNaira(Number(r.order_amount))}</td>
                    <td className="py-2">{r.commission_rate}%</td>
                    <td className="py-2 font-medium">{formatNaira(Number(r.commission_amount))}</td>
                    <td className="py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${r.status === 'PAID' ? 'bg-green-100 text-green-700' : r.status === 'VOID' ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-700'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2 text-gray-500">{formatDate(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {truncated && (
          <p className="mt-2 text-xs text-gray-400">Showing the latest {records.length} of {total} records.</p>
        )}
      </div>
    </div>
  );
}
