'use client';

import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchCommissionSummary } from '@/store/session3Slices';
import { formatNaira, formatDate } from '@/lib/constants';

export default function CommissionReport() {
  const dispatch = useDispatch();
  const { records, totals } = useSelector((state: RootState) => state.commission);

  useEffect(() => {
    dispatch(fetchCommissionSummary() as never);
  }, [dispatch]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Pending commission</div>
          <div className="text-2xl font-bold text-amber-600">{formatNaira(Number(totals.pending))}</div>
          <div className="text-xs text-gray-400">{totals.pendingCount} orders</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Paid commission</div>
          <div className="text-2xl font-bold text-green-600">{formatNaira(Number(totals.paid))}</div>
          <div className="text-xs text-gray-400">{totals.paidCount} orders</div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Commission records</h3>
        {records.length === 0 ? (
          <p className="text-sm text-gray-500">No commission records yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2">Order</th>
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
                    <td className="py-2">{formatNaira(Number(r.order_amount))}</td>
                    <td className="py-2">{r.commission_rate}%</td>
                    <td className="py-2 font-medium">{formatNaira(Number(r.commission_amount))}</td>
                    <td className="py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${r.status === 'PAID' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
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
      </div>
    </div>
  );
}
