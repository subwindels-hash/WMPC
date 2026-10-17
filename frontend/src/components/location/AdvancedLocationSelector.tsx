'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';

export interface LocationRuleEntry {
  country_id: number;
  country_name: string;
  state_id?: number;
  state_name?: string;
  city_id?: number;
  city_name?: string;
}

interface Props {
  mode: 'display' | 'shipping';
  productId?: number;
  onSave: (data: {
    locations: LocationRuleEntry[];
    worldwide: boolean;
    ruleType: 'INCLUDE' | 'EXCLUDE';
  }) => void;
}

interface CatalogCountry {
  id: number;
  name: string;
  states: Array<{
    id: number;
    name: string;
    cities: Array<{ id: number; name: string }>;
  }>;
}

const FALLBACK_CATALOG: CatalogCountry[] = [
  {
    id: 156,
    name: 'Nigeria',
    states: [
      { id: 253, name: 'Lagos', cities: [{ id: 4521, name: 'Ikeja' }, { id: 4522, name: 'Lekki' }, { id: 4523, name: 'Victoria Island' }] },
      { id: 254, name: 'FCT Abuja', cities: [{ id: 4531, name: 'Wuse' }, { id: 4532, name: 'Maitama' }, { id: 4533, name: 'Garki' }] },
      { id: 255, name: 'Rivers', cities: [{ id: 4541, name: 'Port Harcourt' }, { id: 4542, name: 'Obio-Akpor' }] },
      { id: 256, name: 'Kano', cities: [{ id: 4551, name: 'Nassarawa' }, { id: 4552, name: 'Fagge' }] },
    ],
  },
  {
    id: 157,
    name: 'Ghana',
    states: [
      { id: 261, name: 'Greater Accra', cities: [{ id: 4601, name: 'Accra' }, { id: 4602, name: 'Tema' }] },
      { id: 262, name: 'Ashanti', cities: [{ id: 4603, name: 'Kumasi' }] },
    ],
  },
  {
    id: 158,
    name: 'Kenya',
    states: [
      { id: 271, name: 'Nairobi County', cities: [{ id: 4701, name: 'Nairobi' }, { id: 4702, name: 'Westlands' }] },
    ],
  },
  {
    id: 159,
    name: 'United Kingdom',
    states: [
      { id: 281, name: 'England', cities: [{ id: 4801, name: 'London' }, { id: 4802, name: 'Manchester' }] },
    ],
  },
  {
    id: 160,
    name: 'United States',
    states: [
      { id: 291, name: 'New York', cities: [{ id: 4901, name: 'New York City' }] },
      { id: 292, name: 'Texas', cities: [{ id: 4902, name: 'Houston' }] },
    ],
  },
];

