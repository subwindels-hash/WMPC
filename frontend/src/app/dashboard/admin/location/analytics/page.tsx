'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';

export default function LocationAnalytics() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('wmpc_access_token') || localStorage.getItem('token') || '';
      const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
      const res = await fetch(`${apiUrl}/api/v1/locations/admin/analytics`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setStats(data.data ?? data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <div className="p-8">Loading analytics...</div>;

  return (
    <div className="max-w-6xl mx-auto p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-8">
        <div>
          <h1 className="text-2xl font-semibold">Location Analytics</h1>
          <p className="text-sm text-gray-500">Geographic vendor distribution, active shipping zones, and country coverage.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50"
          >
            Refresh
          </button>
          <Link
            href="/dashboard/admin/location"
            className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
          >
            ← Country Controls
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border rounded-xl p-6">
          <div className="text-sm text-gray-500">Vendors by Country</div>
          <div className="mt-4 space-y-2 text-sm">
            {(stats?.byCountry ?? []).slice(0, 5).map((item: any, i: number) => (
              <div key={i} className="flex justify-between">
                <span>{item.country}</span>
                <span className="font-medium">{item.count}</span>
              </div>
            ))}
            {(!stats?.byCountry || stats.byCountry.length === 0) && (
              <div className="text-xs text-gray-400">No country breakdown recorded yet.</div>
            )}
          </div>
        </div>

        <div className="bg-white border rounded-xl p-6">
          <div className="text-sm text-gray-500">Active Locations</div>
          <div className="mt-2 text-4xl font-semibold">{stats?.activeLocations ?? stats?.enabledCountries ?? 0}</div>
          <div className="text-xs text-gray-500 mt-1">Across all vendors</div>
        </div>

        <div className="bg-white border rounded-xl p-6">
          <div className="text-sm text-gray-500">Disabled Locations</div>
          <div className="mt-2 text-4xl font-semibold text-red-600">{stats?.disabledLocations ?? stats?.disabledCountries ?? 0}</div>
        </div>
      </div>
    </div>
  );
}

