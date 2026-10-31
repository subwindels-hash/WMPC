'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, type SupplierRow, type RetailBranchRow, type LocationInventoryRow } from '@/lib/retailApi';

export default function RetailSuppliersPage() {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [inventory, setInventory] = useState<LocationInventoryRow[]>([]);
  const [showSupplier, setShowSupplier] = useState(false);
  const [showPo, setShowPo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sf, setSf] = useState({ name: '', code: '', contactName: '', contactEmail: '', contactPhone: '' });
  const [po, setPo] = useState<{ supplierId: number; branchId: number; notes: string; items: Array<{ productId: number; quantity: number; unitCost: number }> }>({
    supplierId: 0, branchId: 0, notes: '', items: [],
  });

  const load = useCallback(async () => {
    const [s, b, inv] = await Promise.all([
      retailApi.suppliers().catch(() => [] as SupplierRow[]),
      retailApi.branches().catch(() => [] as RetailBranchRow[]),
      retailApi.inventory().catch(() => [] as LocationInventoryRow[]),
    ]);
    setSuppliers(s); setBranches(b); setInventory(inv);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-gray-900">Suppliers</h2>
          <p className="text-sm text-gray-500">Register suppliers, raise purchase orders, receive goods into branch stock.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowPo(true)} className="rounded-lg border border-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50" disabled={suppliers.length === 0}>+ Purchase order</button>
          <button onClick={() => setShowSupplier(true)} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800">+ New supplier</button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {suppliers.map((s) => (
          <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-gray-900">{s.name}</h3>
              <span className="font-mono text-xs text-gray-400">{s.code}</span>
            </div>
            <div className="mt-1 text-sm text-gray-500">{s.contact_name ?? '—'}</div>
            <div className="text-xs text-gray-400">{[s.contact_email, s.contact_phone].filter(Boolean).join(' · ')}</div>
            <div className="mt-2 flex items-center justify-between text-xs">
              <span className="rounded bg-gray-100 px-1.5 py-0.5 font-semibold">{s.payment_terms}</span>
              <span className="text-gray-400">{s._count?.purchase_orders ?? 0} PO(s)</span>
            </div>
          </div>
        ))}
        {suppliers.length === 0 && <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-400 md:col-span-2 lg:col-span-3">No suppliers yet.</div>}
      </div>

      {showSupplier && (
        <Modal title="New supplier" onClose={() => setShowSupplier(false)}>
          {([['name', 'Supplier name'], ['code', 'Code (optional)'], ['contactName', 'Contact name'], ['contactEmail', 'Contact email'], ['contactPhone', 'Contact phone']] as const).map(([k, label]) => (
            <label key={k} className="mb-2 block text-sm">{label}
              <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={(sf as Record<string, string>)[k]} onChange={(e) => setSf((f) => ({ ...f, [k]: e.target.value }))} />
            </label>
          ))}
          <button
            disabled={busy || !sf.name}
            onClick={async () => {
              setBusy(true);
              try {
                await retailApi.createSupplier(sf);
                toast.success('Supplier created');
                setShowSupplier(false);
                setSf({ name: '', code: '', contactName: '', contactEmail: '', contactPhone: '' });
                await load();
              } catch (e) {
                toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
              } finally { setBusy(false); }
            }}
            className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
          >
            Create supplier
          </button>
        </Modal>
      )}

      {showPo && (
        <Modal title="New purchase order" onClose={() => setShowPo(false)}>
          <label className="mb-2 block text-sm">Supplier
            <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={po.supplierId} onChange={(e) => setPo((p) => ({ ...p, supplierId: Number(e.target.value) }))}>
              <option value={0}>Select…</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="mb-2 block text-sm">Receive at branch
            <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={po.branchId} onChange={(e) => setPo((p) => ({ ...p, branchId: Number(e.target.value) }))}>
              <option value={0}>Select…</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <div className="mb-2 max-h-48 space-y-2 overflow-y-auto">
            {po.items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2 text-sm">
                <select className="flex-1 rounded-md border border-gray-300 px-2 py-1.5" value={item.productId} onChange={(e) => setPo((p) => ({ ...p, items: p.items.map((it, i) => (i === idx ? { ...it, productId: Number(e.target.value) } : it)) }))}>
                  <option value={0}>Product…</option>
                  {inventory.filter((r, i, arr) => arr.findIndex((x) => x.product_id === r.product_id) === i).map((r) => <option key={r.product_id} value={r.product_id}>{r.product_name}</option>)}
                </select>
                <input type="number" min={1} placeholder="Qty" className="w-16 rounded-md border border-gray-300 px-2 py-1.5" value={item.quantity || ''} onChange={(e) => setPo((p) => ({ ...p, items: p.items.map((it, i) => (i === idx ? { ...it, quantity: Number(e.target.value) } : it)) }))} />
                <input type="number" min={0} step="0.01" placeholder="Cost" className="w-20 rounded-md border border-gray-300 px-2 py-1.5" value={item.unitCost || ''} onChange={(e) => setPo((p) => ({ ...p, items: p.items.map((it, i) => (i === idx ? { ...it, unitCost: Number(e.target.value) } : it)) }))} />
                <button className="text-rose-500" onClick={() => setPo((p) => ({ ...p, items: p.items.filter((_, i) => i !== idx) }))}>✕</button>
              </div>
            ))}
            <button className="text-sm font-semibold text-primary-700" onClick={() => setPo((p) => ({ ...p, items: [...p.items, { productId: 0, quantity: 1, unitCost: 0 }] }))}>+ Add line</button>
          </div>
          <button
            disabled={busy || !po.supplierId || !po.branchId || po.items.length === 0 || po.items.some((i) => !i.productId || !i.quantity)}
            onClick={async () => {
              setBusy(true);
              try {
                await retailApi.createPurchaseOrder(po);
                toast.success('Purchase order created (DRAFT) — submit + approve to receive');
                setShowPo(false);
                setPo({ supplierId: 0, branchId: 0, notes: '', items: [] });
                window.location.href = '/vendor/retail/purchase-orders';
              } catch (e) {
                toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
              } finally { setBusy(false); }
            }}
            className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
          >
            Create draft PO
          </button>
        </Modal>
      )}
      <p className="text-xs text-gray-400">Supplier payments are NEVER recorded as paid without confirmed evidence — the PO flow tracks goods, not cash-out.</p>
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="w-full max-w-lg rounded-xl bg-white p-6">
        <div className="mb-4 flex items-center justify-between"><h3 className="font-bold text-gray-900">{title}</h3><button onClick={onClose} className="text-gray-400">✕</button></div>
        {children}
      </div>
    </div>
  );
}
