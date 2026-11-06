'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { formatNaira } from '@/lib/constants';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import {
  adminAudit,
  adminBilling,
  adminCreatePickupLocation,
  adminDashboard,
  adminPickupLocations,
  adminPolicy,
  adminProviders,
  adminShipments,
  adminSweepDeadlines,
  adminSweepUncollected,
  adminUpdatePolicy,
  adminUpdateProvider,
  adminVerifyPickupLocation,
  adminWebhookHealth,
  errorMessage,
  type AdminBillingRecord,
  type AdminDeliveryDashboard,
  type AdminPickupLocation,
  type AdminProvider,
  type AdminShipmentRow,
  type DeliveryPolicyView,
} from '@/lib/delivery';

/**
 * Admin / Super Admin → Delivery console.
 *
 * Read-only operational surfaces are available to ADMIN; anything that changes
 * commercial configuration (providers, credentials, policy, zones, rates) is
 * SUPER_ADMIN-only in the API, and this page reflects that: a non-super admin
 * sees the controls disabled rather than a request that will 403.
 */
type Tab = 'overview' | 'shipments' | 'providers' | 'policy' | 'pickup' | 'billing' | 'audit';

const TABS: Array<{ value: Tab; label: string }> = [
  { value: 'overview', label: 'Overview' },
  { value: 'shipments', label: 'Shipments & exceptions' },
  { value: 'providers', label: 'Providers' },
  { value: 'policy', label: 'Policy' },
  { value: 'pickup', label: 'Pickup network' },
  { value: 'billing', label: 'Invoices & reconciliation' },
  { value: 'audit', label: 'Audit trail' },
];

