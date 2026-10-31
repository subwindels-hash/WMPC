'use client';
import { useCallback, useEffect, useState } from 'react';
import { retailApi, naira, type SalesOverview, type RetailBranchRow } from '@/lib/retailApi';

export default function RetailReportsPage() {
  const [ov, setOv] = useState<SalesOverview | null>(null);
  const [products, setProducts] = useState<Array<{ productId: number; name: string; posQty: number; posRevenue: number; onlineQty: number; onlineRevenue: number; totalQty: number; totalRevenue: number; unitCost: number | null; grossProfit: number | null }>>([]);
  const [valuation, setValuation] = useState<{ totalValue: number; productsMissingCost: number; byBranch: Array<{ branchId: number; name: string; value: number; units: number }> } | null>(null);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [branchId, setBranchId] = useState(0);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(async () => {
    const params: Record<string, unknown> = {};
    if (branchId) params.branchId = branchId;
    if (from) params.from = from;
    if (to) params.to = `${to}T23:59:59`;
    const [o, p, v, b] = await Promise.all([
      retailApi.salesOverview(params).catch(() => null),
      retailApi.productPerformance(params).catch(() => []),
      retailApi.valuation().catch(() => null),
      retailApi.branches().catch(() => []),
    ]);
    setOv(o); setProducts(p); setValuation(v); setBranches(b);
  }, [branchId, from, to]);
  useEffect(() => { void load(); }, [load]);

  const branchName = (id: number) => branches.find((b) => b.id === id)?.name ?? `#${id}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-gray-900">Unified Sales &amp; Inventory Reports</h2>
          <p className="text-sm text-gray-500">Physical POS + online marketplace in one view — computed from actual transaction tables.</p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <select className="rounded-md border border-gray-300 px-3 py-2" value={branchId} onChange={(e) => setBranchId(Number(e.target.value))}>
            <option value={0}>All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <input type="date" className="rounded-md border border-gray-300 px-3 py-2" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" className="rounded-md border border-gray-300 px-3 py-2" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Combined gross" value={ov ? naira(ov.combined.gross) : '—'} />
        <Kpi label="Net (after refunds)" value={ov ? naira(ov.combined.net) : '—'} />
        <Kpi label="POS transactions" value={ov ? String(ov.pos.transactions) : '—'} />
        <Kpi label="Online orders" value={ov ? String(ov.online.orders) : '—'} />
        <Kpi label="Refunds" value={ov ? naira(ov.combined.refunds) : '—'} />
        <Kpi label="Taxes collected" value={ov ? naira(ov.combined.taxes) : '—'} />
        <Kpi label="Discounts given" value={ov ? naira(ov.combined.discounts) : '—'} />
        <Kpi label="Inventory value (cost)" value={valuation ? naira(valuation.totalValue) : '—'} hint={valuation ? `${valuation.productsMissingCost} line(s) missing cost` : undefined} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Payment method mix">
          {ov?.paymentMix.length ? ov.paymentMix.map((p) => (
            <div key={p.method} className="flex items-center justify-between py-1 text-sm">
              <span className="font-semibold">{p.method.replace('_', ' ')}</span><span>{naira(p.amount)}</span>
            </div>
          )) : <Empty />}
        </Card>
        <Card title="Sales by branch (POS)">
          {ov?.byBranch.length ? ov.byBranch.map((b) => (
            <div key={b.branchId} className="flex items-center justify-between py-1 text-sm">
              <span>{branchName(b.branchId)}</span>
              <span>{naira(b.gross)} <span className="text-xs text-gray-400">({b.transactions} txn)</span></span>
            </div>
          )) : <Empty />}
        </Card>
        <Card title="Sales by cashier (POS)">
          {ov?.byCashier.length ? ov.byCashier.map((c) => (
            <div key={c.cashierId} className="flex items-center justify-between py-1 text-sm">
              <span>Cashier #{c.cashierId}</span>
              <span>{naira(c.gross)} <span className="text-xs text-gray-400">({c.transactions})</span></span>
            </div>
          )) : <Empty />}
        </Card>
        <Card title="Sales by terminal (POS)">
          {ov?.byTerminal.length ? ov.byTerminal.map((t) => (
            <div key={t.terminalId} className="flex items-center justify-between py-1 text-sm">
              <span>Terminal #{t.terminalId}</span>
              <span>{naira(t.gross)} <span className="text-xs text-gray-400">({t.transactions})</span></span>
            </div>
          )) : <Empty />}
        </Card>
      </div>

      <Card title="Best-selling products (all channels, profit from cost only)">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-gray-500">
              <tr><th className="py-2">Product</th><th>POS qty</th><th>Online qty</th><th>Total revenue</th><th>Unit cost</th><th>Gross profit</th></tr>
            </thead>
            <tbody>
              {products.slice(0, 15).map((p) => (
                <tr key={p.productId} className="border-t border-gray-100">
                  <td className="py-2 font-semibold">{p.name}</td>
                  <td>{p.posQty}</td>
                  <td>{p.onlineQty}</td>
                  <td className="font-bold">{naira(p.totalRevenue)}</td>
                  <td>{p.unitCost === null ? <span className="text-xs text-amber-600">no cost data</span> : naira(p.unitCost)}</td>
                  <td className={p.grossProfit === null ? 'text-gray-400' : p.grossProfit >= 0 ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
                    {p.grossProfit === null ? '—' : naira(p.grossProfit)}
                  </td>
                </tr>
              ))}
              {products.length === 0 && <tr><td colSpan={6}><Empty /></td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Inventory valuation by branch (at cost)">
        <div className="grid gap-2 sm:grid-cols-3">
          {valuation?.byBranch.length ? valuation.byBranch.map((b) => (
            <div key={b.branchId} className="rounded-lg bg-gray-50 p-3 text-sm">
              <div className="font-semibold">{b.name}</div>
              <div className="text-lg font-black">{naira(b.value)}</div>
              <div className="text-xs text-gray-500">{b.units} units</div>
            </div>
          )) : <Empty />}
        </div>
      </Card>
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-xl font-black text-gray-900">{value}</div>
      {hint && <div className="text-xs text-gray-400">{hint}</div>}
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <h3 className="mb-2 font-bold text-gray-900">{title}</h3>
      {children}
    </div>
  );
}

function Empty() {
  return <p className="py-4 text-center text-sm text-gray-400">No data for this range yet.</p>;
}
