'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, naira, when, type RetailReturnRow, type PosTransactionRow } from '@/lib/retailApi';

export default function RetailReturnsPage() {
  const [returns, setReturns] = useState<RetailReturnRow[]>([]);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [found, setFound] = useState<PosTransactionRow | null>(null);

  const load = useCallback(async () => {
    setReturns(await retailApi.returns().catch(() => [] as RetailReturnRow[]));
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast.success(msg); await load(); }
    catch (e) { toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed'); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-black text-gray-900">Returns &amp; Refunds</h2>
        <p className="text-sm text-gray-500">Unified returns for POS receipts and online orders. Stock returns to inventory ONLY when inspection marks goods resalable.</p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <h3 className="mb-2 font-bold">Look up a POS receipt</h3>
        <div className="flex gap-2">
          <input className="flex-1 rounded-md border border-gray-300 px-3 py-2 text-sm" placeholder="Transaction number (POS-20261031-…)" value={receiptSearch} onChange={(e) => setReceiptSearch(e.target.value)} />
          <button
            onClick={async () => {
              try {
                const rows = await retailApi.searchReceipts({ transactionNumber: receiptSearch.trim(), limit: 1 });
                setFound(rows[0] ?? null);
                if (!rows.length) toast.error('Receipt not found');
              } catch { toast.error('Lookup failed'); }
            }}
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Find receipt
          </button>
        </div>
        {found && (
          <div className="mt-3 rounded-lg bg-gray-50 p-3 text-sm">
            <b>{found.transaction_number}</b> · {naira(found.total)} · {when(found.created_at)} · {found.items.length} line(s)
            <div className="mt-2 flex flex-wrap gap-2">
              {found.items.map((i) => (
                <button
                  key={i.id}
                  disabled={i.returned_quantity >= i.quantity}
                  onClick={async () => {
                    try {
                      await retailApi.createReturn({
                        posTransactionId: found.id,
                        branchId: found.branch.id,
                        reason: 'Customer return',
                        items: [{ product_id: i.product_id, quantity: 1, posTransactionItemId: i.id }],
                      });
                      toast.success('Return requested — needs approval');
                      await load();
                    } catch (e) {
                      toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                    }
                  }}
                  className="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-semibold hover:border-rose-400 disabled:opacity-40"
                >
                  Return 1 × {i.product_name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-3">
        {returns.map((r) => (
          <div key={r.id} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">{r.return_number}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${r.status === 'REFUNDED' || r.status === 'RESTOCKED' ? 'bg-emerald-50 text-emerald-700' : r.status === 'REJECTED' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>{r.status}</span>
                  <span className="text-xs text-gray-400">{r.type}</span>
                </div>
                <div className="text-sm text-gray-500">{r.reason} · refund {naira(r.refund_total)} · {when(r.created_at)}</div>
                {r.resalable !== null && (
                  <div className="text-xs font-semibold text-gray-500">Inspection: {r.resalable ? 'RESALABLE → restocked' : 'NOT resalable → held as damaged'}{r.inspection_notes ? ` — ${r.inspection_notes}` : ''}</div>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {r.items.map((i) => (
                  <span key={i.id} className="rounded bg-gray-100 px-1.5 py-0.5 text-xs">{i.quantity} × {i.product_name}</span>
                ))}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {r.status === 'REQUESTED' && <>
                <button onClick={() => void act(() => retailApi.approveReturn(r.id, true), 'Approved')} className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                <button onClick={() => void act(() => retailApi.approveReturn(r.id, false, 'Rejected at review'), 'Rejected')} className="rounded bg-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600">Reject</button>
              </>}
              {r.status === 'APPROVED' && <>
                <button onClick={() => void act(() => retailApi.inspectReturn(r.id, true, 'Sellable, sealed'), 'Inspected & restocked')} className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Inspect → resalable</button>
                <button onClick={() => void act(() => retailApi.inspectReturn(r.id, false, 'Damaged packaging'), 'Marked damaged (not restocked)')} className="rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white">Inspect → damaged</button>
              </>}
              {['APPROVED', 'INSPECTED', 'RESTOCKED'].includes(r.status) && (
                <button onClick={() => void act(() => retailApi.refundReturn(r.id, { method: 'CASH', simulatedConfirm: true }), 'Refund confirmed')} className="rounded bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white">Process refund (cash)</button>
              )}
            </div>
          </div>
        ))}
        {returns.length === 0 && <div className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">No returns recorded.</div>}
      </div>

      <p className="text-xs text-gray-400">
        Non-cash refunds stay PENDING until the payment provider independently confirms — this console never reports a refund as successful before confirmation.
      </p>
    </div>
  );
}