export default function AdminDeliveryPage() {
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const isSuperAdmin = role === 'SUPER_ADMIN';
  const [tab, setTab] = useState<Tab>('overview');
  const [dashboard, setDashboard] = useState<AdminDeliveryDashboard | null>(null);
  const [shipments, setShipments] = useState<AdminShipmentRow[]>([]);
  const [providers, setProviders] = useState<AdminProvider[]>([]);
  const [policy, setPolicy] = useState<DeliveryPolicyView | null>(null);
  const [pickup, setPickup] = useState<AdminPickupLocation[]>([]);
  const [billing, setBilling] = useState<AdminBillingRecord[]>([]);
  const [audit, setAudit] = useState<Array<Record<string, unknown>>>([]);
  const [webhooks, setWebhooks] = useState<Record<string, unknown> | null>(null);
  const [exceptionOnly, setExceptionOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draftPolicy, setDraftPolicy] = useState<Record<string, unknown>>({});
  const [newPoint, setNewPoint] = useState({ code: '', name: '', address: '', city: '', state: '', phone: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'overview') {
        const [stats, health] = await Promise.all([adminDashboard(), adminWebhookHealth().catch(() => null)]);
        setDashboard(stats);
        setWebhooks(health);
      } else if (tab === 'shipments') {
        const result = await adminShipments({ exceptionOnly, limit: 25 });
        setShipments(result.items);
      } else if (tab === 'providers') {
        setProviders(await adminProviders());
      } else if (tab === 'policy') {
        setPolicy(await adminPolicy());
      } else if (tab === 'pickup') {
        setPickup(await adminPickupLocations());
      } else if (tab === 'billing') {
        setBilling(await adminBilling());
      } else if (tab === 'audit') {
        setAudit(await adminAudit({ limit: 100 }));
      }
    } catch (err) {
      setError(errorMessage(err, 'Could not load the delivery console'));
    } finally {
      setLoading(false);
    }
  }, [tab, exceptionOnly]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, success: string) {
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await load();
    } catch (err) {
      setError(errorMessage(err, 'That action was refused'));
    }
  }

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">Platform operations</p>
              <h1 className="text-2xl font-black text-slate-900">Delivery control centre</h1>
              {isSuperAdmin && <a href="/admin/global-logistics" className="mt-2 inline-block text-sm font-semibold text-blue-700 underline">Global logistics registry</a>}
              <p className="mt-1 text-sm text-slate-600">
                Provider configuration, network pricing, shipments, exceptions, pickup locations, invoices and the audit trail.
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => void run(() => adminSweepDeadlines(), 'Deadline sweep finished — reminders and escalations processed.')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800">
                Run deadline sweep
              </button>
              <button type="button" onClick={() => void run(() => adminSweepUncollected(), 'Uncollected-parcel sweep finished.')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-800">
                Sweep uncollected
              </button>
              <button type="button" onClick={() => void load()} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white">
                Refresh
              </button>
            </div>
          </header>

          <nav className="flex flex-wrap gap-2" aria-label="Delivery console sections">
            {TABS.map((entry) => (
              <button
                key={entry.value}
                type="button"
                onClick={() => setTab(entry.value)}
                aria-pressed={tab === entry.value}
                className={`rounded-full px-3 py-1.5 text-[11px] font-bold ring-1 ${
                  tab === entry.value ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-300'
                }`}
              >
                {entry.label}
              </button>
            ))}
          </nav>

          {notice && <p className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800 ring-1 ring-emerald-200">{notice}</p>}
          {error && <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700 ring-1 ring-rose-200">{error}</p>}
          {!isSuperAdmin && (tab === 'providers' || tab === 'policy') && (
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 ring-1 ring-amber-200">
              Commercial configuration (providers, credentials, platform policy) is SUPER_ADMIN only. You can inspect it here; changes will be refused.
            </p>
          )}

          {loading && <p className="text-sm text-slate-500">Loading…</p>}

          {tab === 'overview' && dashboard && (
            <div className="space-y-4">
              <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Enabled providers', String(dashboard.enabledProviders)],
                  ['Quotes (24h)', String(dashboard.quotesLast24h)],
                  ['Open exceptions', String(dashboard.openExceptions)],
                  ['Delayed > 5 days', String(dashboard.delayedShipments)],
                  ['Failed attempts', String(dashboard.failedAttempts)],
                  ['Open provider invoices', String(dashboard.providerInvoicesOpen)],
                  ['Avg delivery (30d)', dashboard.avgDeliveryHours30d == null ? 'No data yet' : `${dashboard.avgDeliveryHours30d} h`],
                  ['Shipping revenue (30d)', formatNaira(dashboard.shippingRevenue30d)],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
                    <p className="mt-1 text-lg font-black text-slate-900">{value}</p>
                  </div>
                ))}
              </section>

              <section className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h2 className="text-sm font-extrabold text-slate-900">Shipments by status</h2>
                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                    {Object.entries(dashboard.shipmentsByStatus).length === 0 && <li className="text-slate-500">No shipments yet.</li>}
                    {Object.entries(dashboard.shipmentsByStatus).map(([label, count]) => (
                      <li key={label} className="flex justify-between">
                        <span>{label}</span>
                        <span className="font-bold">{count}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <h2 className="text-sm font-extrabold text-slate-900">Webhooks (24h)</h2>
                  <ul className="mt-2 space-y-1 text-xs text-slate-700">
                    {Object.entries(dashboard.webhooksLast24h).length === 0 && <li className="text-slate-500">No webhook traffic.</li>}
                    {Object.entries(dashboard.webhooksLast24h).map(([status, count]) => (
                      <li key={status} className="flex justify-between">
                        <span>{status}</span>
                        <span className="font-bold">{count}</span>
                      </li>
                    ))}
                  </ul>
                  {webhooks && (
                    <pre className="mt-2 max-h-32 overflow-auto rounded bg-slate-50 p-2 text-[10px] text-slate-600">
                      {JSON.stringify(webhooks, null, 2)}
                    </pre>
                  )}
                </div>
              </section>
            </div>
          )}

          {tab === 'shipments' && (
            <div className="space-y-3">
              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700">
                <input type="checkbox" checked={exceptionOnly} onChange={(event) => setExceptionOnly(event.target.checked)} />
                Only shipments with exceptions or failed attempts
              </label>
              {shipments.length === 0 ? (
                <p className="text-sm text-slate-500">No shipments match this filter.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Tracking</th>
                        <th className="px-3 py-2">Order</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Provider</th>
                        <th className="px-3 py-2">Charge</th>
                        <th className="px-3 py-2">Cost</th>
                        <th className="px-3 py-2">Exceptions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {shipments.map((row) => (
                        <tr key={row.id} className="border-t border-slate-100">
                          <td className="px-3 py-2 font-mono text-[11px]">{row.tracking_number}</td>
                          <td className="px-3 py-2">{row.order?.order_number ?? `#${row.id}`}</td>
                          <td className="px-3 py-2">{row.status.replace(/_/g, ' ').toLowerCase()}</td>
                          <td className="px-3 py-2">{row.provider?.name ?? row.provider_code ?? 'WMPC'}</td>
                          <td className="px-3 py-2">{formatNaira(Number(row.customer_charge ?? 0))}</td>
                          <td className="px-3 py-2">{row.provider_cost == null ? '—' : formatNaira(Number(row.provider_cost))}</td>
                          <td className="px-3 py-2">
                            {row.exceptions && row.exceptions.length > 0 ? (
                              <span className="text-rose-700">{row.exceptions.map((exception) => exception.reason).join('; ')}</span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'providers' && (
            <div className="space-y-3">
              {providers.map((provider) => (
                <article key={provider.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-slate-900">
                        {provider.name} <span className="font-mono text-[11px] text-slate-500">{provider.code}</span>
                      </p>
                      <p className="text-[11px] text-slate-500">
                        adapter {provider.adapter} · {provider.is_sandbox ? 'sandbox' : 'live'} · priority {provider.priority}
                        {provider.commercial_reference ? ` · agreement ${provider.commercial_reference}` : ' · no commercial reference recorded'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        credentials: {JSON.stringify(provider.credentials)} · webhook secret {provider.webhookSecretConfigured ? 'configured' : 'missing'}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className={`rounded-full px-2 py-1 text-[10px] font-black uppercase tracking-wider ${
                        provider.is_enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                      }`}>
                        {provider.is_enabled ? 'enabled' : 'disabled'}
                      </span>
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={!isSuperAdmin}
                          onClick={() => void run(
                            () => adminUpdateProvider(provider.id, { isEnabled: !provider.is_enabled }),
                            provider.is_enabled ? 'Provider disabled.' : 'Provider enabled.',
                          )}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-[10px] font-bold text-slate-800 disabled:opacity-50"
                        >
                          {provider.is_enabled ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </div>
                  </div>
                  {!provider.is_enabled && (
                    <p className="mt-2 text-[11px] leading-5 text-slate-500">
                      Enabling requires the commercial/API reference for this provider and its credentials. Sandbox providers
                      cannot be enabled in production.
                    </p>
                  )}
                </article>
              ))}
              {providers.length === 0 && (
                <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600">
                  No delivery provider is configured. Checkout will not offer a delivery option until one is enabled.
                </p>
              )}
            </div>
          )}

          {tab === 'policy' && policy && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ['vendor_accept_deadline_hours', 'Vendor accept deadline (hours)', 'vendorAcceptDeadlineHours'],
                  ['vendor_dispatch_deadline_hours', 'Vendor dispatch deadline (hours)', 'vendorDispatchDeadlineHours'],
                  ['reminder_lead_hours', 'Reminder lead (hours)', 'reminderLeadHours'],
                  ['escalation_hours', 'Escalation after (hours)', 'escalationHours'],
                  ['escrow_release_after_delivery_days', 'Escrow release after delivery (days)', 'escrowReleaseAfterDeliveryDays'],
                  ['pickup_collection_deadline_days', 'Pickup collection deadline (days)', 'pickupCollectionDeadlineDays'],
                  ['max_quote_age_minutes', 'Quote validity (minutes)', 'maxQuoteAgeMinutes'],
                  ['min_delivery_charge', 'Minimum delivery charge (₦)', 'minDeliveryCharge'],
                ] as Array<[string, string, string]>).map(([rowKey, label, patchKey]) => (
                  <label key={rowKey} className="text-[11px] font-bold text-slate-700">
                    {label}
                    <input
                      type="number"
                      defaultValue={String(policy[rowKey as keyof DeliveryPolicyView] ?? '')}
                      onChange={(event) => setDraftPolicy((prev) => ({ ...prev, [patchKey]: Number(event.target.value) }))}
                      className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-normal"
                    />
                  </label>
                ))}
                {([
                  ['delivery_otp_required', 'Require customer delivery code', 'deliveryOtpRequired'],
                  ['cod_enabled', 'Cash on delivery enabled', 'codEnabled'],
                  ['pickup_points_enabled', 'Pickup points enabled', 'pickupPointsEnabled'],
                  ['warehouse_fulfilment_enabled', 'Warehouse fulfilment enabled', 'warehouseFulfilmentEnabled'],
                ] as Array<[string, string, string]>).map(([rowKey, label, patchKey]) => (
                  <label key={rowKey} className="flex items-center gap-2 text-[11px] font-bold text-slate-700">
                    <input
                      type="checkbox"
                      defaultChecked={Boolean(policy[rowKey as keyof DeliveryPolicyView])}
                      onChange={(event) => setDraftPolicy((prev) => ({ ...prev, [patchKey]: event.target.checked }))}
                    />
                    {label}
                  </label>
                ))}
              </div>
              <button
                type="button"
                disabled={!isSuperAdmin || Object.keys(draftPolicy).length === 0}
                onClick={() => void run(() => adminUpdatePolicy(draftPolicy), 'Delivery policy updated and audited.')}
                className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                Save policy
              </button>
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                Enabling pickup points or warehouse fulfilment is refused while no verified pickup point / active warehouse
                exists — the promise would be impossible to keep.
              </p>
            </div>
          )}

          {tab === 'pickup' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h2 className="text-sm font-extrabold text-slate-900">Add a pickup point</h2>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {([
                    ['code', 'Code'],
                    ['name', 'Name'],
                    ['address', 'Address'],
                    ['city', 'City'],
                    ['state', 'State'],
                    ['phone', 'Phone'],
                  ] as Array<[keyof typeof newPoint, string]>).map(([field, label]) => (
                    <label key={field} className="text-[11px] font-bold text-slate-700">
                      {label}
                      <input
                        value={newPoint[field]}
                        onChange={(event) => setNewPoint({ ...newPoint, [field]: event.target.value })}
                        className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-xs font-normal"
                      />
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={!isSuperAdmin}
                  onClick={() => void run(
                    () => adminCreatePickupLocation({ ...newPoint, country: 'NG', operatingHours: {} }),
                    'Pickup point created. It stays hidden from customers until it is verified.',
                  )}
                  className="mt-3 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  Create (unverified)
                </button>
              </div>

              <div className="space-y-2">
                {pickup.map((location) => (
                  <article key={location.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-slate-900">{location.name}</p>
                        <p className="text-[11px] text-slate-600">{location.address}, {location.city}, {location.state}</p>
                        <p className="text-[11px] text-slate-500">
                          {location.code} · {location.status.toLowerCase()} · {location.is_active ? 'active' : 'inactive'}
                          {location.verified_at ? ` · verified ${new Date(location.verified_at).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                      {location.status !== 'VERIFIED' && (
                        <button
                          type="button"
                          onClick={() => {
                            const note = window.prompt('What did you verify on site? (lease, staffing, hours, contact)');
                            if (note && note.trim().length >= 10) {
                              void run(
                                () => adminVerifyPickupLocation(location.id, note.trim()),
                                'Pickup point verified — it can now be offered to customers.',
                              );
                            }
                          }}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white"
                        >
                          Verify
                        </button>
                      )}
                    </div>
                  </article>
                ))}
                {pickup.length === 0 && <p className="text-sm text-slate-500">No pickup locations configured.</p>}
              </div>
            </div>
          )}

          {tab === 'billing' && (
            <div className="space-y-2">
              {billing.map((record) => (
                <article key={record.id} className="rounded-xl border border-slate-200 bg-white p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-slate-900">{record.invoice_ref} · shipment {record.shipment_id ?? '—'}</p>
                      <p className="text-slate-600">
                        Provider billed {formatNaira(Number(record.amount))} · customer paid {formatNaira(Number(record.customer_charge ?? 0))} ·
                        variance {formatNaira(Number(record.variance ?? 0))}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-black uppercase tracking-wider text-slate-700">
                      {record.status.toLowerCase()}
                    </span>
                  </div>
                </article>
              ))}
              {billing.length === 0 && <p className="text-sm text-slate-500">No provider invoices recorded.</p>}
            </div>
          )}

          {tab === 'audit' && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="min-w-full text-left text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2">When</th>
                    <th className="px-3 py-2">Action</th>
                    <th className="px-3 py-2">Entity</th>
                    <th className="px-3 py-2">Actor</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((entry, index) => (
                    <tr key={String(entry.id ?? index)} className="border-t border-slate-100">
                      <td className="px-3 py-2">{entry.created_at ? new Date(String(entry.created_at)).toLocaleString(undefined) : '—'}</td>
                      <td className="px-3 py-2 font-mono text-[11px]">{String(entry.action ?? '')}</td>
                      <td className="px-3 py-2">{String(entry.entity_type ?? '')} {String(entry.entity_id ?? '')}</td>
                      <td className="px-3 py-2">{String(entry.actor_role ?? '')} {String(entry.actor_id ?? '')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {audit.length === 0 && <p className="p-4 text-sm text-slate-500">No audit entries yet.</p>}
            </div>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
