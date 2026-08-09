'use client';

import { useEffect, useState } from 'react';

export default function LocationAnalytics() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/v1/locations/admin/analytics', {
          headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        });
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return <div className="p-8">Loading analytics...</div>;

  return (
    <div className="max-w-6xl mx-auto p-6">
      <h1 className="text-2xl font-semibold mb-8">Location Analytics</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white border rounded-xl p-6">
          <div className="text-sm text-gray-500">Vendors by Country</div>
          <div className="mt-4 space-y-2 text-sm">
            {stats?.byCountry?.slice(0, 5).map((item: any, i: number) => (
              <div key={i} className="flex justify-between">
                <span>{item.country}</span>
                <span className="font-medium">{item.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border rounded-xl p-6">
          <div className="text-sm text-gray-500">Active Locations</div>
          <div className="mt-2 text-4xl font-semibold">{stats?.activeLocations ?? 0}</div>
          <div className="text-xs text-gray-500 mt-1">Across all vendors</div>
        </div>

        <div className="bg-white border rounded-xl p-6">
          <div className="text-sm text-gray-500">Disabled Locations</div>
          <div className="mt-2 text-4xl font-semibold text-red-600">{stats?.disabledLocations ?? 0}</div>
        </div>
      </div>
    </div>
  );
}
```