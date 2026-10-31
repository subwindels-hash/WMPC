'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, naira, when, type PurchaseOrderRow, type LocationInventoryRow } from '@/lib/retailApi';

const STATUS_STYLE: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  SUBMITTED: 'bg-sky-50 text-sky-700',
  APPROVED: 'bg-indigo-50 text-indigo-700',
  PARTIALLY_RECEIVED: 'bg-amber-50 text-amber-700',
  RECEIVED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-red-50 text-red-600',
};

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrderRow[]>([]);
  const [inventory, setInventory] = useState<LocationInventoryRow[]>([]);
  const [receiving, setReceiving] = useState<PurchaseOrderRow | null>(null);
  const [receipts, setReceipts] = useState<Record<number, number>>({});

  const load = useCallback(async () => {
    const [p, inv] = await Promise.all([
      retailApi.purchaseOrders().catch(() => [] as PurchaseOrderRow[]),
      retailApi.inventory().catch(() => [] as LocationInventoryRow[]),
    ]);
    setOrders(p);
    setInventory(inv);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (id: number, action: 'SUBMIT' | 'APPROVE' | 'CANCEL') => {
    try {
      await retailApi.advancePurchaseOrder(id, action);
      toast.success(`PO ${action.toLowerCase()}d`);
      await load();
    } catch (e) {
      toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-gray-900">Purchase Orders</h2>
          <p className="text-sm text-gray-500">DRAFT → SUBMITTED → APPROVED → (PARTIALLY) RECEIVED. Receiving credits branch stock with a PURCHASE_RECEIVED movement.</p>
        </div>
        <a href="/vendor/retail/suppliers" className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800">+ New PO</a>
      </div>

      <div className="space-y-3">
        {orders.map((po) => (
          <div key={po.id} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">{po.po_number}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${STATUS_STYLE[po.status] ?? 'bg-gray-100'}`}>{po.status}</span>
                </div>
                <div className="text-sm text-gray-500">{po.supplier.name} → {po.branch.name} · created {when(po.created_at)}</div>
              </div>
              <div className="text-right">
                <div className="font-black">{naira(po.total)}</div>
                <div className="text-xs text-gray-400">{po.currency}</div>
              </div>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="text-left uppercase text-gray-400"><tr><th className="py-1">Product</th><th>Ordered</th><th>Received</th><th className="text-right">Unit cost</th></tr></thead>
                <tbody>
                  {po.items.map((i) => (
                    <tr key={i.id} className="border-t border-gray-50">
                      <td className="py-1.5 font-semibold">{i.product_name}</td>
                      <td>{i.quantity_ordered}</td>
                      <td className={i.quantity_received >= i.quantity_ordered ? 'text-emerald-600 font-bold' : i.quantity_received > 0 ? 'text-amber-600 font-bold' : ''}>{i.quantity_received}</td>
                      <td className="text-right">{naira(i.unit_cost)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {po.status === 'DRAFT' && <button onClick={() => void act(po.id, 'SUBMIT')} className="rounded bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500">Submit</button>}
              {po.status === 'SUBMITTED' && <button onClick={() => void act(po.id, 'APPROVE')} className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500">Approve</button>}
              {['APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status) && (
                <button onClick={() => { setReceiving(po); setReceipts(Object.fromEntries(po.items.map((i) => [i.product_id, Math.max(0, i.quantity_ordered - i.quantity_received)]))); }} className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
                  Receive goods
                </button>
              )}
              {['DRAFT', 'SUBMITTED'].includes(po.status) && <button onClick={() => void act(po.id, 'CANCEL')} className="rounded bg-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-600 hover:bg-gray-300">Cancel</button>}
            </div>
          </div>
        ))}
        {orders.length === 0 && <div className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-400">No purchase orders yet.</div>}
      </div>

      {receiving && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
          
          onClick={(e) => { if (e.target === e.currentTarget) setReceiving(null); }}
          
          onKeyDown={(e) => { if (e.key === 'Escape') setReceiving(null); }}>
          
          <div className="w-full max-w-lg rounded-xl bg-white p-6">
            <h3 className="mb-3 font-bold">Receive — {receiving.po_number}</h3>
            <p className="mb-3 text-xs text-gray-500">Enter quantities received this delivery. Partial receipts are allowed; discrepancies are flagged.</p>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {receiving.items.map((i) => {
                const outstanding = Math.max(0, i.quantity_ordered - i.quantity_received);
                return (
                  <div key={i.id} className="flex items-center gap-2 text-sm">
                    <span className="flex-1">{i.product_name} <span className="text-xs text-gray-400">(outstanding {outstanding})</span></span>
                    <input type="number" min={0} max={outstanding} className="w-20 rounded-md border border-gray-300 px-2 py-1.5" value={receipts[i.product_id] ?? 0} onChange={(e) => setReceipts((r) => ({ ...r, [i.product_id]: Number(e.target.value) }))} />
                  </div>
                );
              })}
            </div>
            <button
              onClick={async () => {
                try {
                  const body = {
                    receipts: Object.entries(receipts)
                      .filter(([, q]) => q > 0)
                      .map(([pid, q]) => ({ productId: Number(pid), quantity: q })),
                  };
                  if (body.receipts.length === 0) { toast.error('Enter at least one quantity'); return; }
                  const r = await retailApi.receivePurchaseOrder(receiving.id, body);
                  toast.success(r.fullyReceived ? 'PO fully received — stock updated' : 'Partial receipt recorded');
                  setReceiving(null);
                  await load();
                } catch (e) {
                  toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                }
              }}
              className="mt-4 w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              Confirm receipt &amp; update inventory
            </button>
          </div>
        </div>
      )}
      <p className="text-xs text-gray-400">{inventory.length} inventory line(s) available across branches.</p>
    </div>
  );
}
