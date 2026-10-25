'use client';

import { useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { Shipment } from '@/types/session3.types';
import { formatDate } from '@/lib/constants';
import api from '@/lib/api';
import toast from 'react-hot-toast';

const STEPS = ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export default function OrderTracking({ shipment }: { shipment: Shipment }) {
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const canManage = Boolean(role && ['DELIVERY', 'ADMIN', 'SUPER_ADMIN'].includes(role));
  const [current, setCurrent] = useState(shipment);
  const stepIndex = STEPS.indexOf(current.status);

  async function advance(status: string) {
    try {
      const res = await api.put(`/shipments/${current.id}/status`, { status, note: 'Status updated' });
      setCurrent(res.data.data);
      toast.success(`Shipment marked ${status.replace(/_/g, ' ').toLowerCase()}`);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Update failed');
    }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-gray-900">📦 {current.tracking_number}</h3>
          <p className="text-sm text-gray-500">Order {current.order?.order_number} · Status: <span className="font-medium text-gray-700">{current.status.replace(/_/g, ' ')}</span></p>
        </div>
        {current.status === 'DELIVERED' && (
          <span className="bg-green-100 text-green-700 text-xs font-semibold px-3 py-1 rounded-full">✓ Delivered {current.delivered_at ? formatDate(current.delivered_at) : ''}</span>
        )}
      </div>

      {/* Progress stepper */}
      <div className="mt-4 flex items-center">
        {STEPS.map((step, i) => (
          <div key={step} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                i < stepIndex ? 'bg-green-500 text-white' : i === stepIndex ? 'bg-primary-600 text-white ring-4 ring-primary-100' : 'bg-gray-200 text-gray-500'
              }`}>
                {i < stepIndex ? '✓' : i + 1}
              </div>
              <span className="mt-1 text-[10px] text-gray-500 hidden sm:block">{step.replace(/_/g, ' ')}</span>
            </div>
            {i < STEPS.length - 1 && <div className={`flex-1 h-0.5 mx-1 ${i < stepIndex ? 'bg-green-500' : 'bg-gray-200'}`} />}
          </div>
        ))}
      </div>

      {/* Proof of delivery */}
      {current.proof_image_url && (
        <div className="mt-4">
          <div className="text-sm font-medium text-gray-700 mb-1">Proof of delivery</div>
          {/* Intrinsic max-height evidence photo — raw img preserves aspect. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- intrinsic evidence photo */}
          <img src={current.proof_image_url} alt="Proof of delivery" className="rounded-lg max-h-40" />
        </div>
      )}

      {/* Timeline */}
      {(current.status_history ?? []).length > 0 && (
        <div className="mt-4 border-t border-gray-100 pt-3 space-y-2">
          {(current.status_history ?? []).slice().reverse().map((h) => (
            <div key={h.id} className="flex items-start gap-2 text-sm">
              <span className="mt-1 w-2 h-2 rounded-full bg-primary-400 shrink-0" />
              <div>
                <span className="font-medium">{h.status.replace(/_/g, ' ')}</span>
                <span className="text-gray-400 text-xs"> · {formatDate(h.created_at)}</span>
                {h.note && <div className="text-gray-500 text-xs">{h.note}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Actions (delivery driver) */}
      {canManage && ['PENDING', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'FAILED'].includes(current.status) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {current.status === 'PENDING' && <button onClick={() => advance('ASSIGNED')} className="text-xs bg-gray-100 hover:bg-gray-200 rounded-lg px-3 py-1.5">Accept job</button>}
          {current.status === 'ASSIGNED' && <button onClick={() => advance('PICKED_UP')} className="text-xs bg-primary-600 text-white hover:bg-primary-700 rounded-lg px-3 py-1.5">Mark picked up</button>}
          {current.status === 'PICKED_UP' && <button onClick={() => advance('IN_TRANSIT')} className="text-xs bg-primary-600 text-white hover:bg-primary-700 rounded-lg px-3 py-1.5">Start transit</button>}
          {current.status === 'IN_TRANSIT' && <button onClick={() => advance('OUT_FOR_DELIVERY')} className="text-xs bg-primary-600 text-white hover:bg-primary-700 rounded-lg px-3 py-1.5">Out for delivery</button>}
          {current.status === 'OUT_FOR_DELIVERY' && (
            <button onClick={() => advance('DELIVERED')} className="text-xs bg-green-600 text-white hover:bg-green-700 rounded-lg px-3 py-1.5">
              ✓ Confirm delivery
            </button>
          )}
          {current.status === 'FAILED' && <button onClick={() => advance('ASSIGNED')} className="text-xs bg-gray-100 hover:bg-gray-200 rounded-lg px-3 py-1.5">Re-assign</button>}
        </div>
      )}
    </div>
  );
}
