'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';

interface LocationAnalyticsData {
  totalCountries: number;
  enabledForDisplay: number;
  enabledForShipping: number;
  productsWithDisplayRules: number;
  productsWithShippingRules: number;
  regionPricingCount: number;
  vendorDefaultsCount: number;
}

/**
 * Location analytics, rendered from the real GET /locations/admin/analytics
 * payload. (The previous version read `byCountry` / `activeLocations` fields
 * the API has never returned, so it always showed zeroes, and it bypassed the
 * shared api client with a hand-rolled fetch.)
 */
function LocationAnalytics() {
  const [stats, setStats] = useState<LocationAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/locations/admin/analytics');
      setStats((res.data?.data as LocationAnalyticsData) ?? null);
    } catch (err: any) {
      setStats(null);
      setError(err?.response?.data?.error?.message || 'Location analytics could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const cards: Array<{ label: string; value: number | null; hint: string; danger?: boolean }> = stats
    ? [
        { label: 'Countries', value: stats.totalCountries, hint: 'Total countries in the location catalog' },
        { label: 'Display Enabled', value: stats.enabledForDisplay, hint: `${stats.totalCountries - stats.enabledForDisplay} hidden from storefronts` },
        { label: 'Shipping Enabled', value: stats.enabledForShipping, hint: `${stats.totalCountries - stats.enabledForShipping} blocked for shipping`, danger: stats.enabledForShipping === 0 },
        { label: 'Products with Display Rules', value: stats.productsWithDisplayRules, hint: 'Products restricted to specific locations' },
        { label: 'Products with Shipping Rules', value: stats.productsWithShippingRules, hint: 'Products with shipping restrictions' },
        { label: 'Region Pricing Entries', value: stats.regionPricingCount, hint: 'Location-specific price overrides' },
        { label: 'Vendor Location Defaults', value: stats.vendorDefaultsCount, hint: 'Vendors with saved default locations' },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Location Analytics</h1>
          <p className="text-sm text-gray-500">Country coverage, display/shipping enablement and location-rule usage.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded border px-3 py-1.5 text-xs font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            {loading ? 'Refreshing…' : 'Refresh'}
          </button>
          <Link href="/dashboard/admin/location" className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white">
            ← Country Controls
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      {loading ? (
        <div className="h-40 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
      ) : stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {cards.map((card) => (
            <div key={card.label} className="bg-white border rounded-xl p-5">
              <div className="text-sm text-gray-500">{card.label}</div>
              <div className={`mt-2 text-3xl font-semibold ${card.danger ? 'text-red-600' : 'text-gray-900'}`}>
                {card.value ?? '—'}
              </div>
              <div className="text-xs text-gray-400 mt-1">{card.hint}</div>
            </div>
          ))}
        </div>
      ) : (
        !error && <p className="text-sm text-gray-500">No analytics returned by the server.</p>
      )}
    </div>
  );
}

export default function LocationAnalyticsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <LocationAnalytics />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
