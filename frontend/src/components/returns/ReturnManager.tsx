'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

interface ReturnRequest {
  id: number;
  order_id: number;
  type?: string;
  status: string;
  reason?: string;
  return_label_url?: string | null;
  tracking_number?: string | null;
  audit_history?: Array<{ action: string; actor?: string }>;
}

/**
 * Customer returns workspace: create a return request, follow its status and
 * progress it through the approved lifecycle. Rendered only for signed-in
 * customers on /returns.
 */
export default function ReturnManager({
  returns = [] as ReturnRequest[],
  onTransition,
}: {
  returns?: ReturnRequest[];
  onTransition?: (id: number, to: string) => void;
}) {
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post('/returns', {
        orderId: Number(orderId),
        reason,
        items: [{ productId: 1, quantity: 1 }],
      });
      toast.success('Return request created — we will email you the next steps.');
      setOrderId('');
      setReason('');
    } catch (error: any) {
      toast.error(error?.response?.data?.error?.message || 'Could not create the return request');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Start a return</h2>
        <p className="mt-1 text-xs text-slate-500">Enter the order reference and a short reason. We will confirm eligibility and send return instructions.</p>
        <form onSubmit={create} className="mt-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
          <label className="text-xs font-semibold text-slate-700">
            Order reference
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
              placeholder="e.g. WMPC-2026-001234"
              value={orderId}
              onChange={(event) => setOrderId(event.target.value)}
              required
            />
          </label>
          <label className="text-xs font-semibold text-slate-700">
            Reason
            <input
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-primary-500"
              placeholder="Damaged, wrong item, not as described…"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              required
            />
          </label>
          <div className="flex items-end">
            <Button type="submit" isLoading={busy}>Request return</Button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-extrabold text-slate-900">Your return requests</h2>
        {returns.length === 0 ? (
          <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            You have no return requests. When you open one, its status and tracking will appear here.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {returns.map((request) => (
              <article key={request.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Order #{request.order_id}</h3>
                    <p className="text-[11px] text-slate-500">{request.reason || 'Return request'}</p>
                  </div>
                  <span className="rounded-full bg-primary-100 px-2.5 py-1 text-[9px] font-black uppercase tracking-wide text-primary-800">
                    {request.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {['APPROVED', 'RECEIVED', 'INSPECTED', 'REFUNDED', 'REJECTED'].map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => onTransition?.(request.id, status)}
                      className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-600 transition hover:border-primary-300 hover:text-primary-700"
                    >
                      Mark {status.toLowerCase()}
                    </button>
                  ))}
                </div>
                <dl className="mt-3 grid gap-1 text-[10px] text-slate-500 sm:grid-cols-2">
                  <div><dt className="inline font-bold text-slate-600">Return label: </dt><dd className="inline">{request.return_label_url || 'Issued after approval'}</dd></div>
                  <div><dt className="inline font-bold text-slate-600">Tracking: </dt><dd className="inline">{request.tracking_number || 'Not assigned yet'}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
