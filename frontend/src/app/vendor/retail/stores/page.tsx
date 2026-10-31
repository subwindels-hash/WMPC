'use client';
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { retailApi, naira, when, type RetailStoreRow, type RetailBranchRow } from '@/lib/retailApi';

export default function RetailStoresPage() {
  const [stores, setStores] = useState<RetailStoreRow[]>([]);
  const [branches, setBranches] = useState<RetailBranchRow[]>([]);
  const [showStore, setShowStore] = useState(false);
  const [showBranch, setShowBranch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [storeForm, setStoreForm] = useState({ name: '', code: '', state: '', city: '', address: '', contactPhone: '' });
  const [branchForm, setBranchForm] = useState({ storeId: 0, name: '', code: '', city: '', address: '', onlineFulfilment: true });

  const load = useCallback(async () => {
    const [s, b] = await Promise.all([retailApi.stores().catch(() => []), retailApi.branches().catch(() => [])]);
    setStores(s);
    setBranches(b);
  }, []);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-black text-gray-900">Physical Stores &amp; Branches</h2>
        <div className="flex gap-2">
          <button onClick={() => setShowStore(true)} className="rounded-lg bg-primary-700 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-800">+ New store</button>
          <button onClick={() => setShowBranch(true)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50" disabled={stores.length === 0}>+ New branch</button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {stores.map((s) => (
          <div key={s.id} className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-gray-900">{s.name}</h3>
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-xs">{s.code}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${s.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{s.status}</span>
                  {s.is_demo && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-700">DEMO</span>}
                </div>
                <div className="text-sm text-gray-500">{[s.address, s.city, s.state, s.country].filter(Boolean).join(', ') || 'No address'}</div>
                <div className="text-xs text-gray-400">Created {when(s.created_at)} · {s._count?.branches ?? s.branches?.length ?? 0} branch(es)</div>
              </div>
              <div className="flex flex-col items-end gap-1 text-xs">
                <label className="flex items-center gap-2 text-gray-600">
                  POS
                  <input type="checkbox" defaultChecked={s.pos_enabled} onChange={async (e) => {
                    try { await retailApi.updateStore(s.id, { posEnabled: e.target.checked }); toast.success('Updated'); await load(); } catch { toast.error('Update failed'); }
                  }} />
                </label>
                <span className={s.pos_enabled ? 'text-emerald-600' : 'text-gray-400'}>{s.pos_enabled ? 'Enabled' : 'Disabled'}</span>
              </div>
            </div>
            <div className="mt-3 space-y-2">
              {branches.filter((b) => b.store_id === s.id).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-sm">
                  <div>
                    <span className="font-semibold">{b.name}</span> <span className="font-mono text-xs text-gray-400">{b.code}</span>
                    <span className="ml-2 text-xs text-gray-500">{[b.city, b.state].filter(Boolean).join(', ')}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {b.online_fulfilment && <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">ONLINE FULFILMENT</span>}
                    {b.pickup_enabled && <span className="rounded bg-sky-50 px-1.5 py-0.5 font-bold text-sky-700">PICKUP</span>}
                    <span className="text-gray-500">{b._count?.terminals ?? 0} POS · {b._count?.cashiers ?? 0} cashiers</span>
                    <label className="flex items-center gap-1 text-gray-500">
                      Online
                      <input type="checkbox" defaultChecked={b.online_fulfilment} onChange={async (e) => {
                        try { await retailApi.updateBranch(b.id, { onlineFulfilment: e.target.checked }); toast.success('Updated'); await load(); } catch { toast.error('Update failed'); }
                      }} />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {stores.length === 0 && (
          <div className="rounded-xl border border-dashed border-gray-300 p-10 text-center text-gray-500 lg:col-span-2">
            No physical stores yet. Create your first supermarket, then add branches — or seed a full demo environment from the overview.
          </div>
        )}
      </div>

      {showStore && (
        <Modal title="New store" onClose={() => setShowStore(false)}>
          {(['name', 'code', 'city', 'state', 'address', 'contactPhone'] as const).map((k) => (
            <label key={k} className="mb-2 block text-sm">
              <span className="text-gray-600">{k === 'code' ? 'Store code (unique, e.g. ABV01)' : k === 'contactPhone' ? 'Contact phone' : k[0].toUpperCase() + k.slice(1)}</span>
              <input
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2"
                value={(storeForm as Record<string, string>)[k]}
                onChange={(e) => setStoreForm((f) => ({ ...f, [k]: e.target.value }))}
              />
            </label>
          ))}
          <button
            disabled={busy || !storeForm.name || !storeForm.code}
            onClick={async () => {
              setBusy(true);
              try {
                await retailApi.createStore(storeForm);
                toast.success('Store created');
                setShowStore(false);
                setStoreForm({ name: '', code: '', state: '', city: '', address: '', contactPhone: '' });
                await load();
              } catch (e) {
                toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
              } finally { setBusy(false); }
            }}
            className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
          >
            Create store
          </button>
        </Modal>
      )}

      {showBranch && (
        <Modal title="New branch" onClose={() => setShowBranch(false)}>
          <label className="mb-2 block text-sm">
            <span className="text-gray-600">Store</span>
            <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={branchForm.storeId} onChange={(e) => setBranchForm((f) => ({ ...f, storeId: Number(e.target.value) }))}>
              <option value={0}>Select store…</option>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          {(['name', 'code', 'city', 'address'] as const).map((k) => (
            <label key={k} className="mb-2 block text-sm">
              <span className="text-gray-600">{k === 'code' ? 'Branch code (unique per store)' : k[0].toUpperCase() + k.slice(1)}</span>
              <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2" value={branchForm[k]} onChange={(e) => setBranchForm((f) => ({ ...f, [k]: e.target.value }))} />
            </label>
          ))}
          <label className="mb-3 flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={branchForm.onlineFulfilment} onChange={(e) => setBranchForm((f) => ({ ...f, onlineFulfilment: e.target.checked }))} />
            Fulfil online marketplace orders from this branch
          </label>
          <button
            disabled={busy || !branchForm.storeId || !branchForm.name || !branchForm.code}
            onClick={async () => {
              setBusy(true);
              try {
                await retailApi.createBranch(branchForm);
                toast.success('Branch created');
                setShowBranch(false);
                setBranchForm({ storeId: 0, name: '', code: '', city: '', address: '', onlineFulfilment: true });
                await load();
              } catch (e) {
                toast.error((e as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ?? 'Failed');
              } finally { setBusy(false); }
            }}
            className="w-full rounded-lg bg-emerald-600 py-2 font-semibold text-white hover:bg-emerald-500"
          >
            Create branch
          </button>
        </Modal>
      )}
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="button" tabIndex={-1} aria-label="Close dialog"
onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="w-full max-w-md rounded-xl bg-white p-6">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
