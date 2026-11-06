'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { vendorProductsApi, type VendorProductRow } from '@/lib/vendorProducts';
import ProductManagerNav from '@/components/products/manager/ProductManagerNav';

type Warehouse = { id: number; name: string; code: string; address: string | null; region: string | null; _count?: { items: number } };
type StockRow = { id: number; warehouse_id: number; product_id: number; quantity: number; reserved: number; bin_location: string | null; warehouse?: { name: string; code: string } };
type Transfer = { id: number; from_warehouse_id: number; to_warehouse_id: number; status: string; items: Array<{ productId: number; quantity: number }>; created_at: string };
type Movement = { id: number; type: string; quantity: number; balance_before: number; balance_after: number; note: string | null; created_at: string };

export default function InventoryPage() {
  const [products, setProducts] = useState<VendorProductRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stock, setStock] = useState<StockRow[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [historyFor, setHistoryFor] = useState<number | null>(null);
  const [history, setHistory] = useState<Movement[]>([]);
  const [whForm, setWhForm] = useState({ name: '', code: '', address: '', region: '' });
  const [assign, setAssign] = useState({ warehouseId: '', productId: '', quantity: '', binLocation: '' });
  const [transfer, setTransfer] = useState({ from: '', to: '', productId: '', quantity: '' });
  const [adjust, setAdjust] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [list, wh, st, tr] = await Promise.all([
        vendorProductsApi.list({ status: 'ALL', limit: 100, page: 1 }),
        vendorProductsApi.warehouses().catch(() => []),
        vendorProductsApi.warehouseStock().catch(() => []),
        vendorProductsApi.transfers().catch(() => []),
      ]);
      setProducts(list.items); setWarehouses(wh as Warehouse[]); setStock(st as StockRow[]); setTransfers(tr as Transfer[]);
    } catch { setError('Inventory could not be loaded.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function doAdjust(productId: number, type: 'IN' | 'OUT' | 'ADJUSTMENT') {
    const qty = Number(adjust[productId]);
    if (!Number.isInteger(qty) || qty < 0) { toast.error('Enter a whole quantity'); return; }
    try {
      await vendorProductsApi.adjustInventory(productId, { type, quantity: qty, note: 'Manual adjustment from Inventory page' });
      toast.success('Stock updated'); load();
      if (historyFor === productId) openHistory(productId);
    } catch (e) {
      toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Adjustment failed');
    }
  }
  async function openHistory(productId: number) {
    setHistoryFor(productId);
    try { setHistory(await vendorProductsApi.inventoryHistory(productId) as Movement[]); }
    catch { toast.error('Could not load movement history'); }
  }
  async function createWarehouse() {
    try { await vendorProductsApi.createWarehouse(whForm); toast.success('Warehouse created'); setWhForm({ name: '', code: '', address: '', region: '' }); load(); }
    catch { toast.error('Warehouse could not be created (code must be unique)'); }
  }
  async function assignStock() {
    try {
      await vendorProductsApi.upsertWarehouseStock({
        warehouseId: Number(assign.warehouseId), productId: Number(assign.productId),
        quantity: Number(assign.quantity), binLocation: assign.binLocation || undefined,
      });
      toast.success('Warehouse stock saved'); load();
    } catch { toast.error('Could not save warehouse stock'); }
  }
  async function makeTransfer() {
    try {
      await vendorProductsApi.createTransfer({
        fromWarehouseId: Number(transfer.from), toWarehouseId: Number(transfer.to),
        items: [{ productId: Number(transfer.productId), quantity: Number(transfer.quantity) }],
      });
      toast.success('Transfer created — complete it to move the stock'); load();
    } catch { toast.error('Transfer could not be created'); }
  }
  async function complete(id: number) {
    try { await vendorProductsApi.completeTransfer(id); toast.success('Stock moved'); load(); }
    catch (e) { toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || 'Transfer failed'); }
  }

  const field = 'mt-1 block w-full min-w-0 rounded-md border border-slate-300 px-2 py-1.5 text-sm';
  const lbl = 'block min-w-0 text-xs font-semibold';
  const btn = 'inline-flex min-h-9 items-center rounded-md px-3 py-1.5 text-xs font-bold border border-slate-300 bg-white hover:border-[#c54300] hover:text-[#c54300] disabled:opacity-50';
  const mini = 'rounded border border-slate-200 bg-white px-1.5 py-1 text-[11px] font-bold hover:border-[#c54300] hover:text-[#c54300]';
  const nameOf = (id: number) => products.find((p) => p.id === id)?.name ?? `#${id}`;
  const whOf = (id: number) => warehouses.find((w) => w.id === id)?.name ?? `#${id}`;

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-black text-slate-900">Inventory Management</h1>
        <p className="mt-1 text-xs text-slate-500">Live stock from the inventory ledger. Adjustments are transaction-safe — concurrent sales can never oversell. Allocation across warehouses stays in sync with orders and delivery.</p>
      </header>
      <ProductManagerNav />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <section aria-label="Product stock" className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-wide text-slate-500">
            <tr>{['Product', 'Available', 'Reserved', 'State', 'Adjust (qty)', 'Actions'].map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-500">Loading…</td></tr>}
            {products.map((p) => (
              <tr key={p.id} className="border-t border-slate-100">
                <td className="px-3 py-2"><Link href={`/vendor/products/${p.id}/edit`} className="font-bold hover:text-[#c54300]">{p.name}</Link></td>
                <td className="px-3 py-2 font-black">{p.stock}</td>
                <td className="px-3 py-2">{p.reserved}</td>
                <td className="px-3 py-2">{p.stock <= 0 ? <span className="font-black text-red-700">OUT OF STOCK</span> : p.lowStock ? <span className="font-black text-amber-700">LOW STOCK</span> : <span className="text-emerald-700 font-bold">In stock</span>}</td>
                <td className="px-3 py-2">
                  <span className="flex gap-1">
                    <input type="number" min="0" className="w-20 rounded border border-slate-200 px-1.5 py-1" value={adjust[p.id] ?? ''}
                      onChange={(e) => setAdjust((a) => ({ ...a, [p.id]: e.target.value }))} aria-label={`Quantity for ${p.name}`} />
                    <button className={mini} onClick={() => doAdjust(p.id, 'IN')}>+ In</button>
                    <button className={mini} onClick={() => doAdjust(p.id, 'OUT')}>− Out</button>
                    <button className={mini} onClick={() => doAdjust(p.id, 'ADJUSTMENT')}>Set</button>
                  </span>
                </td>
                <td className="px-3 py-2"><button className={mini} onClick={() => openHistory(p.id)}>History</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {historyFor !== null && (
        <section aria-label="Stock movement history" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black">Movements — {nameOf(historyFor)}</h2>
            <button className={btn} onClick={() => setHistoryFor(null)}>Close</button>
          </div>
          <ul className="mt-2 space-y-1 text-xs">
            {history.map((m) => (
              <li key={m.id} className="flex flex-wrap gap-2 rounded bg-slate-50 px-2 py-1.5">
                <strong>{m.type}</strong><span>qty {m.quantity}</span><span>{m.balance_before} → {m.balance_after}</span>
                <span className="text-slate-400">{new Date(m.created_at).toLocaleString()}</span>{m.note && <span className="text-slate-500">{m.note}</span>}
              </li>
            ))}
            {!history.length && <li className="text-slate-500">No movements recorded yet.</li>}
          </ul>
        </section>
      )}

      <div className="grid min-w-0 gap-4 lg:grid-cols-3">
        <section aria-label="Warehouses" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Warehouses & locations</h2>
          <ul className="mt-2 space-y-1 text-xs">
            {warehouses.map((w) => <li key={w.id} className="rounded bg-slate-50 px-2 py-1.5"><strong>{w.name}</strong> ({w.code}){w.region ? ` · ${w.region}` : ''} · {w._count?.items ?? 0} stocked product(s)</li>)}
            {!warehouses.length && <li className="text-slate-500">No warehouses yet — create your first stock location.</li>}
          </ul>
          <div className="mt-3 grid gap-2">
            <label className={lbl}>Name<input className={field} value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder="Main fulfilment centre" /></label>
            <label className={lbl}>Code (unique)<input className={field} value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} placeholder="LOS-01" /></label>
            <label className={lbl}>Region<input className={field} value={whForm.region} onChange={(e) => setWhForm({ ...whForm, region: e.target.value })} /></label>
            <button className={btn} disabled={!whForm.name || !whForm.code} onClick={createWarehouse}>Create warehouse</button>
          </div>
        </section>

        <section aria-label="Allocate stock" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Allocate stock to a warehouse</h2>
          <div className="mt-2 grid gap-2">
            <label className={lbl}>Warehouse
              <select className={field} value={assign.warehouseId} onChange={(e) => setAssign({ ...assign, warehouseId: e.target.value })}>
                <option value="">— choose —</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select></label>
            <label className={lbl}>Product
              <select className={field} value={assign.productId} onChange={(e) => setAssign({ ...assign, productId: e.target.value })}>
                <option value="">— choose —</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
            <label className={lbl}>Quantity at this location<input type="number" min="0" className={field} value={assign.quantity} onChange={(e) => setAssign({ ...assign, quantity: e.target.value })} /></label>
            <label className={lbl}>Bin / shelf<input className={field} value={assign.binLocation} onChange={(e) => setAssign({ ...assign, binLocation: e.target.value })} placeholder="A3-S2" /></label>
            <button className={btn} disabled={!assign.warehouseId || !assign.productId || assign.quantity === ''} onClick={assignStock}>Save allocation</button>
          </div>
          <ul className="mt-3 max-h-44 space-y-1 overflow-y-auto text-[11px]">
            {stock.map((s) => <li key={s.id} className="rounded bg-slate-50 px-2 py-1">{nameOf(s.product_id)} — <strong>{s.quantity}</strong> @ {s.warehouse?.name ?? whOf(s.warehouse_id)}{s.bin_location ? ` · bin ${s.bin_location}` : ''}</li>)}
          </ul>
        </section>

        <section aria-label="Transfers" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-sm font-black">Stock transfers</h2>
          <div className="mt-2 grid gap-2">
            <label className={lbl}>From
              <select className={field} value={transfer.from} onChange={(e) => setTransfer({ ...transfer, from: e.target.value })}>
                <option value="">— choose —</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select></label>
            <label className={lbl}>To
              <select className={field} value={transfer.to} onChange={(e) => setTransfer({ ...transfer, to: e.target.value })}>
                <option value="">— choose —</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select></label>
            <label className={lbl}>Product
              <select className={field} value={transfer.productId} onChange={(e) => setTransfer({ ...transfer, productId: e.target.value })}>
                <option value="">— choose —</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
            <label className={lbl}>Quantity<input type="number" min="1" className={field} value={transfer.quantity} onChange={(e) => setTransfer({ ...transfer, quantity: e.target.value })} /></label>
            <button className={btn} disabled={!transfer.from || !transfer.to || !transfer.productId || !transfer.quantity || transfer.from === transfer.to} onClick={makeTransfer}>Create transfer</button>
          </div>
          <ul className="mt-3 space-y-1 text-[11px]">
            {transfers.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 rounded bg-slate-50 px-2 py-1.5">
                <span>{whOf(t.from_warehouse_id)} → {whOf(t.to_warehouse_id)} · {t.items?.map((i) => `${nameOf(i.productId)} ×${i.quantity}`).join(', ')}</span>
                <strong>{t.status}</strong>
                {t.status === 'PENDING' && <button className={mini} onClick={() => complete(t.id)}>Complete (moves stock)</button>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
