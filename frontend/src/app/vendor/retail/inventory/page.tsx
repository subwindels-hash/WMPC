'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, naira, when, type LocationInventoryRow, type MovementRow, type RetailBranchRow } from '@/lib/retailApi';

type Tab = 'stock' | 'movements' | 'adjust';

export default function RetailInventoryPage() {
  const [tab, setTab] = useState<Tab>('stock');
  const [rows, setRows] = useState<LocationInventoryRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [branchId, setBranchId] = useState(0);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);
  const [adjust, setAdjust] = useState({ productId: 0, branchId: 0, onHand: '', costPrice: '', reason: '' });

  const load = useCallback(async () => {
    const [inv, mv, br] = await Promise.all([
      retailApi.inventory({ branchId: branchId || undefined, search: search || undefined, lowStock: lowOnly || undefined }).catch(() => [] as LocationInventoryRow[]),
      retailApi.movements({ branchId: branchId || undefined, limit: 100 }).catch(() => [] as MovementRow[]),
      retailApi.branches().catch(() => [] as RetailBranchRow[]),
    ]);
    setRows(inv); setMovements(mv); setBranches(br);
  }, [branchId, search, lowOnly]);

  useEffect(() => { const t = setTimeout(() => void load(), 200); return () => clearTimeout(t); }, [load]);

  const totals = rows.reduce(
    (acc, r) => ({
      units: acc.units + r.on_hand,
      available: acc.available + r.available,
      reserved: acc.reserved + r.reserved,
      damaged: acc.damaged + r.damaged,
      value: acc.value + r.available * Number(r.cost_price ?? 0),
    }),
    { units: 0, available: 0, reserved: 0, damaged: 0, value: 0 },
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black text-gray-900">Inventory — Branch-level, authoritative</h2>
        <div className="flex rounded-lg bg-gray-100 p-1 text-sm font-semibold">
          {(['stock', 'movements', 'adjust'] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-md px-3 py-1.5 capitalize ${tab === t ? 'bg-white shadow' : 'text-gray-500'}`}>{t}</button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[['Total units', totals.units], ['Available', totals.available], ['Reserved', totals.reserved], ['Damaged', totals.damaged], ['Lines', rows.length]].map(([l, v]) => (
          <div key={String(l)} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="text-xs font-semibold uppercase text-gray-500">{l}</div>
            <div className="text-xl font-black text-gray-900">{Number(v).toLocaleString()}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <select className="rounded-md border border-gray-300 px-3 py-2 text-sm" value={branchId} onChange={(e) => setBranchId(Number(e.target.value))}>
          <option value={0}>All branches</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name} ({b.code})</option>)}
        </select>
        <input className="rounded-md border border-gray-300 px-3 py-2 text-sm" placeholder="Search product / SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only
        </label>
      </div>

      {tab === 'stock' && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr><th className="px-4 py-2">Product</th><th className="px-4 py-2">Branch</th><th className="px-4 py-2 text-right">On hand</th><th className="px-4 py-2 text-right">Reserved</th><th className="px-4 py-2 text-right">Available</th><th className="px-4 py-2 text-right">Cost</th><th className="px-4 py-2">Status</th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-gray-100">
                  <td className="px-4 py-2"><div className="font-semibold">{r.product_name}</div><div className="font-mono text-xs text-gray-400">{r.product?.sku ?? '—'}</div></td>
                  <td className="px-4 py-2 text-xs">{r.branch.name}</td>
                  <td className="px-4 py-2 text-right font-semibold">{r.on_hand}</td>
                  <td className="px-4 py-2 text-right text-amber-600">{r.reserved}</td>
                  <td className="px-4 py-2 text-right font-black">{r.available}</td>
                  <td className="px-4 py-2 text-right">{r.cost_price ? naira(r.cost_price) : '—'}</td>
                  <td className="px-4 py-2">
                    {r.available === 0 ? <span className="rounded bg-red-50 px-1.5 py-0.5 text-xs font-bold text-red-600">OUT</span>
                      : r.available <= r.low_stock_threshold ? <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs font-bold text-amber-700">LOW</span>
                      : <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-xs font-bold text-emerald-700">OK</span>}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No branch inventory yet — set initial stock in the Adjust tab or receive a purchase order.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'movements' && (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Product</th><th className="px-4 py-2">Branch</th><th className="px-4 py-2">Movement</th><th className="px-4 py-2 text-right">Δ</th><th className="px-4 py-2 text-right">Before → After</th><th className="px-4 py-2">Audit ref</th></tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-t border-gray-100">
                  <td className="px-4 py-2 text-xs text-gray-500">{when(m.created_at)}</td>
                  <td className="px-4 py-2">{m.product?.name ?? m.product_id}</td>
                  <td className="px-4 py-2 text-xs">{m.branch.name}</td>
                  <td className="px-4 py-2"><span className={`rounded px-1.5 py-0.5 text-xs font-bold ${m.movement_type.includes('SALE') ? 'bg-blue-50 text-blue-700' : m.movement_type.includes('TRANSFER') ? 'bg-violet-50 text-violet-700' : m.movement_type.includes('RESERVATION') ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-700'}`}>{m.movement_type}</span></td>
                  <td className={`px-4 py-2 text-right font-bold ${m.quantity < 0 ? 'text-red-600' : m.quantity > 0 ? 'text-emerald-600' : 'text-gray-400'}`}>{m.quantity > 0 ? `+${m.quantity}` : m.quantity}</td>
                  <td className="px-4 py-2 text-right text-xs text-gray-500">{m.quantity_before} → {m.quantity_after}</td>
                  <td className="px-4 py-2 font-mono text-[10px] text-gray-400">{m.audit_ref}</td>
                </tr>
              ))}
              {movements.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No movements recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'adjust' && (
        <div className="max-w-lg rounded-xl border border-gray-200 bg-white p-6">
          <h3 className="mb-3 font-bold text-gray-900">Set / adjust branch stock</h3>
          <p className="mb-4 text-xs text-gray-500">Every adjustment writes a movement with quantity-before/after — nothing is silently overwritten. Downward adjustments cannot eat reserved online stock.</p>
          <label className="mb-2 block text-sm">Branch
            <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={adjust.branchId} onChange={(e) => setAdjust((a) => ({ ...a, branchId: Number(e.target.value) }))}>
              <option value={0}>Select…</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
          <label className="mb-2 block text-sm">Product (inventory line)
            <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={adjust.productId} onChange={(e) => setAdjust((a) => ({ ...a, productId: Number(e.target.value) }))}>
              <option value={0}>Select…</option>
              {rows.map((r) => <option key={r.product_id} value={r.product_id}>{r.product_name} — current {r.on_hand}</option>)}
            </select>
          </label>
          <label className="mb-2 block text-sm">New on-hand quantity
            <input type="number" min={0} className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={adjust.onHand} onChange={(e) => setAdjust((a) => ({ ...a, onHand: e.target.value }))} />
          </label>
          <label className="mb-2 block text-sm">Cost price (₦, optional — used for profit reporting)
            <input type="number" min={0} step="0.01" className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={adjust.costPrice} onChange={(e) => setAdjust((a) => ({ ...a, costPrice: e.target.value }))} />
          </label>
          <label className="mb-4 block text-sm">Reason
            <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" placeholder="Cycle count, initial stock, correction…" value={adjust.reason} onChange={(e) => setAdjust((a) => ({ ...a, reason: e.target.value }))} />
          </label>
          <button
            disabled={!adjust.branchId || !adjust.productId || adjust.onHand === ''}
            onClick={async () => {
              try {
                const r = await retailApi.setStock({
                  branchId: adjust.branchId,
                  productId: adjust.productId,
                  onHand: Number(adjust.onHand),
                  costPrice: adjust.costPrice ? Number(adjust.costPrice) : undefined,
                  reason: adjust.reason || undefined,
                });
                toast.success(`Stock set to ${r.onHand}`);
                setAdjust({ productId: 0, branchId: 0, onHand: '', costPrice: '', reason: '' });
                await load();
              } catch (e) {
                toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
              }
            }}
            className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
          >
            Save adjustment
          </button>
        </div>
      )}
    </div>
  );
}
