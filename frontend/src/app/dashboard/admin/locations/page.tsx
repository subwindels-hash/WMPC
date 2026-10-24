'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface Country { id: number; iso2: string; iso3: string; name: string; enabled_for_display: boolean; enabled_for_shipping: boolean; region?: string | null }
interface Analytics { totalCountries: number; enabledForDisplay: number; enabledForShipping: number; productsWithDisplayRules: number; productsWithShippingRules: number; regionPricingCount: number; vendorDefaultsCount: number }

function Locations() {
  const [countries, setCountries] = useState<Country[]>([]);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState({ iso2: '', iso3: '', name: '', region: '' });

  async function load() {
    const [c, a] = await Promise.all([
      api.get('/locations/countries?all=true').catch(() => null),
      api.get('/locations/admin/analytics').catch(() => null),
    ]);
    // Distinguish "failed feeds" from an honestly empty location list.
    const failed: string[] = [];
    if (c && Array.isArray(c.data?.data)) setCountries(c.data.data); else failed.push('countries');
    if (a && a.data?.data && typeof a.data.data === 'object' && !Array.isArray(a.data.data)) setAnalytics(a.data.data); else failed.push('analytics');
    setLoadError(failed.length ? `Location data could not be loaded (${failed.join(', ')}).` : '');
  }
  useEffect(() => { load(); }, []);

  async function toggle(iso2: string, field: 'display' | 'shipping', enabled: boolean) {
    try {
      await api.put(`/locations/admin/countries/${iso2}/${field}`, { enabled: !enabled });
      toast.success(`${iso2} ${field} ${enabled ? 'disabled' : 'enabled'}`);
      load();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  async function addCountry(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.iso2 || !draft.iso3 || !draft.name) { toast.error('All fields required'); return; }
    try {
      await api.post('/locations/admin/countries', { ...draft });
      toast.success(`${draft.name} added`);
      setDraft({ iso2: '', iso3: '', name: '', region: '' });
      load();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Location management</h1>
        <p className="text-sm text-gray-500">Control where your catalogue is displayed and shipped, and review location analytics.</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      {analytics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card title="Countries"><p className="text-2xl font-bold text-gray-900">{analytics.totalCountries}</p></Card>
          <Card title="Display enabled"><p className="text-2xl font-bold text-emerald-600">{analytics.enabledForDisplay}</p></Card>
          <Card title="Shipping enabled"><p className="text-2xl font-bold text-emerald-600">{analytics.enabledForShipping}</p></Card>
          <Card title="Vendor defaults"><p className="text-2xl font-bold text-gray-900">{analytics.vendorDefaultsCount}</p></Card>
          <Card title="Products w/ display rules"><p className="text-lg font-bold text-gray-900">{analytics.productsWithDisplayRules}</p></Card>
          <Card title="Products w/ shipping rules"><p className="text-lg font-bold text-gray-900">{analytics.productsWithShippingRules}</p></Card>
          <Card title="Region pricing entries"><p className="text-lg font-bold text-gray-900">{analytics.regionPricingCount}</p></Card>
        </div>
      )}

      <Card title="Add country">
        <form onSubmit={addCountry} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input label="ISO2 (e.g. NG)" maxLength={2} value={draft.iso2} onChange={(e: any) => setDraft({ ...draft, iso2: e.target.value.toUpperCase() })} />
          <Input label="ISO3 (e.g. NGA)" maxLength={3} value={draft.iso3} onChange={(e: any) => setDraft({ ...draft, iso3: e.target.value.toUpperCase() })} />
          <Input label="Name" value={draft.name} onChange={(e: any) => setDraft({ ...draft, name: e.target.value })} />
          <Input label="Region" value={draft.region} onChange={(e: any) => setDraft({ ...draft, region: e.target.value })} />
          <div className="sm:col-span-4"><Button type="submit">Add country</Button></div>
        </form>
      </Card>

      <Card title="Countries">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="border-b border-gray-200 text-left text-gray-500">
            <th className="py-2 pr-3">Country</th><th className="py-2 pr-3">ISO</th><th className="py-2 pr-3">Region</th>
            <th className="py-2 pr-3">Display</th><th className="py-2">Shipping</th>
          </tr></thead>
          <tbody>
            {countries.map((c) => (
              <tr key={c.id} className="border-b border-gray-100">
                <td className="py-2 pr-3 font-medium">{c.name}</td>
                <td className="py-2 pr-3 font-mono text-xs">{c.iso2} / {c.iso3}</td>
                <td className="py-2 pr-3">{c.region || '—'}</td>
                <td className="py-2 pr-3">
                  <button onClick={() => toggle(c.iso2, 'display', c.enabled_for_display)} className={`text-xs px-2 py-0.5 rounded-full ${c.enabled_for_display ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'}`}>
                    {c.enabled_for_display ? '✓ On' : 'Off'}
                  </button>
                </td>
                <td className="py-2">
                  <button onClick={() => toggle(c.iso2, 'shipping', c.enabled_for_shipping)} className={`text-xs px-2 py-0.5 rounded-full ${c.enabled_for_shipping ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-400'}`}>
                    {c.enabled_for_shipping ? '✓ On' : 'Off'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
    </div>
  );
}

export default function LocationsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout><Locations /></DashboardLayout>
    </ProtectedRoute>
  );
}
