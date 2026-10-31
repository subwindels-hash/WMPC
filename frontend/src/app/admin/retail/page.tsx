'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { useAuth } from '@/hooks/useAuth';
import { retailApi, naira, when, type PosTerminalRow, type MovementRow } from '@/lib/retailApi';

export default function AdminRetailConsolePage() {
  const { user } = useAuth();
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [terminals, setTerminals] = useState<PosTerminalRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [demos, setDemos] = useState<Array<{ demoBatchId: string; stores: number }>>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [o, t, m, d] = await Promise.all([
      retailApi.adminOverview().catch(() => null),
      retailApi.adminTerminals().catch(() => [] as PosTerminalRow[]),
      retailApi.adminAuditMovements({ limit: 50 }).catch(() => [] as MovementRow[]),
      retailApi.adminDemoBatches().catch(() => []),
    ]);
    setOverview(o); setTerminals(t); setMovements(m); setDemos(d);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const phys = overview?.physicalSales as { transactions: number; gross: number } | undefined;
  const online = overview?.onlineSales as { orders: number; gross: number } | undefined;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-gray-900">WMPC POS &amp; Omnichannel Retail Management</h1>
          <p className="text-sm text-gray-600">Platform console · signed in as {user?.firstName ?? 'Admin'}</p>
        </div>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await retailApi.adminReconcile();
              toast.success(`Reconciled ${r.productsReconciled} products — ${r.driftFound} drift(s) repaired, ${r.reservationsExpired} reservation(s) expired`);
              await load();
            } catch (e) {
              toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
            } finally { setBusy(false); }
          }}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Run inventory reconciliation
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Kpi label="Physical POS gross" value={phys ? naira(phys.gross) : '—'} hint={phys ? `${phys.transactions} transactions` : undefined} />
        <Kpi label="Online marketplace gross" value={online ? naira(online.gross) : '—'} hint={online ? `${online.orders} orders` : undefined} />
        <Kpi label="Open shifts" value={String((overview?.openShifts as number) ?? '—')} />
        <Kpi label="Pending returns" value={String((overview?.pendingReturns as number) ?? '—')} />
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3 font-bold">POS terminals — all vendors</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr><th className="px-4 py-2">Terminal</th><th className="px-4 py-2">Vendor</th><th className="px-4 py-2">Branch</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Last seen</th><th className="px-4 py-2">Actions</th></tr>
            </thead>
            <tbody>
              {terminals.map((t) => (
                <tr key={t.id} className="border-t border-gray-100">
                  <td className="px-4 py-2"><b>{t.name}</b><div className="font-mono text-xs text-gray-400">{t.code}</div></td>
                  <td className="px-4 py-2">{t.store?.name}</td>
                  <td className="px-4 py-2 text-xs">{t.branch?.name}</td>
                  <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${t.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{t.status}</span></td>
                  <td className="px-4 py-2 text-xs text-gray-500">{when(t.last_seen_at)}</td>
                  <td className="px-4 py-2">
                    {t.status === 'ACTIVE' ? (
                      <button
                        onClick={async () => {
                          await retailApi.adminSetTerminalStatus(t.id, 'SUSPENDED');
                          toast.success('Terminal suspended');
                          void load();
                        }}
                        className="rounded bg-red-50 px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button onClick={async () => { await retailApi.adminSetTerminalStatus(t.id, 'ACTIVE'); toast.success('Reactivated'); void load(); }} className="rounded bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">Activate</button>
                    )}
                  </td>
                </tr>
              ))}
              {terminals.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No terminals registered platform-wide.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3 font-bold">Latest inventory audit movements</div>
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} className="border-t border-gray-50">
                  <td className="px-4 py-2 text-xs text-gray-500">{when(m.created_at)}</td>
                  <td className="px-4 py-2">{m.product?.name}</td>
                  <td className="px-4 py-2 text-xs">{m.branch.store?.vendor_id ? `Vendor #${m.branch.store.vendor_id}` : ''} · {m.branch.name}</td>
                  <td className="px-4 py-2"><span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-bold">{m.movement_type}</span></td>
                  <td className={`px-4 py-2 text-right font-bold ${m.quantity < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{m.quantity}</td>
                  <td className="px-4 py-2 font-mono text-[10px] text-gray-400">{m.audit_ref}</td>
                </tr>
              ))}
              {movements.length === 0 && <tr><td className="px-4 py-8 text-center text-gray-400">No movements yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-violet-900">Demo datasets</h3>
            <p className="text-sm text-violet-700">Demo rows are flagged <code>is_demo</code> with a batch id — purging never touches genuine marketplace records.</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {demos.map((d) => (
            <span key={d.demoBatchId} className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-violet-800">
              {d.demoBatchId} · {d.stores} store(s)
              <button
                disabled={busy}
                onClick={async () => {
                  if (!confirm(`Purge demo batch ${d.demoBatchId}? This deletes ONLY demo-flagged retail rows.`)) return;
                  setBusy(true);
                  try {
                    const r = await retailApi.adminDemoPurge({ demoBatchId: d.demoBatchId });
                    toast.success(`Purged: ${JSON.stringify(r)}`);
                    void load();
                  } catch (e) {
                    toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
                  } finally { setBusy(false); }
                }}
                className="rounded bg-red-600 px-2 py-1 text-xs font-bold text-white hover:bg-red-500"
              >
                Purge
              </button>
            </span>
          ))}
          {demos.length === 0 && <p className="text-sm text-violet-600">No demo batches present.</p>}
        </div>
      </div>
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
