'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import toast from 'react-hot-toast';

const CATEGORIES = ['LIVESTOCK', 'POULTRY', 'BIRDS', 'FISH_AQUACULTURE', 'RABBITS', 'GOATS', 'SHEEP', 'CATTLE', 'OTHER'];
const FULFILLMENT_METHODS = ['VENDOR_PICKUP', 'CUSTOMER_PICKUP', 'FARM_COLLECTION', 'APPROVED_ANIMAL_TRANSPORT', 'SPECIALIZED_DELIVERY'];
const toList = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

interface PolicyForm {
  allowedCategories: string[];
  restrictedCategories: string[];
  prohibitedCategories: string[];
  requireApproval: boolean;
  requireDocumentation: boolean;
  requireSellerVerification: boolean;
  pickupOnlyRegions: string;
  deliveryEnabledRegions: string;
  fulfillmentMethods: string[];
}

const DEFAULT_FORM: PolicyForm = {
  allowedCategories: ['GOATS', 'SHEEP', 'CATTLE'],
  restrictedCategories: [],
  prohibitedCategories: [],
  requireApproval: true,
  requireDocumentation: true,
  requireSellerVerification: true,
  pickupOnlyRegions: '',
  deliveryEnabledRegions: '',
  fulfillmentMethods: ['VENDOR_PICKUP', 'CUSTOMER_PICKUP', 'FARM_COLLECTION', 'APPROVED_ANIMAL_TRANSPORT'],
};

/**
 * The policy upsert REPLACES the active policy wholesale, so the editor must
 * start from the live policy and round-trip every field it does not render.
 * The previous version never loaded the fetched policy into the form (it
 * only printed it as JSON) and always saved its hard-coded defaults —
 * silently wiping the live policy's countries, regions, age/quantity limits
 * and category rules on every save.
 */
