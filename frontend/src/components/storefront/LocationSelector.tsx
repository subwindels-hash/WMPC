'use client';

import { useEffect, useState } from 'react';
import { loadCustomerLocation, saveCustomerLocation } from '@/lib/cartStorage';
import type { CustomerLocation } from '@/types/store.types';
import api from '@/lib/api';

interface Country { id: number; iso2: string; name: string }
interface State { id: number; name: string }
interface City { id: number; name: string }

/**
 * Session 10 — Customer location selector with Geo-IP auto-detect + cascading
 * country→state→city dropdowns (real hierarchical data). Stores the selection
 * client-side only (no IP address — GDPR-by-design per spec §9). Replaces the
 * Session 4 LocationIndicator seam.
 */
export default function LocationSelector({ compact = false }: { compact?: boolean }) {
  const [loc, setLoc] = useState<CustomerLocation | null>(null);
  const [countries, setCountries] = useState<Country[]>([]);
  const [states, setStates] = useState<State[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const stored = loadCustomerLocation();
    if (stored && stored.country) {
      setLoc(stored);
    } else {
      // Auto-detect via Geo-IP
      api.get('/locations/resolve').then((res) => {
        const detected = res.data?.data;
        if (detected?.countryId) {
          api.get('/locations/countries').then((c) => {
            const country = (c.data?.data ?? []).find((x: Country) => x.id === detected.countryId);
            const next: CustomerLocation = {
              country: country?.iso2 || detected.countryIso2 || undefined,
              state: detected.state?.name,
              city: detected.city?.name,
              countryId: detected.countryId,
              stateId: detected.state?.id,
              cityId: detected.city?.id,
              source: detected.source === 'geoip' ? 'geo' : (detected.source as 'manual' | 'profile'),
            };
            saveCustomerLocation(next);
            setLoc(next);
            if (detected.state?.id) {
              api.get(`/locations/countries/${detected.countryId}/states`).then((r) => setStates(r.data?.data ?? [])).catch(() => undefined);
            }
          }).catch(() => undefined);
        }
      }).catch(() => undefined);
    }
    // Load countries for the selector
    api.get('/locations/countries').then((res) => setCountries(res.data?.data ?? [])).catch(() => undefined);
  }, []);

  const selectedCountry = countries.find((c) => c.iso2 === loc?.country);

  function pickCountry(iso2: string) {
    const next: CustomerLocation = { ...loc, country: iso2, state: undefined, city: undefined, source: 'manual' };
    saveCustomerLocation(next);
    setLoc(next);
    setStates([]);
    setCities([]);
    const c = countries.find((x) => x.iso2 === iso2);
    if (c) api.get(`/locations/countries/${c.id}/states`).then((res) => setStates(res.data?.data ?? [])).catch(() => undefined);
  }

  function pickState(stateId: number, name: string) {
    const next: CustomerLocation = { ...loc, state: name, source: 'manual' };
    saveCustomerLocation(next);
    setLoc(next);
    setCities([]);
    if (selectedCountry) api.get(`/locations/states/${stateId}/cities`).then((res) => setCities(res.data?.data ?? [])).catch(() => undefined);
  }

  function pickCity(name: string) {
    const next: CustomerLocation = { ...loc, city: name, source: 'manual' };
    saveCustomerLocation(next);
    setLoc(next);
    setExpanded(false);
  }

  const label = loc?.city
    ? `${loc.city}, ${loc.country}`
    : loc?.country
    ? loc.country
    : 'Detecting…';

  if (compact) {
    return (
      <button onClick={() => setExpanded(!expanded)} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
        📍 {label}
      </button>
    );
  }

  return (
    <div className="inline-block">
      <button
        onClick={() => setExpanded(!expanded)}
        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-sm hover:bg-emerald-100 transition-colors"
      >
        📍 {label}
        <span className="text-xs text-emerald-400">▾</span>
      </button>
      {expanded && (
        <div className="absolute mt-1 z-50 bg-white rounded-lg border border-gray-200 shadow-lg p-4 space-y-3 min-w-[280px]">
          <div>
            <label htmlFor="country" className="block text-xs font-medium text-gray-500 mb-1">Country</label>
            <select id="country" value={loc?.country || ''} onChange={(e) => pickCountry(e.target.value)} className="block w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm">
              <option value="">Select…</option>
              {countries.map((c) => <option key={c.id} value={c.iso2}>{c.name}</option>)}
            </select>
          </div>
          {states.length > 0 && (
            <div>
              <label htmlFor="state-region" className="block text-xs font-medium text-gray-500 mb-1">State / Region</label>
              <select id="state-region" value="" onChange={(e) => { const s = states.find((x) => x.id === Number(e.target.value)); if (s) pickState(s.id, s.name); }} className="block w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm">
                <option value="">All states</option>
                {states.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}
          {cities.length > 0 && (
            <div>
              <label htmlFor="city" className="block text-xs font-medium text-gray-500 mb-1">City</label>
              <select id="city" value="" onChange={(e) => pickCity(e.target.value)} className="block w-full rounded-md border border-gray-300 px-2 py-1.5 text-sm">
                <option value="">All cities</option>
                {cities.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
          )}
          <button onClick={() => setExpanded(false)} className="text-xs text-primary-600 hover:underline">Done</button>
        </div>
      )}
    </div>
  );
}
