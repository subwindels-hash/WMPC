'use client';
import { useCallback, useEffect, useState } from 'react';
import { retailApi, naira, when, type PosTransactionRow, type RetailBranchRow } from '@/lib/retailApi';

export default function RetailTransactionsPage() {
  const [txns, setTxns] = useState<PosTransactionRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [branchId, setBranchId] = useState(0);
  const [status, setStatus] = useState('');
  const [detail, setDetail] = useState<PosTransactionRow | null>(null);

  const load = useCallback(async () => {
    const [t, b] = await Promise.all([
      retailApi.transactions({ branchId: branchId || undefined, status: status || undefined, limit: 100 }).catch(() => [] as PosTransactionRow[]),
      retailApi.branches().catch(() => [] as RetailBranchRow[]),
    ]);
    setTxns(t); setBranches(b);
  }, [branchId, status]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-gray-900">POS Transactions</h2>
          <p className="text-sm text-gray-500">Every physical sale, with payments, items, cashier and terminal — the audit trail.</p>
        </div>
        <div className="flex gap-2">
          <select className="rounded-md border border-gray-300 px-3 py-2 text-sm" value={branchId} onChange={(e) => setBranchId(Number(e.target.value))}>
            <option value={0}>All branches</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
          <select className="rounded-md border border-gray-300 px-3 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {['COMPLETED', 'SYNCED', 'OFFLINE_PENDING', 'NEEDS_REVIEW', 'PARTIALLY_REFUNDED', 'REFUNDED', 'CANCELLED'].map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr><th className="px-4 py-2">Reference</th><th className="px-4 py-2">Branch / Terminal</th><th className="px-4 py-2">Cashier</th><th className="px-4 py-2">Status</th><th className="px-4 py-2 text-right">Total</th><th className="px-4 py-2">When</th><th /></tr>
          </thead>
          <tbody>
            {txns.map((t) => (
              <tr key={t.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="px-4 py-2 font-mono text-xs">
                  {t.transaction_number}
                  {t.offline && <span className="ml-1 rounded bg-amber-50 px-1 text-[10px] font-bold text-amber-700">OFFLINE</span>}
                  {t.is_demo && <span className="ml-1 rounded bg-violet-50 px-1 text-[10px] font-bold text-violet-700">DEMO</span>}
                </td>
                <td className="px-4 py-2 text-xs">{t.branch?.name} / {t.terminal?.code}</td>
                <td className="px-4 py-2 text-xs">{t.cashier?.name}</td>
                <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t.status === 'COMPLETED' || t.status === 'SYNCED' ? 'bg-emerald-50 text-emerald-700' : t.status === 'NEEDS_REVIEW' ? 'bg-red-50 text-red-600' : t.status === 'OFFLINE_PENDING' ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'}`}>{t.status}</span></td>
                <td className="px-4 py-2 text-right font-bold">{naira(t.total)}</td>
                <td className="px-4 py-2 text-xs text-gray-500">{when(t.created_at)}</td>
                <td className="px-4 py-2"><button onClick={() => setDetail(t)} className="text-xs font-semibold text-primary-700 hover:underline">Receipt</button></td>
              </tr>
            ))}
            {txns.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No transactions match.</td></tr>}
          </tbody>
        </table>
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
          
          onClick={(e) => { if (e.target === e.currentTarget) setDetail(null); }}
          
          onKeyDown={(e) => { if (e.key === 'Escape') setDetail(null); }}>
          
          <div className="w-full max-w-md rounded-xl bg-white p-6 font-mono text-xs">
            <div className="mb-2 flex items-center justify-between font-sans">
              <h3 className="font-black">Receipt {detail.transaction_number}</h3>
              <button onClick={() => setDetail(null)} className="text-gray-400">✕</button>
            </div>
            <div>{detail.branch?.name} · {detail.terminal?.code} · {detail.cashier?.name}</div>
            <div className="text-gray-500">{when(detail.created_at)} {detail.synced_at ? `(synced ${when(detail.synced_at)})` : ''}</div>
            <hr className="my-2 border-dashed" />
            {detail.items.map((i) => (
              <div key={i.id} className="flex justify-between"><span>{i.quantity} × {i.product_name}</span><span>{naira(i.total)}</span>{i.returned_quantity > 0 && <span className="text-rose-500">(-{i.returned_quantity} returned)</span>}</div>
            ))}
            <hr className="my-2 border-dashed" />
            <div className="flex justify-between"><span>Subtotal</span><span>{naira(detail.subtotal)}</span></div>
            <div className="flex justify-between"><span>Discount</span><span>−{naira(detail.discount_total)}</span></div>
            <div className="flex justify-between"><span>Tax</span><span>{naira(detail.tax_total)}</span></div>
            <div className="flex justify-between font-black"><span>Total</span><span>{naira(detail.total)}</span></div>
            {detail.payments.map((p) => (
              <div key={p.id} className="flex justify-between"><span>{p.method} {p.status !== 'CONFIRMED' ? `(${p.status})` : ''}</span><span>{naira(p.amount)}</span></div>
            ))}
            <button onClick={() => window.print()} className="mt-4 w-full rounded-lg bg-slate-800 py-2 font-sans font-semibold text-white">Reprint</button>
          </div>
        </div>
      )}
    </div>
  );
}
