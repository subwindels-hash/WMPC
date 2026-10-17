'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AdvancedLocationSelector from '@/components/location/AdvancedLocationSelector';

interface CountryRecord {
  id: number;
  iso2: string;
  name: string;
  is_enabled: boolean;
  shipping_enabled?: boolean;
  display_enabled?: boolean;
}

const FALLBACK_COUNTRIES: CountryRecord[] = [
  { id: 156, iso2: 'NG', name: 'Nigeria', is_enabled: true, shipping_enabled: true, display_enabled: true },
  { id: 81, iso2: 'GH', name: 'Ghana', is_enabled: true, shipping_enabled: true, display_enabled: true },
  { id: 231, iso2: 'US', name: 'United States', is_enabled: true, shipping_enabled: true, display_enabled: true },
];

export default function AdminLocationManagement() {
  const [countries, setCountries] = useState<CountryRecord[]>(FALLBACK_COUNTRIES);
  const [search, setSearch] = useState('');
  const [newIso2, setNewIso2] = useState('');
  const [newName, setNewName] = useState('');

  const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');

  const loadCountries = useCallback(() => {
    fetch(`${apiUrl}/api/v1/locations/countries`)
      .then((r) => r.json())
      .then((d) => {
        const list = d.data ?? [];
        if (Array.isArray(list) && list.length > 0) {
          setCountries(
            list.map((c: any) => ({
              id: c.id,
              iso2: c.iso2 || c.code || 'NG',
              name: c.name,
              is_enabled: c.is_enabled ?? c.active ?? true,
              shipping_enabled: c.shipping_enabled ?? true,
              display_enabled: c.display_enabled ?? true,
            })),
          );
        }
      })
      .catch(() => {});
  }, [apiUrl]);

  useEffect(() => {
    loadCountries();
  }, [loadCountries]);

  const toggleCountry = async (country: CountryRecord, field: 'is_enabled' | 'shipping_enabled' | 'display_enabled' = 'is_enabled') => {
    const nextValue = !country[field];
    setCountries((prev) =>
      prev.map((c) => (c.id === country.id ? { ...c, [field]: nextValue } : c)),
    );
    const token = localStorage.getItem('wmpc_access_token');
    try {
      await fetch(`${apiUrl}/api/v1/locations/admin/countries/${encodeURIComponent(country.iso2)}/${field}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ enabled: nextValue }),
      });
    } catch {
      // optimistic state preserved
    }
  };

  const bulkSetStatus = async (enabled: boolean) => {
    setCountries((prev) => prev.map((c) => ({ ...c, is_enabled: enabled })));
    const token = localStorage.getItem('wmpc_access_token');
    for (const c of countries) {
      fetch(`${apiUrl}/api/v1/locations/admin/countries/${encodeURIComponent(c.iso2)}/is_enabled`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ enabled }),
      }).catch(() => {});
    }
  };

  const upsertCountry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newIso2.trim() || !newName.trim()) return;
    const token = localStorage.getItem('wmpc_access_token');
    try {
      await fetch(`${apiUrl}/api/v1/locations/admin/countries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ iso2: newIso2.trim().toUpperCase(), name: newName.trim(), is_enabled: true }),
      });
      setNewIso2('');
      setNewName('');
      loadCountries();
    } catch {
      // ignore error
    }
  };

  const filtered = countries.filter(
    (c) =>
      !search.trim() ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.iso2.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Location Management</h1>
          <p className="text-sm text-gray-500">Manage country availability, shipping zones, and hierarchical cascading regions.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void bulkSetStatus(true)}
            className="rounded border px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
          >
            Enable All
          </button>
          <button
            type="button"
            onClick={() => void bulkSetStatus(false)}
            className="rounded border px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Disable All
          </button>
          <Link
            href="/dashboard/admin/location/analytics"
            className="rounded bg-primary-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-primary-700"
          >
            Location Analytics →
          </Link>
        </div>
      </div>

      <div className="bg-white rounded-lg border p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-medium">Country Management ({filtered.length})</h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by country or ISO2..."
            className="rounded border px-3 py-1.5 text-sm"
          />
        </div>

        <form onSubmit={upsertCountry} className="grid sm:grid-cols-3 gap-2 pt-1">
          <input
            value={newIso2}
            onChange={(e) => setNewIso2(e.target.value)}
            placeholder="ISO2 code (e.g. KE)"
            maxLength={2}
            className="rounded border px-2.5 py-1.5 text-xs"
          />
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Country name (e.g. Kenya)"
            className="rounded border px-2.5 py-1.5 text-xs"
          />
          <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
            Upsert Country
          </button>
        </form>

        <table className="w-full text-sm">
          <thead>
            <tr className="border-b">
              <th className="text-left py-2">Country</th>
              <th className="text-left py-2">Status</th>
              <th className="text-left py-2">Shipping</th>
              <th className="text-right py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((country) => (
              <tr key={country.id} className="border-b">
                <td className="py-3 font-medium">
                  {country.name} <span className="text-xs text-gray-400">({country.iso2})</span>
                </td>
                <td>
                  <span
                    className={`px-2 py-0.5 text-xs rounded ${
                      country.is_enabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {country.is_enabled ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => void toggleCountry(country, 'shipping_enabled')}
                    className="text-xs text-gray-600 hover:underline"
                  >
                    {country.shipping_enabled !== false ? 'Shipping Enabled' : 'Shipping Blocked'}
                  </button>
                </td>
                <td className="text-right">
                  <button
                    type="button"
                    onClick={() => void toggleCountry(country, 'is_enabled')}
                    className="text-sm text-blue-600 hover:underline"
                  >
                    {country.is_enabled ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="bg-white rounded-lg border p-6 space-y-3">
        <h2 className="font-medium">Hierarchical Cascading Inspector (Country → State → City)</h2>
        <AdvancedLocationSelector mode="shipping" onSave={() => {}} />
      </div>
    </div>
  );
}

