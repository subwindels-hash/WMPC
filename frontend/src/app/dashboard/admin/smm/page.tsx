'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';

// ============================================================
// SMM Service Management (admin) — the social media services section
//
// The WMPC replacement for the legacy SmartPanel PHP admin screens
// (admin/provider.php + admin/services.php + admin/order.php), rebuilt as a
// Next.js client page talking to /api/v1/smm/admin/*. Provider API keys are
// write-only: the API never returns them, only whether one is stored.
//
// Deletion (a provider, or the whole service catalog) is confirmation-carrying:
// the dialog first asks the API what depends on the rows (orders, live
// subscriptions, custom rates, favourites), shows the server's own verdict for
// "deactivate" vs "delete permanently", and only then lets the admin echo the
// required phrase. Orders, wallet balances and ledger history are never part of
// the deletion — the backend refuses a permanent delete that would strand them.
// ============================================================

interface Provider {
  id: number; code: string; name: string; apiUrl: string; isActive: boolean; isSandbox: boolean;
  balance: number; balanceCurrency: string; defaultMarkupPct: number; timeoutMs: number;
  serviceCount: number; lastSyncedAt: string | null; lastError: string | null; hasApiKey: boolean;
  description: string | null;
}
interface Service {
  id: number; providerId: number; name: string; category: string; platform: string | null;
  kind: string; rate: number; currency: string; minQuantity: number; maxQuantity: number;
  dripfeed: boolean; refill: boolean; cancelable: boolean; isEnabled: boolean;
}
interface AdminOrder {
  id: number; userId: number; serviceName?: string; link: string; quantity: number;
  charge: number; currency: string; status: string; providerOrderId: string | null;
  remains: number | null; error: string | null; createdAt: string;
}
interface Stats {
  byStatus: Array<{ status: string; count: number; volume: number }>;
  activeProviders: number; enabledServices: number; deliveredRevenue: number;
}

/**
 * What a destructive action would reach, and the server's own verdict on each
 * mode. The impact preview comes from the API rather than being guessed here,
 * so the confirmation dialog can never understate the blast radius.
 */
interface DeletionDecision {
  mode: 'archive' | 'hard';
  allowed: boolean;
  code: string;
  message: string;
  servicesToDelete: number;
  servicesToDisable: number;
  subscriptionsToPause: number;
  ordersPreserved: number;
}
interface DeletionImpact {
  scope: { kind: 'provider' | 'catalog'; providerId: number | null; providerCode: string | null; providerName: string | null };
  impact: {
    services: number; enabledServices: number; ordersTotal: number; ordersActive: number;
    activeSubscriptions: number; customersAffected: number; favorites: number; userPrices: number;
    billedVolume: number; servicesPinned: number; providers: number; blockedByOtherTenant: number;
  };
  summary: string;
  requiredConfirmation: string;
  decisions: { archive: DeletionDecision; hard: DeletionDecision };
}
interface DeletionTarget {
  kind: 'provider' | 'catalog';
  providerId?: number;
  providerName?: string;
}

const STATUS_STYLE: Record<string, string> = {
  COMPLETED: 'bg-green-100 text-green-800',
  PARTIAL: 'bg-amber-100 text-amber-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  PROCESSING: 'bg-blue-50 text-blue-700',
  CHARGED: 'bg-primary-50 text-primary-700',
  PENDING: 'bg-gray-100 text-gray-700',
  CANCELED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-slate-100 text-slate-700',
  FAILED: 'bg-red-100 text-red-800',
};

const emptyDraft = {
  id: undefined as number | undefined,
  code: '',
  name: '',
  apiUrl: 'https://provider.example.com/api/v2',
  apiKey: '',
  isSandbox: true,
  isActive: true,
  defaultMarkupPct: '20',
  timeoutMs: '20000',
  description: '',
};

