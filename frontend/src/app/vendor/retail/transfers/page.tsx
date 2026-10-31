'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, when, type TransferRow, type RetailBranchRow, type LocationInventoryRow } from '@/lib/retailApi';

const FLOW = ['PENDING', 'APPROVED', 'IN_TRANSIT', 'RECEIVED'] as const;

export default function StockTransfersPage() {
  const [transfers, setTransfers] = useState<TransferRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [inventory, setInventory] = useState<LocationInventoryRow[]>([]);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ fromBranchId: 0, toBranchId: 0, notes: '', items: [] as Array<{ productId: number; quantity: number }> });

  const load = useCallback(async () => {
    const [t, b, inv] = await Promise.all([
      retailApi.transfers().catch(() => [] as TransferRow[]),
      retailApi.branches().catch(() => [] as RetailBranchRow[]),
      retailApi.inventory().catch(() => [] as LocationInventoryRow[]),
    ]);
    setTransfers(t); setBranches(b); setInventory(inv);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const advance = async (id: number, action: 'APPROVE' | 'DISPATCH' | 'RECEIVE' | 'CANCEL') => {
    try {
      await retailApi.advanceTransfer(id, action);
      toast.success(`${action} done`);
      await load();
    } catch (e) {
      toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
    }
  };

  const sourceRows = inventory.filter((r) => r.branch_id === form.fromBranchId && r.available > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-gray-900">Stock Transfers (branch → branch)</h2>
          <p className="text-sm text-gray-500">Dispatch deducts the source branch; receiving credits the destination. Both write movement ledger rows.</p>
        </div>
        <button onClick={() => setShow(true)} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800" disabled={branches.length < 2}>+ New transfer</button>
      </div>

      <div className="space-y-3">
        {transfers.map((t) => {
          const stage = FLOW.indexOf(t.status as (typeof FLOW)[number]);
          return (
            <div key={t.id} className="rounded-xl border border-gray-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold">{t.transfer_number}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t.status === 'RECEIVED' ? 'bg-emerald-50 text-emerald-700' : t.status === 'CANCELLED' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700'}`}>{t.status}</span>
                  </div>
                  <div className="text-sm text-gray-500">{t.from_branch.name} → {t.to_branch.name} · {when(t.created_at)}</div>
                </div>
                <div className="flex items-center gap-1">
                  {FLOW.map((s, i) => (
                    <span key={s} className={`h-2 w-10 rounded ${stage >= 0 && i <= stage && t.status !== 'CANCELLED' ? 'bg-emerald-400' : 'bg-gray-200'}`} title={s} />
                  ))}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                {t.items.map((i) => (
                  <span key={i.id}>{i.product_name}: <b>{i.quantity}</b>{i.quantity_received ? ` (received ${i.quantity_received})` : ''}</span>
                ))}
              </div>
              <div className="mt-3 flex gap-2">
                {t.status === 'PENDING' && <>
                  <button onClick={() => void advance(t.id, 'APPROVE')} className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500">Approve</button>
                  <button onClick={() => void advance(t.id, 'CANCEL')} className="rounded bg-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600">Cancel</button>
                </>}
                {t.status === 'APPROVED' && <button onClick={() => void advance(t.id, 'DISPATCH')} className="rounded bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500">Dispatch (deduct source)</button>}
                {t.status === 'IN_TRANSIT' && <button onClick={() => void advance(t.id, 'RECEIVE')} className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">Receive at destination</button>}
              </div>
            </div>
          );
        })}
        {transfers.length === 0 && <div className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">No transfers yet.</div>}
      </div>

      {show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
          
          onClick={(e) => { if (e.target === e.currentTarget) setShow(false); }}
          
          onKeyDown={(e) => { if (e.key === 'Escape') setShow(false); }}>
          
          <div className="w-full max-w-lg rounded-xl bg-white p-6">
            <h3 className="mb-4 font-bold">New stock transfer</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">From
                <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.fromBranchId} onChange={(e) => setForm((f) => ({ ...f, fromBranchId: Number(e.target.value) }))}>
                  <option value={0}>Select…</option>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
              <label className="text-sm">To
                <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.toBranchId} onChange={(e) => setForm((f) => ({ ...f, toBranchId: Number(e.target.value) }))}>
                  <option value={0}>Select…</option>
                  {branches.filter((b) => b.id !== form.fromBranchId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
            </div>
            <div className="mt-3 max-h-52 space-y-2 overflow-y-auto">
              {sourceRows.map((r) => {
                const picked = form.items.find((i) => i.productId === r.product_id);
                return (
                  <div key={r.product_id} className="flex items-center gap-2 text-sm">
                    <span className="flex-1">{r.product_name} <span className="text-xs text-gray-400">({r.available} avail)</span></span>
                    <input type="number" min={0} max={r.available} placeholder="0" className="w-20 rounded-md border border-gray-300 px-2 py-1.5" value={picked?.quantity || ''} onChange={(e) => setForm((f) => {
                      const q = Number(e.target.value);
                      const items = q > 0
                        ? [...f.items.filter((i) => i.productId !== r.product_id), { productId: r.product_id, quantity: q }]
                        : f.items.filter((i) => i.productId !== r.product_id);
                      return { ...f, items };
                    })} />
                  </div>
                );
              })}
              {form.fromBranchId > 0 && sourceRows.length === 0 && <p className="text-xs text-gray-400">No stock available at the source branch.</p>}
            </div>
            <button
              disabled={!form.fromBranchId || !form.toBranchId || form.items.length === 0}
              onClick={async () => {
                try {
                  await retailApi.createTransfer(form);
                  toast.success('Transfer created (PENDING approval)');
                  setShow(false);
                  setForm({ fromBranchId: 0, toBranchId: 0, notes: '', items: [] });
                  await load();
                } catch (e) {
                  toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                }
              }}
              className="mt-4 w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              Create transfer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
