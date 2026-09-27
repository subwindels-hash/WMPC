'use client';

import { useEffect, useState } from 'react';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import type { CustomerLocation } from '@/types/store.types';

/**
 * Session 4 — location availability indicator (Step 30) + customer location
 * selector seam. This is a UI seam: it stores the detected/chosen location
 * client-side (localStorage, no IP) for the geo-filter. The actual
 * location-database + Geo-IP + filtering engine lands with the Location
 * Control Module (Session 10) and consumes this stored selection.
 */
export default function LocationIndicator({ vendorName }: { vendorName?: string }) {
  const [location, setLocation] = useState<CustomerLocation | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  useEffect(() => {
    setLocation(loadCustomerLocation());
  }, []);

  function save() {
    const next: CustomerLocation = {
      ...(location ?? {}),
      city: draft.trim() || location?.city,
      source: location?.source ?? 'manual',
    };
    saveCustomerLocation(next);
    setLocation(next);
    setEditing(false);
  }

  const label = location?.city
    ? `${location.city}${location.country ? ', ' + location.country : ''}`
    : 'Location not set';

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
        📍 {label}
      </span>
      <span className="text-gray-400">·</span>
      {editing ? (
        <span className="inline-flex items-center gap-2">
          {/* eslint-disable jsx-a11y/no-autofocus -- this field is inside a popover the user has just deliberately opened, and focusing it is the reason they opened it. Autofocus is harmful when it moves focus unrequested on page load; here it saves keyboard users a tab rather than stealing focus from them. Scoped to this element and re-enabled immediately below. */}
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="City"
            className="rounded-md border border-gray-300 px-2 py-1 text-xs w-32"
          />
          {/* eslint-enable jsx-a11y/no-autofocus */}
          <button onClick={save} className="text-xs font-semibold text-primary-600">
            Save
          </button>
        </span>
      ) : (
        <button
          onClick={() => {
            setDraft(location?.city ?? '');
            setEditing(true);
          }}
          className="text-xs text-primary-600 hover:underline"
        >
          Deliver to me
        </button>
      )}
      {vendorName && (
        <span className="text-xs text-gray-500">· Ships from {vendorName}</span>
      )}
    </div>
  );
}
