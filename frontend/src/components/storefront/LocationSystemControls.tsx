'use client';

import { useCallback, useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import api from '@/lib/api';

/**
 * Location Control Module status surface.
 * Shows live integration state for country controls, shipping-zone governance,
 * region pricing, location analytics and Geo-IP detection.
 */
export default function LocationSystemControls() {
  const [geo, setGeo] = useState<Record<string, unknown> | null>(null);
  const [detected, setDetected] = useState<Record<string, unknown> | null>(null);

  const loadGeo = useCallback(() => {
    api.get('/locations/geo/status').then((r) => setGeo(r.data?.data ?? null)).catch(() => undefined);
    api.get('/locations/detect').then((r) => setDetected(r.data?.data ?? null)).catch(() => undefined);
  }, []);

  useEffect(() => {
    loadGeo();
  }, [loadGeo]);

  const controls = [
    { label: 'Country enable/disable', status: 'Live via /locations/admin/countries', icon: '🌍', href: '/dashboard/admin/location' },
    { label: 'Shipping-zone governance', status: 'Live via product/vendor shipping rules', icon: '🚚', href: '/delivery' },
    { label: 'Region-based pricing', status: 'Live via /locations/region-pricing', icon: '💲', href: '/global-readiness' },
    { label: 'Location analytics', status: 'Live via /locations/admin/analytics', icon: '📊', href: '/dashboard/admin/location/analytics' },
    { label: 'Geo-IP detection', status: geo ? `Header/default detector — ${geo.defaultCountry}` : 'Loading…', icon: '📡', href: '/iam' },
  ];

  return (
    <Card title="Location system controls" subtitle="Location Control Module — active integrations">
      <div className="space-y-3">
        {controls.map((c) => (
          <div key={c.label} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
            <div className="flex items-center gap-3">
              <span className="text-xl">{c.icon}</span>
              <div>
                <p className="text-sm font-medium text-gray-900">{c.label}</p>
                <p className="text-xs text-gray-500">{c.status}</p>
              </div>
            </div>
            <a href={c.href} className="text-xs rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-1 hover:bg-emerald-100">
              Live
            </a>
          </div>
        ))}
        <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
          <span>
            Detected session country: <strong>{String(detected?.countryIso2 ?? 'NG')}</strong> via <strong>{String(detected?.source ?? 'default')}</strong>
          </span>
          <button
            type="button"
            onClick={loadGeo}
            className="rounded border bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100"
          >
            Re-detect IP
          </button>
        </div>
      </div>
    </Card>
  );
}

