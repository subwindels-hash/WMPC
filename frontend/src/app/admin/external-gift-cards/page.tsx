'use client';

import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// ---------------------------------------------------------------------------
// Admin → External Gift Cards (SEPARATE system).
// Providers, catalog sync, pricing rules, orders console, monitoring.
// ---------------------------------------------------------------------------

interface Provider { id: number; code: string; name: string; mode: string; is_active: boolean; status: string }
interface SyncRow { id: number; status: string; counts: Record<string, number>; started_at: string; provider: { code: string; name: string } }
interface AdminOrder {
  id: number; order_ref: string; amount: string; currency: string; status: string; payment_status: string; delivery_status: string;
  created_at: string; product: { name: string; brand: { name: string } }; provider: { code: string; name: string };
}
interface Monitoring { providers: number; products: number; brands: number; orders: number; failedOrders: number; webhookFailures: number; syncFailures: number }

type Tab = 'providers' | 'pricing' | 'orders' | 'monitoring';

export default function AdminExternalGiftCardsPage() {
  const [tab, setTab] = useState<Tab>('providers');
  const [providers, setProviders] = useState<Provider[]>([]);
  const [syncs, setSyncs] = useState<SyncRow[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [monitoring, setMonitoring] = useState<Monitoring | null>(null);
  const [newProvider, setNewProvider] = useState({ code: '', name: '', mode: 'SANDBOX' });
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  async function refreshAll() {
    try {
      const [p, s, o, m] = await Promise.all([
        api.get('/external-gift-cards/admin/providers'),
        api.get('/external-gift-cards/admin/syncs'),
        api.get('/external-gift-cards/admin/orders', { params: { limit: 10 } }),
        api.get('/external-gift-cards/admin/monitoring'),
      ]);
      setProviders(p.data?.data ?? []);
      setSyncs(s.data?.data ?? []);
      setOrders(o.data?.data?.items ?? []);
      setMonitoring(m.data?.data ?? null);
    } catch { /* auth/permission */ }
  }

  useEffect(() => { void refreshAll(); }, []);

  async function addProvider() {
    if (!newProvider.code || !newProvider.name) return toast.error('code + name required');
    try {
      await api.post('/external-gift-cards/admin/providers', newProvider);
      toast.success('Provider registered');
      setNewProvider({ code: '', name: '', mode: 'SANDBOX' });
      await refreshAll();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message ?? 'Failed');
    }
  }

  async function syncProvider(id: number) {
    setBusy((b) => ({ ...b, [`sync-${id}`]: true }));
    try {
      const res = await api.post(`/external-gift-cards/admin/providers/${id}/sync`);
      const d = res.data?.data;
      toast.success(`Sync ${d.status}: ${d.counts?.brands} brands, ${d.counts?.products} products, ${d.counts?.denominations} denominations`);
      await refreshAll();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message ?? 'Sync failed');
    } finally {
      setBusy((b) => ({ ...b, [`sync-${id}`]: false }));
    }
  }

  async function testProvider(id: number) {
    setBusy((b) => ({ ...b, [`test-${id}`]: true }));
    try {
      const res = await api.post(`/external-gift-cards/admin/providers/${id}/test-connection`);
      const d = res.data?.data;
      toast.success(d?.ok ? 'Connection OK' : `Connection failed: ${d?.detail}`);
      await refreshAll();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message ?? 'Test failed');
    } finally {
      setBusy((b) => ({ ...b, [`test-${id}`]: false }));
    }
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="max-w-7xl mx-auto p-6 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">🛠️ External Gift Cards (Admin)</h1>
            <p className="text-sm text-gray-500 mt-1">Separate marketplace integration with third-party providers — independent of the WMPC Gift Card platform.</p>
          </div>

          <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
            {(['providers', 'pricing', 'orders', 'monitoring'] as Tab[]).map((t) => (
              <button key={t} onClick={() => setTab(t)} className={`text-sm px-3 py-1.5 rounded-lg capitalize ${tab === t ? 'bg-primary-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>{t}</button>
            ))}
          </div>

          {tab === 'providers' && (
            <div className="space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap gap-3 items-end">
                <input placeholder="code (e.g. reloadly)" value={newProvider.code} onChange={(e) => setNewProvider({ ...newProvider, code: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                <input placeholder="name" value={newProvider.name} onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                <select value={newProvider.mode} onChange={(e) => setNewProvider({ ...newProvider, mode: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
                  <option value="SANDBOX">Sandbox</option><option value="PRODUCTION">Production</option>
                </select>
                <button onClick={addProvider} className="bg-primary-600 text-white text-sm rounded-lg px-4 py-2 hover:bg-primary-700">Add provider</button>
              </div>
              <div className="space-y-3">
                {providers.map((p) => (
                  <div key={p.id} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-4">
                    <div>
                      <p className="font-semibold text-sm">{p.name} <span className="text-gray-400 font-mono">({p.code})</span></p>
                      <p className="text-xs text-gray-500">{p.mode} · status: <span className={p.status === 'ONLINE' ? 'text-green-600' : 'text-amber-600'}>{p.status}</span></p>
                    </div>
                    <button onClick={() => testProvider(p.id)} disabled={Boolean(busy[`test-${p.id}`])} className="text-xs border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50">{busy[`test-${p.id}`] ? 'Testing…' : 'Test connection'}</button>
                    <button onClick={() => syncProvider(p.id)} disabled={Boolean(busy[`sync-${p.id}`])} className="text-xs bg-primary-600 text-white rounded-lg px-3 py-1.5 hover:bg-primary-700 disabled:opacity-50">{busy[`sync-${p.id}`] ? 'Syncing…' : 'Sync catalog'}</button>
                    <span className="text-xs text-gray-400 ml-auto">Configure credentials via the API (client_id/client_secret/webhook_secret) — stored AES-encrypted.</span>
                  </div>
                ))}
                {providers.length === 0 && <p className="text-sm text-gray-500">No providers yet — add the sandbox provider (code: sandbox) to try the flows.</p>}
              </div>
              <div>
                <h2 className="text-sm font-semibold text-gray-700 mb-2">Recent catalog syncs</h2>
                <div className="space-y-2">
                  {syncs.map((s) => (
                    <div key={s.id} className="bg-gray-50 rounded-lg px-3 py-2 text-xs text-gray-600 flex justify-between">
                      <span>{s.provider.code} · {new Date(s.started_at).toLocaleString()}</span>
                      <span className="font-mono">{s.status} · brands {s.counts?.brands ?? 0} · products {s.counts?.products ?? 0}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-3">
              {orders.map((o) => (
                <div key={o.id} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-4 text-sm">
                  <div className="min-w-[200px]">
                    <p className="font-semibold">{o.product?.brand?.name ?? '?'} — {o.product?.name ?? '?'}</p>
                    <p className="text-xs text-gray-500 font-mono">{o.order_ref}</p>
                  </div>
                  <span className="font-semibold">{o.currency} {Number(o.amount).toFixed(2)}</span>
                  <span className="text-xs bg-gray-100 rounded-full px-2.5 py-1">{o.status} · pay {o.payment_status} · deliver {o.delivery_status}</span>
                  <span className="text-xs text-gray-400 ml-auto">{o.provider?.code} · {new Date(o.created_at).toLocaleString()}</span>
                </div>
              ))}
              {orders.length === 0 && <p className="text-sm text-gray-500">No external gift card orders yet.</p>}
            </div>
          )}

          {tab === 'monitoring' && monitoring && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                ['Providers', monitoring.providers], ['Live products', monitoring.products], ['Brands', monitoring.brands],
                ['Orders', monitoring.orders], ['Failed orders', monitoring.failedOrders], ['Webhook failures', monitoring.webhookFailures],
                ['Sync failures', monitoring.syncFailures],
              ].map(([label, value]) => (
                <div key={label as string} className="bg-white rounded-xl border border-gray-200 p-4">
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className="text-2xl font-bold">{value}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'pricing' && (
            <p className="text-sm text-gray-500">
              Pricing rules are managed via the API (<code className="bg-gray-100 px-1.5 py-0.5 rounded">GET/POST /api/v1/external-gift-cards/admin/pricing</code>) — fixed or percentage markup, platform fees, promotional discounts, with optional provider/brand/country/currency scoping and priority ordering.
            </p>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