export default function AdminAnimalLivestockPage() {
  const [policy, setPolicy] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [form, setForm] = useState<PolicyForm>(DEFAULT_FORM);
  // Fields the upsert writes but this form does not render controls for.
  // Captured verbatim on load and merged back on save so they survive.
  const [preserved, setPreserved] = useState<Record<string, unknown>>({});
  const [vendorId, setVendorId] = useState('');
  const [msg, setMsg] = useState('');
  const [msgIsError, setMsgIsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [policyLoadError, setPolicyLoadError] = useState(false);

  const showMsg = (text: string, isError = false) => {
    setMsg(text);
    setMsgIsError(isError);
  };

  const load = useCallback(async () => {
    setLoading(true);
    const [policyRes, analyticsRes] = await Promise.allSettled([
      api.get('/animal-marketplace/policy'),
      api.get('/animal-marketplace/analytics'),
    ]);
    if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value.data?.data ?? null);
    if (policyRes.status === 'fulfilled') {
      setPolicyLoadError(false);
      const live = policyRes.value.data?.data;
      setPolicy(live ?? null);
      if (live) {
        setForm({
          allowedCategories: live.allowed_categories ?? [],
          restrictedCategories: live.restricted_categories ?? [],
          prohibitedCategories: live.prohibited_categories ?? [],
          requireApproval: live.require_approval ?? true,
          requireDocumentation: live.require_documentation ?? false,
          requireSellerVerification: live.require_seller_verification ?? true,
          pickupOnlyRegions: (live.pickup_only_regions ?? []).join(', '),
          deliveryEnabledRegions: (live.delivery_enabled_regions ?? []).join(', '),
          fulfillmentMethods: live.fulfillment_methods ?? [],
        });
        setPreserved({
          allowedCountries: live.allowed_countries ?? [],
          restrictedCountries: live.restricted_countries ?? [],
          allowedStates: live.allowed_states ?? [],
          restrictedStates: live.restricted_states ?? [],
          allowedCities: live.allowed_cities ?? [],
          restrictedCities: live.restricted_cities ?? [],
          minAgeMonths: live.min_age_months != null ? Number(live.min_age_months) : undefined,
          maxAgeMonths: live.max_age_months != null ? Number(live.max_age_months) : undefined,
          minQuantity: live.min_quantity ?? undefined,
          maxQuantity: live.max_quantity ?? undefined,
          transportRules: live.transport_rules ?? undefined,
          documentationRequirements: live.documentation_requirements ?? undefined,
        });
      }
    } else {
      // A failed load is NOT the same as "no policy yet": only a rejection
      // blocks saving. A successful empty response lets the admin create
      // the first policy from the form.
      setPolicyLoadError(true);
      showMsg('The live animal policy could not be loaded. Saving is disabled so defaults cannot overwrite it.', true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const policyLoadFailed = !loading && policyLoadError;

  async function savePolicy() {
    if (policyLoadFailed) return;
    setSaving(true);
    showMsg('Saving…');
    try {
      const payload = {
        ...preserved,
        allowedCategories: form.allowedCategories,
        restrictedCategories: form.restrictedCategories,
        prohibitedCategories: form.prohibitedCategories,
        requireApproval: form.requireApproval,
        requireDocumentation: form.requireDocumentation,
        requireSellerVerification: form.requireSellerVerification,
        pickupOnlyRegions: toList(form.pickupOnlyRegions),
        deliveryEnabledRegions: toList(form.deliveryEnabledRegions),
        fulfillmentMethods: form.fulfillmentMethods,
      };
      const res = await api.put('/animal-marketplace/policy', payload);
      setPolicy(res.data?.data ?? policy);
      showMsg('Policy saved and audited.');
      void load();
    } catch (err: any) {
      showMsg(err?.response?.data?.error?.message || 'Policy could not be saved.', true);
    } finally {
      setSaving(false);
    }
  }

  async function review(status: string) {
    const id = Number(vendorId);
    if (!vendorId.trim() || !Number.isSafeInteger(id) || id <= 0) {
      showMsg('Enter a valid numeric vendor ID.', true);
      return;
    }
    setReviewing(true);
    try {
      await api.post(`/animal-marketplace/sellers/${id}/review`, { status, note: `Admin action: ${status}` });
      showMsg(`Seller ${id} marked ${status}.`);
    } catch (err: any) {
      showMsg(err?.response?.data?.error?.message || 'Seller review failed.', true);
    } finally {
      setReviewing(false);
    }
  }

  const toggle = (key: 'allowedCategories' | 'restrictedCategories' | 'prohibitedCategories' | 'fulfillmentMethods', value: string) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((x: string) => x !== value) : [...f[key], value] }));

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Animal &amp; Livestock Controls</h1>
            <p className="text-sm text-gray-500">Reuses WMPC Super Admin, KYC/KYB, feature flags, audit log, product, cart, checkout and payment systems.</p>
          </div>

          {analytics && <div className="grid gap-4 md:grid-cols-4">
            {[['Active listings', analytics.activeListings], ['Approved sellers', analytics.approvedSellers], ['Orders', analytics.orders], ['GMV', analytics.gmv]].map(([label, value]) => (
              <div key={label as string} className="rounded-xl border bg-white p-4"><div className="text-xs text-gray-500">{label}</div><div className="text-xl font-bold">{String(value ?? '—')}</div></div>
            ))}
          </div>}

          <div className="rounded-xl border bg-white p-5 space-y-4">
            <h2 className="font-semibold">Category policy</h2>
            {loading ? (
              <div className="h-32 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
            ) : (
              <>
                <div className="grid gap-3 md:grid-cols-3">
                  {(['allowedCategories', 'restrictedCategories', 'prohibitedCategories'] as const).map((key) => (
                    <div key={key}>
                      <div className="text-sm font-medium capitalize mb-2">{key.replace(/([A-Z])/g, ' $1')}</div>
                      <div className="space-y-1">
                        {CATEGORIES.map((c) => (
                          <label key={c} className="flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={form[key].includes(c)} onChange={() => toggle(key, c)} />{c.replace(/_/g, ' ')}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="text-sm font-medium mb-2">Fulfillment methods</div>
                  <div className="flex flex-wrap gap-3">
                    {FULFILLMENT_METHODS.map((m) => (
                      <label key={m} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form.fulfillmentMethods.includes(m)} onChange={() => toggle('fulfillmentMethods', m)} />{m.replace(/_/g, ' ')}
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.requireApproval} onChange={(e) => setForm({ ...form, requireApproval: e.target.checked })} />Require listing approval</label>
                  <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.requireDocumentation} onChange={(e) => setForm({ ...form, requireDocumentation: e.target.checked })} />Require documentation</label>
                  <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.requireSellerVerification} onChange={(e) => setForm({ ...form, requireSellerVerification: e.target.checked })} />Require seller verification</label>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">Pickup-only regions (comma-separated)</span>
                    <input
                      className="w-full border rounded p-2"
                      value={form.pickupOnlyRegions}
                      onChange={(e) => setForm({ ...form, pickupOnlyRegions: e.target.value })}
                      placeholder="e.g. NG, GH"
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium">Delivery-enabled regions (comma-separated)</span>
                    <input
                      className="w-full border rounded p-2"
                      value={form.deliveryEnabledRegions}
                      onChange={(e) => setForm({ ...form, deliveryEnabledRegions: e.target.value })}
                      placeholder="Empty = no region restriction"
                    />
                  </label>
                </div>
                <button onClick={() => void savePolicy()} disabled={saving || policyLoadFailed} className="rounded-lg bg-black px-4 py-2 text-sm text-white disabled:opacity-50">
                  {saving ? 'Saving…' : 'Save policy'}
                </button>
                {!loading && !policy && !policyLoadError && (
                  <p className="text-xs text-gray-500">No policy exists yet — saving creates the first active policy.</p>
                )}
                {policyLoadFailed && (
                  <p className="text-xs text-amber-700">
                    The live policy failed to load, so saving stays disabled.{' '}
                    <button type="button" onClick={() => void load()} className="font-semibold underline">Reload</button>
                  </p>
                )}
                {msg && <p role={msgIsError ? 'alert' : 'status'} className={`text-sm ${msgIsError ? 'text-red-700' : 'text-emerald-700'}`}>{msg}</p>}
                {policy && <details><summary className="cursor-pointer text-xs font-medium text-gray-600">Live policy (server record)</summary><pre className="mt-2 text-xs bg-gray-50 p-3 rounded overflow-auto">{JSON.stringify(policy, null, 2)}</pre></details>}
              </>
            )}
          </div>

          <div className="rounded-xl border bg-white p-5 space-y-3">
            <h2 className="font-semibold">Animal seller eligibility</h2>
            <div className="flex flex-wrap gap-2">
              <input className="border rounded p-2" placeholder="Vendor ID" inputMode="numeric" value={vendorId} onChange={(e) => setVendorId(e.target.value)} aria-label="Vendor ID" />
              {['APPROVED', 'REJECTED', 'SUSPENDED', 'RESTRICTED'].map((s) => (
                <button key={s} onClick={() => void review(s)} disabled={reviewing} className="rounded border px-3 py-2 text-sm disabled:opacity-50">{s}</button>
              ))}
            </div>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
