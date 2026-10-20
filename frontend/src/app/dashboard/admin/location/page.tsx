'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import AdvancedLocationSelector, { type LocationRuleEntry } from '@/components/location/AdvancedLocationSelector';
import api from '@/lib/api';
import toast from 'react-hot-toast';

interface CountryRecord {
  id: number;
  iso2: string;
  iso3: string;
  name: string;
  enabled_for_display: boolean;
  enabled_for_shipping: boolean;
}

/**
 * Country controls for the location system.
 *
 * This page previously called the API with field names the backend rejects
 * (`is_enabled` / `shipping_enabled` / `display_enabled` instead of
 * `display` / `shipping`), swallowed every HTTP error (fetch does not throw
 * on 4xx), never reverted its optimistic toggles, and rendered three
 * hard-coded "fallback" countries as if they were live data. It now uses the
 * shared api client (auth refresh + tenant header), the real field contract,
 * and only ever shows server-returned countries.
 */
function AdminLocationManagement() {
  const [countries, setCountries] = useState<CountryRecord[]>([]);
  const [search, setSearch] = useState('');
  const [newIso2, setNewIso2] = useState('');
  const [newIso3, setNewIso3] = useState('');
  const [newName, setNewName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [savingCountry, setSavingCountry] = useState(false);
  const [inspectorSelection, setInspectorSelection] = useState<{
    locations: LocationRuleEntry[];
    worldwide: boolean;
    ruleType: 'INCLUDE' | 'EXCLUDE';
  } | null>(null);

  const loadCountries = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get('/locations/countries', { params: { all: true } });
      setCountries(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (err: any) {
      setLoadError(err?.response?.data?.error?.message || 'Countries could not be loaded.');
      setCountries([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCountries();
  }, [loadCountries]);

  const toggleCountry = async (country: CountryRecord, field: 'display' | 'shipping') => {
    const key = field === 'display' ? 'enabled_for_display' : 'enabled_for_shipping';
    const nextValue = !country[key];
    // Optimistic flip, reverted if the server does not confirm it.
    setCountries((prev) => prev.map((c) => (c.id === country.id ? { ...c, [key]: nextValue } : c)));
    try {
      await api.put(`/locations/admin/countries/${encodeURIComponent(country.iso2)}/${field}`, { enabled: nextValue });
      toast.success(`${country.name} ${field} ${nextValue ? 'enabled' : 'disabled'}`);
    } catch (err: any) {
      setCountries((prev) => prev.map((c) => (c.id === country.id ? { ...c, [key]: !nextValue } : c)));
      toast.error(err?.response?.data?.error?.message || `Could not update ${country.name}`);
    }
  };

  const upsertCountry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIso2.trim() || !newIso3.trim() || !newName.trim()) {
      toast.error('ISO2, ISO3 and country name are required');
      return;
    }
    setSavingCountry(true);
    try {
      await api.post('/locations/admin/countries', {
        iso2: newIso2.trim().toUpperCase(),
        iso3: newIso3.trim().toUpperCase(),
        name: newName.trim(),
      });
      toast.success(`${newName.trim()} saved`);
      setNewIso2('');
      setNewIso3('');
      setNewName('');
      void loadCountries();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Country could not be saved');
    } finally {
      setSavingCountry(false);
    }
  };

  const filtered = countries.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.iso2.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Location Management</h1>
          <p className="text-sm text-gray-500">Manage country availability, shipping zones, and hierarchical cascading regions.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCountries()}
            disabled={loading}
            className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            Refresh
          </button>
          <Link
            href="/dashboard/admin/location/analytics"
            className="rounded bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700"
          >
            Location Analytics →
          </Link>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void loadCountries()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <div className="bg-white rounded-lg border p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">Country Management ({filtered.length})</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by country or ISO2..."
            className="rounded border px-3 py-1.5 text-sm"
            aria-label="Filter countries"
          />
        </div>

        <form onSubmit={upsertCountry} className="grid sm:grid-cols-4 gap-2 pt-1">
          <input
            value={newIso2}
            onChange={(e) => setNewIso2(e.target.value.toUpperCase())}
            placeholder="ISO2 code (e.g. KE)"
            maxLength={2}
            className="rounded border px-2.5 py-1.5 text-xs"
            aria-label="ISO2 code"
          />
          <input
            value={newIso3}
            onChange={(e) => setNewIso3(e.target.value.toUpperCase())}
            placeholder="ISO3 code (e.g. KEN)"
            maxLength={3}
            className="rounded border px-2.5 py-1.5 text-xs"
            aria-label="ISO3 code"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Country name (e.g. Kenya)"
            className="rounded border px-2.5 py-1.5 text-xs"
            aria-label="Country name"
          />
          <button type="submit" disabled={savingCountry} className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
            {savingCountry ? 'Saving…' : 'Upsert Country'}
          </button>
        </form>

        {loading ? (
          <div className="h-24 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
        ) : filtered.length === 0 ? (
          <p className="text-sm text-gray-500">{countries.length === 0 ? 'No countries returned by the server.' : 'No countries match this filter.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left py-2">Country</th>
                  <th className="text-left py-2">Display</th>
                  <th className="text-left py-2">Shipping</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((country) => (
                  <tr key={country.id} className="border-b">
                    <td className="py-3 font-medium">
                      {country.name} <span className="text-xs text-gray-400">({country.iso2})</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => void toggleCountry(country, 'display')}
                        className={`px-2 py-0.5 text-xs rounded ${country.enabled_for_display ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}
                        aria-label={`Toggle display for ${country.name}`}
                      >
                        {country.enabled_for_display ? 'Display On' : 'Display Off'}
                      </button>
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => void toggleCountry(country, 'shipping')}
                        className={`px-2 py-0.5 text-xs rounded ${country.enabled_for_shipping ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}
                        aria-label={`Toggle shipping for ${country.name}`}
                      >
                        {country.enabled_for_shipping ? 'Shipping On' : 'Shipping Off'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="bg-white rounded-lg border p-6 space-y-3">
        <h2 className="font-medium">Hierarchical Cascading Inspector (Country → State → City)</h2>
        <p className="text-xs text-gray-500">
          Preview-only: explore the location hierarchy and rule shapes here. Applying a selection in the inspector
          does not change any store or product settings.
        </p>
        <AdvancedLocationSelector
          mode="display"
          onSave={(selection) => setInspectorSelection(selection)}
        />
        {inspectorSelection && (
          <div className="rounded-lg bg-gray-50 p-3 text-xs text-gray-700" role="status">
            <p className="font-semibold">Inspector selection</p>
            <p className="mt-1">
              {inspectorSelection.worldwide
                ? 'Worldwide (no location restriction)'
                : inspectorSelection.locations.length === 0
                  ? 'No locations selected'
                  : inspectorSelection.locations
                      .map(
                        (l) =>
                          `${l.ruleType ?? inspectorSelection.ruleType}: ${l.country_name}${l.state_name ? ` → ${l.state_name}` : ''}${l.city_name ? ` → ${l.city_name}` : ''}`,
                      )
                      .join('; ')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AdminLocationPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <AdminLocationManagement />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
