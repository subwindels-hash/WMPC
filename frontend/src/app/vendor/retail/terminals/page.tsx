'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, when, type PosTerminalRow, type RetailBranchRow, type RetailStoreRow } from '@/lib/retailApi';

export default function RetailTerminalsPage() {
  const [terminals, setTerminals] = useState<PosTerminalRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [stores, setStores] = useState<RetailStoreRow[]>([]);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ storeId: 0, branchId: 0, name: '', code: '', offlineCreditLimit: 50 });
  const [newToken, setNewToken] = useState<{ code: string; deviceToken: string } | null>(null);

  const load = useCallback(async () => {
    const [t, b, s] = await Promise.all([
      retailApi.terminals().catch(() => [] as PosTerminalRow[]),
      retailApi.branches().catch(() => [] as RetailBranchRow[]),
      retailApi.stores().catch(() => [] as RetailStoreRow[]),
    ]);
    setTerminals(t);
    setBranches(b);
    setStores(s);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-gray-900">POS Terminals</h2>
        <button onClick={() => setShow(true)} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800" disabled={branches.length === 0}>
          + Register terminal
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-2">Terminal</th><th className="px-4 py-2">Store / Branch</th>
              <th className="px-4 py-2">Status</th><th className="px-4 py-2">Offline</th>
              <th className="px-4 py-2">Last seen</th><th className="px-4 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {terminals.map((t) => (
              <tr key={t.id} className="border-t border-gray-100">
                <td className="px-4 py-2">
                  <div className="font-semibold">{t.name}</div>
                  <div className="font-mono text-xs text-gray-500">{t.code}</div>
                </td>
                <td className="px-4 py-2">{t.store?.name} / {t.branch?.name}</td>
                <td className="px-4 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : t.status === 'SUSPENDED' ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-600'}`}>{t.status}</span>
                </td>
                <td className="px-4 py-2 text-xs">{t.enable_offline ? `Enabled (max ${t.offline_credit_limit} queued)` : 'Disabled'}</td>
                <td className="px-4 py-2 text-xs text-gray-500">{when(t.last_seen_at)}</td>
                <td className="px-4 py-2">
                  <div className="flex gap-1">
                    {t.status === 'ACTIVE' ? (
                      <>
                        <button onClick={async () => { await retailApi.setTerminalStatus(t.id, 'SUSPENDED'); toast.success('Suspended'); void load(); }} className="rounded bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700 hover:bg-amber-100">Suspend</button>
                        <button onClick={async () => { await retailApi.setTerminalStatus(t.id, 'REVOKED'); toast.success('Revoked'); void load(); }} className="rounded bg-red-50 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-100">Revoke</button>
                      </>
                    ) : (
                      <button onClick={async () => { await retailApi.setTerminalStatus(t.id, 'ACTIVE'); toast.success('Reactivated'); void load(); }} className="rounded bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">Activate</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {terminals.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No terminals registered. Register checkout-lane terminals here, then select them in the POS app.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-sky-100 bg-sky-50 p-4 text-sm text-sky-900">
        <b>How to register a terminal:</b> 1) Create a store + branch (Stores &amp; Branches). 2) Register the terminal here with a unique lane code (e.g. <code>POS-ABV-L1</code>). 3) Copy the one-time device token into the checkout PC if you use API/bridge clients. 4) Open <a className="underline" href="/pos">/pos</a> on the terminal, sign in as the cashier, and select the lane.
      </div>

      {show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
          
          onClick={(e) => { if (e.target === e.currentTarget) setShow(false); }}
          
          onKeyDown={(e) => { if (e.key === 'Escape') setShow(false); }}>
          
          <div className="w-full max-w-md rounded-xl bg-white p-6">
            <h3 className="mb-4 font-bold text-gray-900">Register POS terminal</h3>
            <label className="mb-2 block text-sm">Store
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.storeId} onChange={(e) => setForm((f) => ({ ...f, storeId: Number(e.target.value), branchId: 0 }))}>
                <option value={0}>Select…</option>
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="mb-2 block text-sm">Branch
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.branchId} onChange={(e) => setForm((f) => ({ ...f, branchId: Number(e.target.value) }))}>
                <option value={0}>Select…</option>
                {branches.filter((b) => b.store_id === form.storeId).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label className="mb-2 block text-sm">Terminal name
              <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" placeholder="Checkout Lane 1" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </label>
            <label className="mb-2 block text-sm">Lane code (unique)
              <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 font-mono" placeholder="POS-ABV-L1" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} />
            </label>
            <label className="mb-4 block text-sm">Offline queue limit (sales)
              <input type="number" className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={form.offlineCreditLimit} onChange={(e) => setForm((f) => ({ ...f, offlineCreditLimit: Number(e.target.value) }))} />
            </label>
            <button
              disabled={busy || !form.storeId || !form.branchId || !form.name || !form.code}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await retailApi.registerTerminal(form);
                  setNewToken({ code: r.terminal.code, deviceToken: r.deviceToken });
                  setShow(false);
                  setForm({ storeId: 0, branchId: 0, name: '', code: '', offlineCreditLimit: 50 });
                  await load();
                } catch (e) {
                  toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                } finally { setBusy(false); }
              }}
              className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
            >
              Register terminal
            </button>
          </div>
        </div>
      )}

      {newToken && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
          
          onClick={(e) => { if (e.target === e.currentTarget) setNewToken(null); }}
          
          onKeyDown={(e) => { if (e.key === 'Escape') setNewToken(null); }}>
          
          <div className="w-full max-w-md rounded-xl bg-white p-6">
            <h3 className="mb-2 font-bold text-gray-900">Terminal registered — {newToken.code}</h3>
            <p className="mb-3 text-sm text-gray-600">Copy the device token now — it is shown only once. It authenticates offline sync clients.</p>
            <code className="block break-all rounded-lg bg-gray-900 p-3 text-xs text-emerald-300">{newToken.deviceToken}</code>
            <button onClick={() => { navigator.clipboard?.writeText(newToken.deviceToken); toast.success('Copied'); }} className="mt-3 w-full rounded-lg bg-slate-800 py-2 font-semibold text-white hover:bg-slate-700">Copy token</button>
          </div>
        </div>
      )}
    </div>
  );
}
