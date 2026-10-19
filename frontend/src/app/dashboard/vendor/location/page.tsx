'use client';

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import SearchableCascadingLocationSelector from '@/components/location/SearchableCascadingLocationSelector';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';

interface LocationOption {
  id: number;
  name: string;
}

interface LocationSelection {
  country?: LocationOption;
  state?: LocationOption;
  city?: LocationOption;
}

interface VendorDefaultsRow {
  display_countries: number[];
  display_states: number[];
  display_cities: number[];
  shipping_countries: number[];
  shipping_states: number[];
  shipping_cities: number[];
  display_worldwide: boolean;
  shipping_worldwide: boolean;
  display_rule_type: 'INCLUDE' | 'EXCLUDE';
  shipping_rule_type: 'INCLUDE' | 'EXCLUDE';
}

/**
 * The defaults API stores ID arrays (display_countries/states/cities, …).
 * This page used to read `data.display` / write `{ display: <object> }` —
 * fields that do not exist — so saved settings never reloaded and every
 * save crashed the API with a Prisma "unknown argument" 500. The mapping
 * below translates between the selector's {country,state,city} chain and
 * the stored ID arrays in both directions.
 */
async function selectionFromIds(countryId?: number, stateId?: number, cityId?: number): Promise<LocationSelection | null> {
  if (!countryId) return null;
  const selection: LocationSelection = {};
  try {
    const countries = (await api.get('/locations/countries')).data?.data as LocationOption[] | undefined;
    const country = countries?.find((c) => c.id === countryId);
    selection.country = country ?? { id: countryId, name: `Country #${countryId}` };
    if (stateId) {
      const states = (await api.get(`/locations/countries/${countryId}/states`)).data?.data as LocationOption[] | undefined;
      selection.state = states?.find((s) => s.id === stateId) ?? { id: stateId, name: `State #${stateId}` };
      if (cityId) {
        const cities = (await api.get(`/locations/states/${stateId}/cities`)).data?.data as LocationOption[] | undefined;
        selection.city = cities?.find((c) => c.id === cityId) ?? { id: cityId, name: `City #${cityId}` };
      }
    }
  } catch {
    // Names are cosmetic here — the selector re-fetches its own option
    // lists and matches by id. Fall back to id-only placeholders.
    selection.country = { id: countryId, name: `Country #${countryId}` };
    if (stateId) selection.state = { id: stateId, name: `State #${stateId}` };
    if (cityId) selection.city = { id: cityId, name: `City #${cityId}` };
  }
  return selection;
}

function idsFromSelection(selection: LocationSelection | null) {
  return {
    countries: selection?.country ? [selection.country.id] : [],
    states: selection?.state ? [selection.state.id] : [],
    cities: selection?.city ? [selection.city.id] : [],
  };
}

function VendorLocationControl() {
  const [displaySelection, setDisplaySelection] = useState<LocationSelection | null>(null);
  const [shippingSelection, setShippingSelection] = useState<LocationSelection | null>(null);
  const [displayWorldwide, setDisplayWorldwide] = useState(true);
  const [shippingWorldwide, setShippingWorldwide] = useState(true);
  const [displayRule, setDisplayRule] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');
  const [shippingRule, setShippingRule] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/locations/defaults');
        const row = res.data?.data as VendorDefaultsRow | undefined;
        if (row) {
          setDisplayWorldwide(row.display_worldwide ?? true);
          setDisplayRule(row.display_rule_type ?? 'INCLUDE');
          setShippingWorldwide(row.shipping_worldwide ?? true);
          setShippingRule(row.shipping_rule_type ?? 'INCLUDE');
          const [display, shipping] = await Promise.all([
            selectionFromIds(row.display_countries?.[0], row.display_states?.[0], row.display_cities?.[0]),
            selectionFromIds(row.shipping_countries?.[0], row.shipping_states?.[0], row.shipping_cities?.[0]),
          ]);
          setDisplaySelection(display);
          setShippingSelection(shipping);
        }
      } catch (err: any) {
        setLoadError(err?.response?.data?.error?.message || 'Could not load your location settings');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const display = idsFromSelection(displayWorldwide ? null : displaySelection);
      const shipping = idsFromSelection(shippingWorldwide ? null : shippingSelection);
      await api.put('/locations/defaults', {
        display_countries: display.countries,
        display_states: display.states,
        display_cities: display.cities,
        display_worldwide: displayWorldwide,
        display_rule_type: displayRule,
        shipping_countries: shipping.countries,
        shipping_states: shipping.states,
        shipping_cities: shipping.cities,
        shipping_worldwide: shippingWorldwide,
        shipping_rule_type: shippingRule,
      });
      toast.success('Location settings saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Could not save location settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-8 text-sm text-slate-500">Loading location settings…</div>;

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-black text-slate-900">Location control</h1>
      <p className="mt-1 text-sm text-slate-600">Choose where your storefront is visible and where you ship. Set both to worldwide to sell globally.</p>

      {loadError && (
        <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError} Saving now would overwrite your saved settings — reload the page to retry.
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-8">
        <SearchableCascadingLocationSelector
          mode="display"
          initialValue={displaySelection ?? undefined}
          worldwide={displayWorldwide}
          ruleType={displayRule}
          onChange={(sel, ww, rule) => {
            setDisplaySelection(sel);
            setDisplayWorldwide(ww);
            setDisplayRule(rule);
          }}
        />

        <SearchableCascadingLocationSelector
          mode="shipping"
          initialValue={shippingSelection ?? undefined}
          worldwide={shippingWorldwide}
          ruleType={shippingRule}
          onChange={(sel, ww, rule) => {
            setShippingSelection(sel);
            setShippingWorldwide(ww);
            setShippingRule(rule);
          }}
        />
      </div>

      <div className="mt-8 flex justify-end">
        <button
          onClick={handleSave}
          disabled={saving || Boolean(loadError)}
          className="rounded-lg bg-primary-700 px-8 py-3 text-xs font-bold text-white transition hover:bg-primary-900 disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Location Settings'}
        </button>
      </div>
    </div>
  );
}

export default function VendorLocationPage() {
  return (
    <ProtectedRoute allowedRoles={['VENDOR', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <VendorLocationControl />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