export default function AdvancedLocationSelector({ mode, productId, onSave }: Props) {
  const [locations, setLocations] = useState<LocationRuleEntry[]>([]);
  const [worldwide, setWorldwide] = useState(true);
  const [ruleType, setRuleType] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');
  const [showSelector, setShowSelector] = useState(false);
  const [catalog, setCatalog] = useState<CatalogCountry[]>(FALLBACK_CATALOG);
  const [selectedCountryId, setSelectedCountryId] = useState<number>(FALLBACK_CATALOG[0].id);
  const [selectedStateId, setSelectedStateId] = useState<number | ''>(FALLBACK_CATALOG[0].states[0].id);
  const [selectedCityId, setSelectedCityId] = useState<number | ''>(FALLBACK_CATALOG[0].states[0].cities[0].id);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/location/countries')
      .then((res) => {
        const list = res.data?.data ?? res.data;
        if (Array.isArray(list) && list.length > 0 && list[0]?.states) {
          setCatalog(list);
        }
      })
      .catch(() => {
        // Fallback hierarchy remains active when offline or unauthenticated
      });
  }, []);

  const currentCountry = catalog.find((c) => c.id === Number(selectedCountryId)) ?? catalog[0];
  const currentState = currentCountry?.states.find((s) => s.id === Number(selectedStateId));
  const currentCity = currentState?.cities.find((ct) => ct.id === Number(selectedCityId));

  const addSelectedLocation = () => {
    if (!currentCountry) return;
    const newLoc: LocationRuleEntry = {
      country_id: currentCountry.id,
      country_name: currentCountry.name,
      state_id: currentState?.id,
      state_name: currentState?.name,
      city_id: currentCity?.id,
      city_name: currentCity?.name,
    };
    setLocations((prev) => [...prev, newLoc]);
    setShowSelector(false);
  };

  const removeLocation = (index: number) => {
    setLocations((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (productId) {
        const endpoint = mode === 'display' ? `/location/products/${productId}/display` : `/location/products/${productId}/shipping`;
        await api.post(endpoint, { worldwide, ruleType, locations }).catch(() => null);
      }
      onSave({ locations, worldwide, ruleType });
      setShowSelector(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <span className="text-sm font-extrabold text-slate-900">
            {mode === 'display' ? 'Display' : 'Shipping'} Locations
          </span>
          <p className="text-xs text-slate-500">
            Control which countries, states, and cities can {mode === 'display' ? 'view' : 'receive delivery for'} this product.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={worldwide}
            onChange={(e) => setWorldwide(e.target.checked)}
          />
          Worldwide
        </label>
      </div>

      {!worldwide && (
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['INCLUDE', 'EXCLUDE'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setRuleType(type)}
                className={`rounded-full border px-4 py-1 text-xs font-bold ${
                  ruleType === type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700'
                }`}
              >
                {type}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowSelector((v) => !v)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            + Add Location
          </button>

          {showSelector && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
              <label className="block text-[11px] font-semibold text-slate-600">
                Country
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  value={selectedCountryId}
                  onChange={(e) => {
                    const nextCountryId = Number(e.target.value);
                    setSelectedCountryId(nextCountryId);
                    const nextCountry = catalog.find((c) => c.id === nextCountryId);
                    const firstState = nextCountry?.states[0];
                    setSelectedStateId(firstState?.id ?? '');
                    setSelectedCityId(firstState?.cities[0]?.id ?? '');
                  }}
                >
                  {catalog.map((country) => (
                    <option key={country.id} value={country.id}>
                      {country.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] font-semibold text-slate-600">
                State / Region
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  value={selectedStateId}
                  onChange={(e) => {
                    const val = e.target.value ? Number(e.target.value) : '';
                    setSelectedStateId(val);
                    const st = currentCountry?.states.find((s) => s.id === Number(val));
                    setSelectedCityId(st?.cities[0]?.id ?? '');
                  }}
                >
                  <option value="">All states</option>
                  {(currentCountry?.states ?? []).map((state) => (
                    <option key={state.id} value={state.id}>
                      {state.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-[11px] font-semibold text-slate-600">
                City / LGA
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  value={selectedCityId}
                  onChange={(e) => setSelectedCityId(e.target.value ? Number(e.target.value) : '')}
                  disabled={!currentState}
                >
                  <option value="">All cities</option>
                  {(currentState?.cities ?? []).map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={addSelectedLocation}
                  className="w-full rounded-lg bg-primary-700 px-3 py-2 text-xs font-bold text-white hover:bg-primary-800"
                >
                  Confirm Location
                </button>
              </div>
            </div>
          )}

          {locations.length > 0 && (
            <div className="space-y-2">
              {locations.map((loc, index) => (
                <div key={`${loc.country_id}-${loc.state_id ?? 'all'}-${loc.city_id ?? 'all'}-${index}`} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                  <span className="text-xs font-semibold text-slate-800">
                    {[loc.country_name, loc.state_name, loc.city_name].filter(Boolean).join(' → ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeLocation(index)}
                    className="text-xs font-bold text-rose-600 hover:text-rose-700"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? 'Saving…' : `Save ${mode} Settings`}
        </button>
      </div>
    </div>
  );
}
