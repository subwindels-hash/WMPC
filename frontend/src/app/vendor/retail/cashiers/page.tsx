'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, when, type CashierRow, type RetailBranchRow, type RetailStoreRow, type PosTerminalRow } from '@/lib/retailApi';

export default function RetailCashiersPage() {
  const [cashiers, setCashiers] = useState<CashierRow[]>([]);
  const [stores, setStores] = useState<RetailStoreRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [terminals, setTerminals] = useState<PosTerminalRow[]>([]);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    email: '', firstName: '', lastName: '', password: '', phone: '',
    storeId: 0, branchId: 0, terminalId: 0, permissionLevel: 'CASHIER' as 'CASHIER' | 'SUPERVISOR' | 'MANAGER',
  });

  const load = useCallback(async () => {
    const [c, s, b, t] = await Promise.all([
      retailApi.cashiers().catch(() => [] as CashierRow[]),
      retailApi.stores().catch(() => [] as RetailStoreRow[]),
      retailApi.branches().catch(() => [] as RetailBranchRow[]),
      retailApi.terminals().catch(() => [] as PosTerminalRow[]),
    ]);
    setCashiers(c); setStores(s); setBranches(b); setTerminals(t);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const LEVEL_HELP: Record<string, string> = {
    CASHIER: 'Sell, print receipts, manage own shift. No refunds, no stock edits.',
    SUPERVISOR: 'Everything a cashier does + returns, voids and card confirmations.',
    MANAGER: 'Everything + stock adjustments, transfer approval, refunds & cash withdrawals.',
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-black text-gray-900">Cashiers</h2>
          <p className="text-sm text-gray-500">Cashier accounts get the platform CASHIER role — no vendor finance or admin access.</p>
        </div>
        <button onClick={() => setShow(true)} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800" disabled={branches.length === 0}>+ New cashier</button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr><th className="px-4 py-2">Cashier</th><th className="px-4 py-2">Branch</th><th className="px-4 py-2">Terminal</th><th className="px-4 py-2">Level</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Actions</th></tr>
          </thead>
          <tbody>
            {cashiers.map((c) => (
              <tr key={c.id} className="border-t border-gray-100">
                <td className="px-4 py-2"><div className="font-semibold">{c.name}</div><div className="text-xs text-gray-500">{c.user?.email} · {c.code}</div></td>
                <td className="px-4 py-2">{c.branch?.name}</td>
                <td className="px-4 py-2 font-mono text-xs">{c.terminal?.code ?? '—'}</td>
                <td className="px-4 py-2"><span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700">{c.permission_level}</span></td>
                <td className="px-4 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${c.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{c.status}</span>
                  {!!c.shifts?.length && <span className="ml-1 rounded-full bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700">ON SHIFT</span>}
                </td>
                <td className="px-4 py-2">
                  <button
                    onClick={async () => { await retailApi.setCashierStatus(c.id, c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'); toast.success('Updated'); void load(); }}
                    className="rounded bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-200"
                  >
                    {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
            {cashiers.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No cashiers yet. Create cashier accounts for each checkout lane.</td></tr>}
          </tbody>
        </table>
      </div>

      {show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
          
          onClick={(e) => { if (e.target === e.currentTarget) setShow(false); }}
          
          onKeyDown={(e) => { if (e.key === 'Escape') setShow(false); }}>
          
          <div className="w-full max-w-md rounded-xl bg-white p-6">
            <h3 className="mb-4 font-bold text-gray-900">New cashier</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">First name
                <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.firstName} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} />
              </label>
              <label className="block text-sm">Last name
                <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.lastName} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} />
              </label>
            </div>
            <label className="mb-2 mt-2 block text-sm">Email
              <input type="email" className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            </label>
            <label className="mb-2 block text-sm">Temp password (cashier must change it)
              <input type="password" className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
            </label>
            <label className="mb-2 block text-sm">Store
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.storeId} onChange={(e) => setForm((f) => ({ ...f, storeId: Number(e.target.value), branchId: 0, terminalId: 0 }))}>
                <option value={0}>Select…</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="mb-2 block text-sm">Branch
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.branchId} onChange={(e) => setForm((f) => ({ ...f, branchId: Number(e.target.value), terminalId: 0 }))}>
                <option value={0}>Select…</option>
                {branches.filter((b) => b.store_id === form.storeId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label className="mb-2 block text-sm">Assigned terminal (optional)
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.terminalId} onChange={(e) => setForm((f) => ({ ...f, terminalId: Number(e.target.value) }))}>
                <option value={0}>Any / unassigned</option>
                {terminals.filter((t) => t.branch_id === form.branchId).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}
              </select>
            </label>
            <label className="mb-2 block text-sm">Permission level
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.permissionLevel} onChange={(e) => setForm((f) => ({ ...f, permissionLevel: e.target.value as typeof f.permissionLevel }))}>
                <option value="CASHIER">CASHIER</option>
                <option value="SUPERVISOR">SUPERVISOR</option>
                <option value="MANAGER">MANAGER</option>
              </select>
              <span className="mt-1 block text-xs text-gray-500">{LEVEL_HELP[form.permissionLevel]}</span>
            </label>
            <button
              disabled={busy || !form.email || !form.firstName || !form.password || !form.branchId}
              onClick={async () => {
                setBusy(true);
                try {
                  const payload = {
                    ...form,
                    terminalId: form.terminalId || undefined,
                  };
                  const r = await retailApi.createCashier(payload);
                  toast.success(`Cashier created — login: ${r.user.email}`);
                  setShow(false);
                  setForm({ email: '', firstName: '', lastName: '', password: '', phone: '', storeId: 0, branchId: 0, terminalId: 0, permissionLevel: 'CASHIER' });
                  await load();
                } catch (e) {
                  toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                } finally { setBusy(false); }
              }}
              className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              Create cashier
            </button>
          </div>
        </div>
      )}
      <p className="text-xs text-gray-400">Cashier accounts can sign in at /pos with their email and password. Their permissions are enforced server-side on every POS action.</p>
    </div>
  );
}
