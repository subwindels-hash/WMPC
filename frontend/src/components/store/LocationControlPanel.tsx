'use client';

import { useState } from 'react';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';

interface DeliverySettings {
  shipping_mode?: string;
  local_radius_km?: number | null;
  shipping_zones?: Array<{ country?: string; rate?: number; days_min?: number; days_max?: number }>;
  display_locations?: { worldwide?: boolean; includes?: string[]; excludes?: string[] };
  free_shipping_threshold?: number | null;
  [key: string]: unknown;
}

interface LocationControlPanelProps {
  value: Record<string, unknown>;
  onSave: (next: DeliverySettings) => Promise<void> | void;
}

/**
 * Session 4 — Vendor Location Control Panel (Step 31).
 *
 * This is the UI seam documented in the Session 4 scope. It captures the
 * vendor's display/shipping location intent (shipping mode, local radius,
 * shipping zones, display worldwide/include/exclude) and persists it inside
 * the DELIVERY store-setting category. The full hierarchical
 * country/state/city database, Geo-IP detection, and DB-level filtering engine
 * land with the Location Control Module (Session 10, Steps 113–120) and will
 * consume these stored values — no parallel geography system is built here.
 */
export default function LocationControlPanel({ value, onSave }: LocationControlPanelProps) {
  const [draft, setDraft] = useState<DeliverySettings>({
    shipping_mode: (value.shipping_mode as string) ?? 'STANDARD',
    local_radius_km: (value.local_radius_km as number | null) ?? null,
    shipping_zones: (value.shipping_zones as DeliverySettings['shipping_zones']) ?? [],
    display_locations: {
      worldwide: (value.display_locations as { worldwide?: boolean })?.worldwide ?? true,
      includes: (value.display_locations as { includes?: string[] })?.includes ?? [],
      excludes: (value.display_locations as { excludes?: string[] })?.excludes ?? [],
    },
    free_shipping_threshold: (value.free_shipping_threshold as number | null) ?? null,
  });
  const [zoneDraft, setZoneDraft] = useState({ country: '', rate: '', days_min: '', days_max: '' });
  const [saving, setSaving] = useState(false);

  function addZone() {
    if (!zoneDraft.country.trim()) return;
    setDraft({
      ...draft,
      shipping_zones: [
        ...(draft.shipping_zones ?? []),
        {
          country: zoneDraft.country.trim().toUpperCase(),
          rate: Number(zoneDraft.rate) || 0,
          days_min: Number(zoneDraft.days_min) || undefined,
          days_max: Number(zoneDraft.days_max) || undefined,
        },
      ],
    });
    setZoneDraft({ country: '', rate: '', days_min: '', days_max: '' });
  }

  function removeZone(idx: number) {
    setDraft({ ...draft, shipping_zones: draft.shipping_zones?.filter((_, i) => i !== idx) });
  }

  async function handleSave() {
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
        📍 Location Control is a preview. Full hierarchical country/state/city selection and
        Geo-IP filtering arrive with the Location Control Module (Session 10).
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="shipping-mode" className="block text-sm font-medium text-gray-700 mb-1">Shipping mode</label>
          <select id="shipping-mode"
            value={draft.shipping_mode}
            onChange={(e) => setDraft({ ...draft, shipping_mode: e.target.value })}
            className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          >
            <option value="STANDARD">Standard</option>
            <option value="LOCAL_ONLY">Local delivery only</option>
            <option value="INTERNATIONAL">International</option>
          </select>
        </div>
        <Input
          label="Local delivery radius (km)"
          type="number"
          value={draft.local_radius_km ?? ''}
          onChange={(e) => setDraft({ ...draft, local_radius_km: e.target.value ? Number(e.target.value) : null })}
        />
        <Input
          label="Free shipping threshold (amount)"
          type="number"
          value={draft.free_shipping_threshold ?? ''}
          onChange={(e) =>
            setDraft({ ...draft, free_shipping_threshold: e.target.value ? Number(e.target.value) : null })
          }
        />
      </div>

      {/* Display locations (worldwide toggle + include/exclude country codes) */}
      <div className="rounded-lg border border-gray-200 p-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-gray-700">Where products are displayed</p>
          <label htmlFor="setdraft-draft-display-locations-draft-d" className="inline-flex items-center gap-2 text-sm">
            <input id="setdraft-draft-display-locations-draft-d"
              type="checkbox"
              checked={draft.display_locations?.worldwide ?? true}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  display_locations: { ...draft.display_locations, worldwide: e.target.checked },
                })
              }
            />
            Worldwide
          </label>
        </div>
        {!(draft.display_locations?.worldwide) && (
          <p className="mt-2 text-xs text-gray-500">
            Granular country/state/city include-exclude selection is enabled by the Location Control Module
            (Session 10). Until then, store a worldwide default or per-zone rules below.
          </p>
        )}
      </div>

      {/* Shipping zones (free-form country codes for now) */}
      <div className="rounded-lg border border-gray-200 p-4">
        <p className="text-sm font-medium text-gray-700 mb-2">Shipping zones</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {(draft.shipping_zones ?? []).map((z, i) => (
            <span
              key={`${z.country}-${i}`}
              className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs"
            >
              {z.country} · {z.rate} · {z.days_min ?? '?'}-{z.days_max ?? '?'}d
              <button onClick={() => removeZone(i)} className="text-gray-400 hover:text-rose-500">
                ✕
              </button>
            </span>
          ))}
          {(draft.shipping_zones?.length ?? 0) === 0 && (
            <span className="text-xs text-gray-400">No zones added.</span>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <input
            placeholder="Country (NG)"
            value={zoneDraft.country}
            onChange={(e) => setZoneDraft({ ...zoneDraft, country: e.target.value })}
            className="rounded-md border border-gray-300 px-2 py-1 text-sm"
          />
          <input
            placeholder="Rate"
            type="number"
            value={zoneDraft.rate}
            onChange={(e) => setZoneDraft({ ...zoneDraft, rate: e.target.value })}
            className="rounded-md border border-gray-300 px-2 py-1 text-sm"
          />
          <input
            placeholder="Days min"
            type="number"
            value={zoneDraft.days_min}
            onChange={(e) => setZoneDraft({ ...zoneDraft, days_min: e.target.value })}
            className="rounded-md border border-gray-300 px-2 py-1 text-sm"
          />
          <input
            placeholder="Days max"
            type="number"
            value={zoneDraft.days_max}
            onChange={(e) => setZoneDraft({ ...zoneDraft, days_max: e.target.value })}
            className="rounded-md border border-gray-300 px-2 py-1 text-sm"
          />
        </div>
        <div className="mt-2">
          <Button size="sm" variant="secondary" onClick={addZone}>
            + Add zone
          </Button>
        </div>
      </div>

      <Button onClick={handleSave} isLoading={saving}>
        Save location settings
      </Button>
    </div>
  );
}
