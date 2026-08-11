'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';

const CATEGORIES = ['LIVESTOCK', 'POULTRY', 'BIRDS', 'FISH_AQUACULTURE', 'RABBITS', 'GOATS', 'SHEEP', 'CATTLE', 'OTHER'];
const toList = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

export default function AdminAnimalLivestockPage() {
  const [policy, setPolicy] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [form, setForm] = useState<any>({ allowedCategories: ['GOATS', 'SHEEP', 'CATTLE'], restrictedCategories: [], prohibitedCategories: [], requireApproval: true, requireDocumentation: true, requireSellerVerification: true, pickupOnlyRegions: [], deliveryEnabledRegions: [], fulfillmentMethods: ['VENDOR_PICKUP', 'CUSTOMER_PICKUP', 'FARM_COLLECTION', 'APPROVED_ANIMAL_TRANSPORT'] });
  const [vendorId, setVendorId] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.get('/animal-marketplace/policy').then((r) => setPolicy(r.data?.data)).catch(() => undefined);
    api.get('/animal-marketplace/analytics').then((r) => setAnalytics(r.data?.data)).catch(() => undefined);
  }, []);

  async function savePolicy() {
    setMsg('Saving...');
    const payload = {
      ...form,
      allowedCategories: Array.isArray(form.allowedCategories) ? form.allowedCategories : toList(form.allowedCategories),
      restrictedCategories: Array.isArray(form.restrictedCategories) ? form.restrictedCategories : toList(form.restrictedCategories),
      prohibitedCategories: Array.isArray(form.prohibitedCategories) ? form.prohibitedCategories : toList(form.prohibitedCategories),
      fulfillmentMethods: Array.isArray(form.fulfillmentMethods) ? form.fulfillmentMethods : toList(form.fulfillmentMethods),
    };
    await api.put('/animal-marketplace/policy', payload);
    setMsg('Policy saved and audited.');
  }

  async function review(status: string) {
    if (!vendorId) return setMsg('Enter vendor ID');
    await api.post(`/animal-marketplace/sellers/${vendorId}/review`, { status, note: `Admin action: ${status}` });
    setMsg(`Seller ${status}`);
  }

  const toggle = (key: string, value: string) => setForm((f: any) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((x: string) => x !== value) : [...f[key], value] }));

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-bold">Animal &amp; Livestock Controls</h1>
            <p className="text-sm text-gray-500">Reuses WMPC Super Admin, KYC/KYB, feature flags, audit log, product, cart, checkout and payment systems.</p>
          </div>

          {analytics && <div className="grid gap-4 md:grid-cols-4">
            {[['Active listings', analytics.activeListings], ['Approved sellers', analytics.approvedSellers], ['Orders', analytics.orders], ['GMV', analytics.gmv]].map(([label, value]) => (
              <div key={label as string} className="rounded-xl border bg-white p-4"><div className="text-xs text-gray-500">{label}</div><div className="text-xl font-bold">{String(value)}</div></div>
            ))}
          </div>}

          <div className="rounded-xl border bg-white p-5 space-y-4">
            <h2 className="font-semibold">Category policy</h2>
            <div className="grid gap-3 md:grid-cols-3">
              {(['allowedCategories', 'restrictedCategories', 'prohibitedCategories'] as const).map((key) => (
                <div key={key}>
                  <div className="text-sm font-medium capitalize mb-2">{key.replace(/([A-Z])/g, ' $1')}</div>
                  <div className="space-y-1">
                    {CATEGORIES.map((c) => (
                      <label key={c} className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={form[key]?.includes(c)} onChange={() => toggle(key, c)} />{c.replace(/_/g, ' ')}
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.requireApproval} onChange={(e) => setForm({ ...form, requireApproval: e.target.checked })} />Require listing approval</label>
              <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.requireDocumentation} onChange={(e) => setForm({ ...form, requireDocumentation: e.target.checked })} />Require documentation</label>
              <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={form.requireSellerVerification} onChange={(e) => setForm({ ...form, requireSellerVerification: e.target.checked })} />Require seller verification</label>
            </div>
            <button onClick={savePolicy} className="rounded-lg bg-black px-4 py-2 text-sm text-white">Save policy</button>
            {msg && <p className="text-sm text-emerald-700">{msg}</p>}
            {policy && <pre className="text-xs bg-gray-50 p-3 rounded overflow-auto">{JSON.stringify(policy, null, 2)}</pre>}
          </div>

          <div className="rounded-xl border bg-white p-5 space-y-3">
            <h2 className="font-semibold">Animal seller eligibility</h2>
            <div className="flex gap-2">
              <input className="border rounded p-2" placeholder="Vendor ID" value={vendorId} onChange={(e) => setVendorId(e.target.value)} />
              {['APPROVED', 'REJECTED', 'SUSPENDED', 'RESTRICTED'].map((s) => <button key={s} onClick={() => review(s)} className="rounded border px-3 py-2 text-sm">{s}</button>)}
            </div>
          </div>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
