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

interface CommercialApprovalDraft {
  nigerianMerchantAccepted: boolean; apiAccessApproved: boolean; marketplaceResaleApproved: boolean;
  legalReviewApproved: boolean; paymentProcessingApproved: boolean; permittedActivities: string;
  approvedCountries: string; settlementCurrencies: string; providerConfirmationReference: string;
  legalReviewReference: string; paymentApprovalReference: string; providerConfirmationDate: string; reviewExpiresAt: string;
}
interface Provider {
  id: number; code: string; name: string; mode: string; is_active: boolean; status: string; launch_approved_for_buy: boolean;
  commercial_approval?: {
    nigerianMerchantAccepted?: boolean; apiAccessApproved?: boolean; marketplaceResaleApproved?: boolean;
    legalReviewApproved?: boolean; paymentProcessingApproved?: boolean; permittedActivities?: string[];
    approvedCountries?: string[]; settlementCurrencies?: string[]; providerConfirmationReference?: string;
    legalReviewReference?: string; paymentApprovalReference?: string; providerConfirmationDate?: string; reviewExpiresAt?: string;
  } | null;
}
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
  const [newProvider, setNewProvider] = useState({ code: '', name: '', mode: 'SANDBOX', baseUrl: '', configJson: '' });
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [approvalDrafts, setApprovalDrafts] = useState<Record<number, CommercialApprovalDraft>>({});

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
      let config: Record<string, unknown> | undefined;
      if (newProvider.configJson.trim()) {
        try { config = JSON.parse(newProvider.configJson) as Record<string, unknown>; }
        catch { return toast.error('Provider config must be valid JSON'); }
      }
      await api.post('/external-gift-cards/admin/providers', {
        code: newProvider.code, name: newProvider.name, mode: newProvider.mode,
        ...(newProvider.baseUrl ? { baseUrl: newProvider.baseUrl } : {}),
        ...(config ? { config } : {}),
      });
      toast.success('Provider registered or configuration updated');
      setNewProvider({ code: '', name: '', mode: 'SANDBOX', baseUrl: '', configJson: '' });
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

  function approvalDraft(provider: Provider): CommercialApprovalDraft {
    const a = provider.commercial_approval ?? {};
    const toDate = (v?: string) => v ? new Date(v).toISOString().slice(0, 10) : '';
    return approvalDrafts[provider.id] ?? {
      nigerianMerchantAccepted: a.nigerianMerchantAccepted ?? false,
      apiAccessApproved: a.apiAccessApproved ?? false,
      marketplaceResaleApproved: a.marketplaceResaleApproved ?? false,
      legalReviewApproved: a.legalReviewApproved ?? false,
      paymentProcessingApproved: a.paymentProcessingApproved ?? false,
      permittedActivities: a.permittedActivities?.join(', ') ?? 'BUY',
      approvedCountries: a.approvedCountries?.join(', ') ?? '',
      settlementCurrencies: a.settlementCurrencies?.join(', ') ?? '',
      providerConfirmationReference: a.providerConfirmationReference ?? '',
      legalReviewReference: a.legalReviewReference ?? '',
      paymentApprovalReference: a.paymentApprovalReference ?? '',
      providerConfirmationDate: toDate(a.providerConfirmationDate),
      reviewExpiresAt: toDate(a.reviewExpiresAt),
    };
  }

  async function saveProviderApproval(provider: Provider) {
    const draft = approvalDraft(provider);
    if (!draft.providerConfirmationDate || !draft.providerConfirmationReference.trim() || !draft.legalReviewReference.trim() || !draft.paymentApprovalReference.trim()) {
      toast.error('Add provider confirmation date and references for provider, legal, and payment approvals.');
      return;
    }
    const values = (s: string) => s.split(',').map((v) => v.trim().toUpperCase()).filter(Boolean);
    setBusy((b) => ({ ...b, [`approval-${provider.id}`]: true }));
    try {
      const payload = {
        nigerianMerchantAccepted: draft.nigerianMerchantAccepted,
        apiAccessApproved: draft.apiAccessApproved,
        marketplaceResaleApproved: draft.marketplaceResaleApproved,
        legalReviewApproved: draft.legalReviewApproved,
        paymentProcessingApproved: draft.paymentProcessingApproved,
        permittedActivities: values(draft.permittedActivities),
        approvedCountries: values(draft.approvedCountries),
        settlementCurrencies: values(draft.settlementCurrencies),
        providerConfirmationReference: draft.providerConfirmationReference.trim(),
        legalReviewReference: draft.legalReviewReference.trim(),
        paymentApprovalReference: draft.paymentApprovalReference.trim(),
        providerConfirmationDate: new Date(`${draft.providerConfirmationDate}T12:00:00.000Z`).toISOString(),
        ...(draft.reviewExpiresAt ? { reviewExpiresAt: new Date(`${draft.reviewExpiresAt}T12:00:00.000Z`).toISOString() } : {}),
      };
      await api.put(`/external-gift-cards/admin/providers/${provider.id}/commercial-approval`, payload);
      toast.success('Commercial approval record saved and audit logged');
      await refreshAll();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message ?? 'Approval record could not be saved');
    } finally {
      setBusy((b) => ({ ...b, [`approval-${provider.id}`]: false }));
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
              <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
                <div className="flex flex-wrap gap-3 items-end">
                  <input placeholder="provider code" value={newProvider.code} onChange={(e) => setNewProvider({ ...newProvider, code: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                  <input placeholder="provider name" value={newProvider.name} onChange={(e) => setNewProvider({ ...newProvider, name: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                  <input placeholder="Official API base URL" value={newProvider.baseUrl} onChange={(e) => setNewProvider({ ...newProvider, baseUrl: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm min-w-64" />
                  <select value={newProvider.mode} onChange={(e) => setNewProvider({ ...newProvider, mode: e.target.value })} className="border border-gray-300 rounded-lg px-3 py-2 text-sm">
                    <option value="SANDBOX">Sandbox</option><option value="PRODUCTION">Production</option>
                  </select>
                </div>
                <textarea placeholder={'Optional REST_GIFT_CARD_V1 config JSON (transport/auth/path/field mappings; derive only from official provider docs). Example: {"adapter":"REST_GIFT_CARD_V1","transport":{"authMode":"API_KEY_HEADER","apiKeyHeader":"X-API-Key"}}'} value={newProvider.configJson} onChange={(e) => setNewProvider({ ...newProvider, configJson: e.target.value })} rows={4} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs font-mono" />
                <div className="flex justify-end"><button onClick={addProvider} className="bg-primary-600 text-white text-sm rounded-lg px-4 py-2 hover:bg-primary-700">Add / update provider</button></div>
              </div>
              <div className="space-y-3">
                {providers.map((p) => {
                  const draft = approvalDraft(p);
                  return (
                  <div key={p.id} className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center gap-4">
                    <div>
                      <p className="font-semibold text-sm">{p.name} <span className="text-gray-400 font-mono">({p.code})</span></p>
                      <p className="text-xs text-gray-500">{p.mode} · status: <span className={p.status === 'ONLINE' ? 'text-green-600' : 'text-amber-600'}>{p.status}</span></p>
                    </div>
                    <button onClick={() => testProvider(p.id)} disabled={Boolean(busy[`test-${p.id}`])} className="text-xs border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50">{busy[`test-${p.id}`] ? 'Testing…' : 'Test connection'}</button>
                    <button onClick={() => syncProvider(p.id)} disabled={Boolean(busy[`sync-${p.id}`])} className="text-xs bg-primary-600 text-white rounded-lg px-3 py-1.5 hover:bg-primary-700 disabled:opacity-50">{busy[`sync-${p.id}`] ? 'Syncing…' : 'Sync catalog'}</button>
                    <span className="text-xs text-gray-400 ml-auto">Configure credentials via the API (client_id/client_secret/webhook_secret) — stored AES-encrypted.</span>
                    <div className="w-full border-t border-gray-100 pt-3 mt-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-xs font-semibold rounded-full px-2.5 py-1 ${p.launch_approved_for_buy ? 'bg-green-100 text-green-800' : p.mode === 'PRODUCTION' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-600'}`}>
                          {p.mode === 'PRODUCTION' ? (p.launch_approved_for_buy ? 'Production BUY gate approved' : 'Production BUY blocked') : 'Sandbox — no live approval'}
                        </span>
                        <span className="text-xs text-gray-500">Do not attest without provider-written confirmation and reviewed legal/payment evidence.</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                        {([
                          ['nigerianMerchantAccepted', 'Provider accepts a Nigerian-registered merchant'],
                          ['apiAccessApproved', 'Commercial API access approved'],
                          ['marketplaceResaleApproved', 'Third-party marketplace resale expressly approved'],
                          ['legalReviewApproved', 'Legal/compliance review completed'],
                          ['paymentProcessingApproved', 'Payment rail approved for this model'],
                        ] as const).map(([key, label]) => (
                          <label key={key} className="flex items-center gap-2 text-gray-700">
                            <input type="checkbox" checked={draft[key]} onChange={(e) => setApprovalDrafts((prev) => ({ ...prev, [p.id]: { ...draft, [key]: e.target.checked } }))} />
                            {label}
                          </label>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        {([
                          ['permittedActivities', 'Permitted activities (BUY, SELL, EXCHANGE, BULK)'],
                          ['approvedCountries', 'Approved card/customer countries (ISO-2)'],
                          ['settlementCurrencies', 'Approved settlement currencies (ISO-4217)'],
                        ] as const).map(([key, label]) => (
                          <label key={key} className="text-xs text-gray-600">{label}
                            <input value={draft[key]} onChange={(e) => setApprovalDrafts((prev) => ({ ...prev, [p.id]: { ...draft, [key]: e.target.value } }))} placeholder="comma-separated" className="block w-full border rounded px-2 py-1.5 mt-1" />
                          </label>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        {([
                          ['providerConfirmationReference', 'Provider email, contract or case reference'],
                          ['legalReviewReference', 'Legal review evidence reference'],
                          ['paymentApprovalReference', 'Payment provider approval reference'],
                        ] as const).map(([key, label]) => (
                          <label key={key} className="text-xs text-gray-600">{label}
                            <input value={draft[key]} onChange={(e) => setApprovalDrafts((prev) => ({ ...prev, [p.id]: { ...draft, [key]: e.target.value } }))} className="block w-full border rounded px-2 py-1.5 mt-1" />
                          </label>
                        ))}
                        <label className="text-xs text-gray-600">Provider confirmation date
                          <input type="date" value={draft.providerConfirmationDate} onChange={(e) => setApprovalDrafts((prev) => ({ ...prev, [p.id]: { ...draft, providerConfirmationDate: e.target.value } }))} className="block w-full border rounded px-2 py-1.5 mt-1" />
                        </label>
                        <label className="text-xs text-gray-600">Review expiry (optional)
                          <input type="date" value={draft.reviewExpiresAt} onChange={(e) => setApprovalDrafts((prev) => ({ ...prev, [p.id]: { ...draft, reviewExpiresAt: e.target.value } }))} className="block w-full border rounded px-2 py-1.5 mt-1" />
                        </label>
                      </div>
                      <button onClick={() => saveProviderApproval(p)} disabled={Boolean(busy[`approval-${p.id}`])} className="text-xs border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50">
                        {busy[`approval-${p.id}`] ? 'Saving…' : 'Save audited approval record'}
                      </button>
                    </div>
                  </div>
                  );
                })}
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