function SmmServiceManagement() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [draft, setDraft] = useState({ ...emptyDraft });
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  // Destructive management (delete provider / delete all services). The dialog
  // is driven by the server's impact preview, a chosen mode and a typed
  // confirmation — never by a bare window.confirm().
  const [deletion, setDeletion] = useState<DeletionTarget | null>(null);
  const [deletionImpact, setDeletionImpact] = useState<DeletionImpact | null>(null);
  const [deletePermanently, setDeletePermanently] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false);

  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    const [p, s, o, st] = await Promise.allSettled([
      api.get('/smm/admin/providers'),
      api.get('/smm/admin/services'),
      api.get('/smm/admin/orders'),
      api.get('/smm/admin/stats'),
    ]);
    // Accept each feed only in its expected shape; a degraded payload keeps
    // the previous (or empty) state instead of crashing the panels below.
    if (p.status === 'fulfilled' && Array.isArray(p.value?.data?.data)) setProviders(p.value.data.data);
    if (s.status === 'fulfilled' && Array.isArray(s.value?.data?.data)) setServices(s.value.data.data);
    if (o.status === 'fulfilled' && Array.isArray(o.value?.data?.data)) setOrders(o.value.data.data);
    const statsPayload = st.status === 'fulfilled' ? st.value?.data?.data : null;
    if (statsPayload && typeof statsPayload === 'object' && !Array.isArray(statsPayload)) setStats(statsPayload);
    const failed = [p, s, o, st].filter((r) => r.status === 'rejected').length;
    if (failed) setLoadError(`${failed} of 4 SMM data feeds could not be loaded. Lists below may be incomplete.`);
  }, []);

  useEffect(() => { load(); }, [load]);

  function failure(err: unknown, fallback: string) {
    const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
    toast.error(message || fallback);
  }

  async function saveProvider() {
    if (draft.name.trim().length < 2) { toast.error('Provider name is required'); return; }
    setBusy('provider');
    try {
      await api.put('/smm/admin/providers', {
        ...(draft.id ? { id: draft.id } : {}),
        ...(draft.code.trim() ? { code: draft.code.trim() } : {}),
        name: draft.name.trim(),
        apiUrl: draft.apiUrl.trim(),
        ...(draft.apiKey.trim() ? { apiKey: draft.apiKey.trim() } : {}),
        isSandbox: draft.isSandbox,
        isActive: draft.isActive,
        defaultMarkupPct: Number(draft.defaultMarkupPct) || 0,
        timeoutMs: Number(draft.timeoutMs) || 20000,
        description: draft.description.trim(),
      });
      toast.success('Provider saved');
      setDraft({ ...emptyDraft });
      load();
    } catch (err) { failure(err, 'Failed to save provider'); } finally { setBusy(null); }
  }

  async function syncServices(id: number) {
    setBusy(`sync-${id}`);
    try {
      const res = await api.post(`/smm/admin/providers/${id}/sync-services`);
      const data = res.data?.data;
      toast.success(`Synced ${data?.fetched ?? 0} services (${data?.created ?? 0} new, ${data?.updated ?? 0} updated, ${data?.disabled ?? 0} disabled)`);
      load();
    } catch (err) { failure(err, 'Service sync failed'); } finally { setBusy(null); }
  }

  async function syncBalance(id: number) {
    setBusy(`balance-${id}`);
    try {
      const res = await api.post(`/smm/admin/providers/${id}/sync-balance`);
      toast.success(`Balance: ${res.data?.data?.balanceCurrency} ${res.data?.data?.balance}`);
      load();
    } catch (err) { failure(err, 'Balance refresh failed'); } finally { setBusy(null); }
  }

  async function patchService(id: number, patch: Record<string, unknown>) {
    try {
      await api.patch(`/smm/admin/services/${id}`, patch);
      toast.success('Service updated');
      load();
    } catch (err) { failure(err, 'Failed to update service'); }
  }

  async function runSweep() {
    setBusy('sweep');
    try {
      const res = await api.post('/smm/admin/sweep', { limit: 100 });
      const data = res.data?.data;
      toast.success(`Sweep complete: ${data?.synced ?? 0}/${data?.considered ?? 0} orders synced`);
      load();
    } catch (err) { failure(err, 'Status sweep failed'); } finally { setBusy(null); }
  }

  // ---- Destructive management ------------------------------------------------

  function resetDeletion() {
    setDeletion(null);
    setDeletionImpact(null);
    setDeletePermanently(false);
    setConfirmText('');
    setDeleteReason('');
    setDeleteAcknowledged(false);
  }

  /** Ask the server what this delete would actually reach before asking twice. */
  async function openDeletion(target: DeletionTarget) {
    resetDeletion();
    setDeletion(target);
    setBusy('impact');
    try {
      const url = target.kind === 'provider'
        ? `/smm/admin/providers/${target.providerId}/impact`
        : '/smm/admin/services/impact';
      const res = await api.get(url);
      const payload = (res.data?.data ?? null) as DeletionImpact | null;
      setDeletionImpact(payload);
      // Default to the action the admin asked for when the server says it is
      // possible; fall back to deactivating when orders or subscriptions still
      // need the rows. The typed phrase and the acknowledgement gate either one.
      if (payload) setDeletePermanently(Boolean(payload.decisions?.hard?.allowed));
    } catch (err) {
      failure(err, 'Could not load the deletion preview');
      setDeletion(null);
    } finally {
      setBusy(null);
    }
  }

  async function confirmDeletion() {
    if (!deletion || !deletionImpact) return;
    const mode = deletePermanently ? 'hard' : 'archive';
    const decision = deletePermanently ? deletionImpact.decisions.hard : deletionImpact.decisions.archive;
    if (!decision.allowed) { toast.error(decision.message); return; }
    setBusy('delete');
    try {
      const url = deletion.kind === 'provider'
        ? `/smm/admin/providers/${deletion.providerId}`
        : '/smm/admin/services';
      const res = await api.delete(url, {
        data: {
          confirmation: confirmText.trim(),
          mode,
          ...(deleteReason.trim() ? { reason: deleteReason.trim() } : {}),
        },
      });
      const message = res.data?.data?.message;
      toast.success(message || (mode === 'hard' ? 'Deleted permanently' : 'Deactivated'));
      resetDeletion();
      await load();
    } catch (err) {
      // The API explains refusals (in-flight orders, history, tenant scope) —
      // surface that verbatim instead of a generic failure. The dialog stays
      // open so the admin can read it and act again.
      failure(err, 'Delete failed — nothing was changed');
    } finally {
      setBusy(null);
    }
  }

  const deleteDecision = deletionImpact
    ? (deletePermanently ? deletionImpact.decisions.hard : deletionImpact.decisions.archive)
    : null;
  const confirmationGiven = !!deletionImpact
    && confirmText.trim().toUpperCase() === deletionImpact.requiredConfirmation.toUpperCase();
  const canDelete = !!deleteDecision && deleteDecision.allowed && confirmationGiven && deleteAcknowledged && busy !== 'delete';

  const visibleServices = services.filter((service) =>
    !search.trim() || `${service.name} ${service.category}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">SMM Service Management</h1>
                {loadError && (
                  <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    {loadError}{' '}
                    <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
                  </div>
                )}
            <p className="text-sm text-gray-600">
              External SMM providers, the synced service catalog (priced per 1,000 units) and wallet-funded orders.
            </p>
          </div>
          <Button onClick={runSweep} disabled={busy === 'sweep'}>
            {busy === 'sweep' ? 'Syncing…' : 'Run status sweep'}
          </Button>
        </div>

        {stats && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card><p className="text-xs uppercase text-gray-500">Active providers</p><p className="text-2xl font-bold">{stats.activeProviders}</p></Card>
            <Card><p className="text-xs uppercase text-gray-500">Enabled services</p><p className="text-2xl font-bold">{stats.enabledServices}</p></Card>
            <Card><p className="text-xs uppercase text-gray-500">Delivered revenue</p><p className="text-2xl font-bold">{formatNaira(stats.deliveredRevenue)}</p></Card>
            <Card><p className="text-xs uppercase text-gray-500">Orders</p><p className="text-2xl font-bold">{(stats.byStatus ?? []).reduce((sum, row) => sum + row.count, 0)}</p></Card>
          </div>
        )}

        <Card>
          <h2 className="mb-1 text-lg font-semibold text-gray-900">{draft.id ? 'Edit provider' : 'Add provider'}</h2>
          <p className="mb-4 text-xs text-gray-500">
            Sandbox providers run in-process with no network egress. A live provider needs an https API URL and an API key,
            which is encrypted at rest and never returned by the API.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <Input label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Peak SMM" />
            <Input label="Code (optional)" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} placeholder="PEAK_SMM" />
            <Input label="API URL" value={draft.apiUrl} onChange={(e) => setDraft({ ...draft, apiUrl: e.target.value })} placeholder="https://panel.example.com/api/v2" />
            <Input label="API key" type="password" value={draft.apiKey} onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })} placeholder={draft.id ? 'unchanged' : 'provider API key'} />
            <Input label="Default markup %" value={draft.defaultMarkupPct} onChange={(e) => setDraft({ ...draft, defaultMarkupPct: e.target.value })} />
            <Input label="Timeout (ms)" value={draft.timeoutMs} onChange={(e) => setDraft({ ...draft, timeoutMs: e.target.value })} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-6">
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={draft.isSandbox} onChange={(e) => setDraft({ ...draft, isSandbox: e.target.checked })} />
              Sandbox provider
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />
              Active
            </label>
            <Button onClick={saveProvider} disabled={busy === 'provider'}>{busy === 'provider' ? 'Saving…' : 'Save provider'}</Button>
            {draft.id && <Button variant="secondary" onClick={() => setDraft({ ...emptyDraft })}>Cancel</Button>}
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Providers</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2">Provider</th><th>Mode</th><th>Balance</th><th>Services</th><th>Markup</th><th>Last sync</th><th></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {providers.map((provider) => (
                  <tr key={provider.id}>
                    <td className="py-2">
                      <p className="font-medium text-gray-900">{provider.name}</p>
                      <p className="text-xs text-gray-500">{provider.code} · {provider.apiUrl}</p>
                      {provider.lastError && <p className="text-xs text-red-600">{provider.lastError}</p>}
                    </td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${provider.isSandbox ? 'bg-gray-100 text-gray-700' : 'bg-green-100 text-green-800'}`}>
                        {provider.isSandbox ? 'Sandbox' : 'Live'}
                      </span>
                      {!provider.isActive && <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">disabled</span>}
                      {!provider.isSandbox && !provider.hasApiKey && <span className="ml-1 text-xs text-red-600">no key</span>}
                    </td>
                    <td>{provider.balanceCurrency} {provider.balance.toFixed(2)}</td>
                    <td>{provider.serviceCount}</td>
                    <td>{provider.defaultMarkupPct}%</td>
                    <td className="text-xs text-gray-500">{provider.lastSyncedAt ? formatDate(provider.lastSyncedAt) : 'never'}</td>
                    <td className="space-x-2 whitespace-nowrap py-2 text-right">
                      <Button size="sm" variant="secondary" onClick={() => syncServices(provider.id)} disabled={busy === `sync-${provider.id}`}>Sync services</Button>
                      <Button size="sm" variant="secondary" onClick={() => syncBalance(provider.id)} disabled={busy === `balance-${provider.id}`}>Balance</Button>
                      <Button size="sm" variant="secondary" onClick={() => setDraft({
                        id: provider.id, code: provider.code, name: provider.name, apiUrl: provider.apiUrl, apiKey: '',
                        isSandbox: provider.isSandbox, isActive: provider.isActive,
                        defaultMarkupPct: String(provider.defaultMarkupPct), timeoutMs: String(provider.timeoutMs),
                        description: provider.description ?? '',
                      })}>Edit</Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => openDeletion({ kind: 'provider', providerId: provider.id, providerName: provider.name })}
                        title="Delete provider — asks for confirmation and shows the impact first"
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
                {providers.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-gray-500">No providers yet — add a sandbox provider to try the full order flow.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-gray-900">Service catalog ({visibleServices.length})</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Input label="" placeholder="Search services…" value={search} onChange={(e) => setSearch(e.target.value)} />
              <Button
                size="sm"
                variant="danger"
                onClick={() => openDeletion({ kind: 'catalog' })}
                title="Delete every social media service — asks for an explicit confirmation first"
              >
                Delete all services
              </Button>
            </div>
          </div>
          <div className="max-h-[28rem] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-white text-left text-xs uppercase text-gray-500">
                <tr><th className="py-2">Service</th><th>Category</th><th>Type</th><th>Rate / 1k</th><th>Min–Max</th><th>Features</th><th></th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visibleServices.map((service) => (
                  <tr key={service.id} className={service.isEnabled ? '' : 'opacity-50'}>
                    <td className="py-2 font-medium text-gray-900">{service.name}</td>
                    <td>{service.category}</td>
                    <td className="text-xs">{service.kind.replace(/_/g, ' ').toLowerCase()}</td>
                    <td>{formatNaira(service.rate)}</td>
                    <td className="text-xs">{service.minQuantity.toLocaleString()}–{service.maxQuantity.toLocaleString()}</td>
                    <td className="space-x-1 text-xs">
                      {service.dripfeed && <span className="rounded bg-blue-50 px-1.5 py-0.5 text-blue-700">drip</span>}
                      {service.refill && <span className="rounded bg-green-50 px-1.5 py-0.5 text-green-700">refill</span>}
                      {service.cancelable && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">cancel</span>}
                    </td>
                    <td className="whitespace-nowrap py-2 text-right">
                      <Button size="sm" variant="secondary" onClick={() => patchService(service.id, { isEnabled: !service.isEnabled })}>
                        {service.isEnabled ? 'Disable' : 'Enable'}
                      </Button>
                    </td>
                  </tr>
                ))}
                {visibleServices.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-gray-500">No services — run “Sync services” on a provider.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold text-gray-900">Recent orders</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr><th className="py-2">#</th><th>Service</th><th>Link</th><th>Qty</th><th>Charge</th><th>Status</th><th>Placed</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="py-2">{order.id}</td>
                    <td>{order.serviceName ?? `#${order.id}`}</td>
                    <td className="max-w-[16rem] truncate text-xs text-blue-700">{order.link}</td>
                    <td>{order.quantity.toLocaleString()}</td>
                    <td>{formatNaira(order.charge)}</td>
                    <td>
                      <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[order.status] ?? 'bg-gray-100 text-gray-700'}`}>{order.status}</span>
                      {order.remains ? <span className="ml-1 text-xs text-gray-500">{order.remains} left</span> : null}
                    </td>
                    <td className="text-xs text-gray-500">{formatDate(order.createdAt)}</td>
                  </tr>
                ))}
                {orders.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-gray-500">No SMM orders yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>

        {deletion && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            role="presentation"
            onClick={(e) => { if (e.target === e.currentTarget && busy !== 'delete') resetDeletion(); }}
          >
            <div
              className="max-h-[92vh] w-full max-w-2xl overflow-y-auto"
              role="dialog"
              aria-modal="true"
              aria-label={deletion.kind === 'provider' ? 'Delete social media provider' : 'Delete all social media services'}
            >
              <Card className="space-y-4 p-6">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {deletion.kind === 'provider'
                      ? `Delete provider — ${deletion.providerName ?? `#${deletion.providerId}`}`
                      : 'Delete all social media services'}
                  </h3>
                  <p className="mt-1 text-sm text-gray-600">
                    {deletion.kind === 'provider'
                      ? 'This removes a service provider and, if you choose a permanent delete, the catalog rows synced from it.'
                      : 'This clears the social media service catalog customers order from. Providers stay; only their service rows are affected.'}
                  </p>
                </div>

                {busy === 'impact' || !deletionImpact ? (
                  <p className="py-6 text-center text-sm text-gray-500">Checking what depends on this…</p>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                      {[
                        { label: 'Services', value: `${deletionImpact.impact.services}`, note: `${deletionImpact.impact.enabledServices} enabled` },
                        { label: 'Orders', value: `${deletionImpact.impact.ordersTotal}`, note: `${deletionImpact.impact.ordersActive} in flight` },
                        { label: 'Customers', value: `${deletionImpact.impact.customersAffected}`, note: `${deletionImpact.impact.activeSubscriptions} live subs` },
                        { label: 'Billed', value: formatNaira(deletionImpact.impact.billedVolume), note: 'history kept' },
                      ].map((cell) => (
                        <div key={cell.label} className="rounded-lg border border-gray-200 p-2">
                          <p className="text-xs uppercase text-gray-500">{cell.label}</p>
                          <p className="text-lg font-bold text-gray-900">{cell.value}</p>
                          <p className="text-xs text-gray-500">{cell.note}</p>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                      <p className="font-medium">What this affects</p>
                      <p className="mt-1 text-gray-600">{deletionImpact.summary}</p>
                      <ul className="mt-2 space-y-1 text-xs text-gray-600">
                        <li>• Orders, wallet balances and ledger entries are <strong>never</strong> deleted — they stay as the financial record of what was sold.</li>
                        <li>• A service an order or subscription still points at cannot be physically removed; it is switched off instead.</li>
                        <li>• {deletionImpact.impact.favorites} favourite(s) and {deletionImpact.impact.userPrices} custom rate(s) reference these services.</li>
                        {deletionImpact.impact.blockedByOtherTenant > 0 && (
                          <li className="text-amber-700">
                            • {deletionImpact.impact.blockedByOtherTenant} row(s) belong to another tenant and are out of this account’s reach.
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      {(['archive', 'hard'] as const).map((mode) => {
                        const decision = mode === 'hard' ? deletionImpact.decisions.hard : deletionImpact.decisions.archive;
                        const selected = (mode === 'hard') === deletePermanently;
                        const title = mode === 'archive' ? 'Deactivate (recommended, reversible)' : 'Delete permanently';
                        const detail = decision.allowed ? decision.message : `Not available: ${decision.message}`;
                        return (
                          <label
                            key={mode}
                            className={`block cursor-pointer rounded-lg border p-3 text-sm ${selected ? 'border-slate-500 bg-[#E5E7EB]' : 'border-gray-200'} ${decision.allowed ? '' : 'opacity-70'}`}
                          >
                            <input
                              type="radio"
                              name="smm-deletion-mode"
                              className="mr-2 align-top"
                              checked={selected}
                              disabled={!decision.allowed}
                              onChange={() => { setDeletePermanently(mode === 'hard'); setDeleteAcknowledged(false); }}
                            />
                            <span className="font-medium text-gray-900">{title}</span>
                            <span className={`mt-1 block text-xs ${decision.allowed ? 'text-gray-600' : 'text-red-700'}`}>{detail}</span>
                            {mode === 'hard' && decision.allowed && (
                              <span className="mt-1 block text-xs font-medium text-red-700">
                                Physically removes {decision.servicesToDelete} service row(s)
                                {deletion.kind === 'provider' ? ' and the provider itself' : ''};
                                {' '}{decision.servicesToDisable} pinned by history are switched off instead. Cannot be undone.
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>

                    {deleteDecision?.allowed && deletePermanently && (
                      <Input
                        label="Reason (recorded in the audit trail)"
                        value={deleteReason}
                        onChange={(e) => setDeleteReason(e.target.value)}
                        placeholder="e.g. provider contract ended, catalog re-sourced"
                      />
                    )}

                    <Input
                      label={`Type ${deletionImpact.requiredConfirmation || 'the provider code'} to confirm`}
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder={deletionImpact.requiredConfirmation}
                    />

                    <label className="flex items-start gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={deleteAcknowledged}
                        onChange={(e) => setDeleteAcknowledged(e.target.checked)}
                      />
                      <span>
                        {deletePermanently
                          ? `I understand ${deleteDecision?.servicesToDelete ?? 0} row(s) will be deleted permanently and cannot be restored.`
                          : 'I understand the affected services disappear from the customer catalog until this is undone.'}
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <Button variant="secondary" onClick={resetDeletion} disabled={busy === 'delete'}>Cancel</Button>
                      <Button variant="danger" onClick={confirmDeletion} disabled={!canDelete}>
                        {busy === 'delete' ? 'Working…' : deletePermanently ? 'Delete permanently' : 'Deactivate'}
                      </Button>
                    </div>
                    {!confirmationGiven && (
                      <p className="text-right text-xs text-gray-500">
                        {deleteDecision?.allowed
                          ? 'Type the confirmation phrase exactly to enable this action.'
                          : 'Choose an available option to continue.'}
                      </p>
                    )}
                  </>
                )}
              </Card>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

export default function SmmServiceManagementPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <SmmServiceManagement />
    </ProtectedRoute>
  );
}
