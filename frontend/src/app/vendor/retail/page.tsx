'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { retailApi, naira, when, type LocationInventoryRow, type SupplierRow, type TransferRow, type PosTransactionRow } from '@/lib/retailApi';

export interface RetailNavActive { active: string }

export default function RetailOverviewPage() {
  const { user } = useAuth();
  const [inventory, setInventory] = useState<LocationInventoryRow[]>([]);
  const [transactions, setTransactions] = useState<PosTransactionRow[]>([]);
  const [overview, setOverview] = useState<{ pos: { transactions: number; gross: number }; online: { orders: number; gross: number }; combined: { gross: number; refunds: number } } | null>(null);
  const [demoResult, setDemoResult] = useState<{ demoBatchId: string } | null>(null);
  const [seeding, setSeeding] = useState(false);

  const load = useCallback(async () => {
    try {
      const [inv, txns, ov] = await Promise.all([
        retailApi.inventory().catch(() => [] as LocationInventoryRow[]),
        retailApi.transactions({ limit: 8 }).catch(() => [] as PosTransactionRow[]),
        retailApi.salesOverview().catch(() => null),
      ]);
      setInventory(inv as LocationInventoryRow[]);
      setTransactions(txns as PosTransactionRow[]);
      setOverview(ov as typeof overview);
    } catch { /* sections render empty */ }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const totalUnits = inventory.reduce((s, r) => s + r.available, 0);
  const lowStock = inventory.filter((r) => r.available <= r.low_stock_threshold).length;
  const outOfStock = inventory.filter((r) => r.available === 0).length;

  const stat = (label: string, value: string, hint?: string) => (
    <div key={label} className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-black text-gray-900">{value}</div>
      {hint && <div className="text-xs text-gray-500">{hint}</div>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900">POS &amp; Retail Overview</h1>
          <p className="text-sm text-gray-600">
            One catalogue · one authoritative inventory · every channel. Welcome{user?.firstName ? `, ${user.firstName}` : ''}.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/pos" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500">Open POS terminal →</Link>
          <button
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                const r = await retailApi.seedDemo();
                setDemoResult(r);
                toast.success(`Demo supermarket seeded (batch ${r.demoBatchId})`);
                await load();
              } catch (e) {
                toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Seed failed');
              } finally { setSeeding(false); }
            }}
            className="rounded-lg border border-violet-500 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50"
          >
            {seeding ? 'Seeding…' : 'Seed demo supermarket'}
          </button>
        </div>
      </div>

      {demoResult && (
        <div className="rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900">
          Demo batch <b>{demoResult.demoBatchId}</b> created. All rows are flagged <code>is_demo</code> — Super Admin can purge them from the platform console without touching real records. Payments are simulated only.
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {stat('Branch stock units', totalUnits.toLocaleString())}
        {stat('Low-stock lines', String(lowStock))}
        {stat('Out of stock', String(outOfStock))}
        {stat('POS gross', overview ? naira(overview.pos.gross) : '—', overview ? `${overview.pos.transactions} transactions` : undefined)}
        {stat('Online gross', overview ? naira(overview.online.gross) : '—', overview ? `${overview.online.orders} orders` : undefined)}
        {stat('Combined refunds', overview ? naira(overview.combined.refunds) : '—')}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
          <h2 className="font-bold text-gray-900">Recent POS transactions</h2>
          <Link href="/vendor/retail/transactions" className="text-sm font-semibold text-primary-700">View all →</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr><th className="px-4 py-2">Reference</th><th className="px-4 py-2">Branch</th><th className="px-4 py-2">Cashier</th><th className="px-4 py-2">Status</th><th className="px-4 py-2 text-right">Total</th><th className="px-4 py-2">When</th></tr>
            </thead>
            <tbody>
              {transactions.slice(0, 8).map((t) => (
                <tr key={t.id} className="border-t border-gray-100">
                  <td className="px-4 py-2 font-mono text-xs">{t.transaction_number}</td>
                  <td className="px-4 py-2">{t.branch?.name}</td>
                  <td className="px-4 py-2">{t.cashier?.name}</td>
                  <td className="px-4 py-2"><span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold">{t.status}</span></td>
                  <td className="px-4 py-2 text-right font-bold">{naira(t.total)}</td>
                  <td className="px-4 py-2 text-xs text-gray-500">{when(t.created_at)}</td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No POS transactions yet — open the terminal and make a sale.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <QuickLinks />
    </div>
  );
}

function QuickLinks() {
  const links: Array<[string, string, string]> = [
    ['/vendor/retail/stores', 'Physical Stores', 'Store brands, branches & online fulfilment'],
    ['/vendor/retail/terminals', 'POS Terminals', 'Register, suspend and monitor terminals'],
    ['/vendor/retail/cashiers', 'Cashiers', 'Accounts, permissions & assignments'],
    ['/vendor/retail/inventory', 'Inventory', 'Branch stock, movements & adjustments'],
    ['/vendor/retail/suppliers', 'Suppliers', 'Supplier catalogue & contacts'],
    ['/vendor/retail/purchase-orders', 'Purchase Orders', 'Order, receive and audit goods'],
    ['/vendor/retail/transfers', 'Stock Transfers', 'Branch-to-branch movements'],
    ['/vendor/retail/transactions', 'POS Transactions', 'Receipts, refunds & audit trail'],
    ['/vendor/retail/returns', 'Returns & Refunds', 'Unified returns across channels'],
    ['/vendor/retail/reports', 'Reports', 'Channel sales, valuation & profit'],
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {links.map(([href, title, desc]) => (
        <Link key={href} href={href} className="rounded-xl border border-gray-200 bg-white p-4 transition hover:border-emerald-400 hover:shadow-sm">
          <div className="font-bold text-gray-900">{title}</div>
          <div className="text-xs text-gray-500">{desc}</div>
        </Link>
      ))}
    </div>
  );
}
