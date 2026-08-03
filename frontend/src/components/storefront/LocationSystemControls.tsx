'use client';

import Card from '@/components/ui/Card';

/**
 * Session 4 — Location System Controls widget (Steps 34–35).
 *
 * Placeholder control surface on the admin dashboards for the Location Control
 * Module. In Session 4 it surfaces the integration points the admin will own
 * once the module ships (Session 10): country enable/disable, shipping-zone
 * governance, region pricing, and location analytics. No geography tables or
 * Geo-IP exist yet — this is the documented seam, not a partial implementation.
 */
export default function LocationSystemControls() {
  const controls = [
    { label: 'Country enable/disable', status: 'Plugged in by Location Control Module', icon: '🌍' },
    { label: 'Shipping-zone governance', status: 'Reuses validateShippingZone seam', icon: '🚚' },
    { label: 'Region-based pricing', status: 'Reserved for Session 10', icon: '💲' },
    { label: 'Location analytics', status: 'Reserved for Session 10', icon: '📊' },
  ];
  return (
    <Card title="Location system controls" subtitle="Vendor Location Control Module — Session 10 integration">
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
            <span className="text-xs px-2 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              Upcoming
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
