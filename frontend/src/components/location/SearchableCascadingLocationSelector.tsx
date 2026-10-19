'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import api from '@/lib/api';

interface LocationOption {
  id: number;
  name: string;
}

interface LocationSelection {
  country?: LocationOption;
  state?: LocationOption;
  city?: LocationOption;
}

type FailedRequest = { kind: 'countries' } | { kind: 'states'; id: number } | { kind: 'cities'; id: number };

interface Props {
  mode: 'display' | 'shipping';
  initialValue?: LocationSelection;
  onChange: (selection: LocationSelection, worldwide: boolean, ruleType: 'INCLUDE' | 'EXCLUDE') => void;
  ruleType?: 'INCLUDE' | 'EXCLUDE';
  worldwide?: boolean;
}

function isCanceled(error: unknown): boolean {
  const requestError = error as { name?: string; code?: string };
  return requestError?.name === 'CanceledError' || requestError?.code === 'ERR_CANCELED';
}

function responseRows(response: { data?: { data?: unknown } }): LocationOption[] {
  const rows = response.data?.data;
  if (!Array.isArray(rows)) throw new Error('Location service returned an unexpected response.');
  return rows as LocationOption[];
}

export default function SearchableCascadingLocationSelector({
  mode,
  initialValue,
  onChange,
  ruleType: initialRuleType = 'INCLUDE',
  worldwide: initialWorldwide = true,
}: Props) {
  const [worldwide, setWorldwide] = useState(initialWorldwide);
  const [ruleType, setRuleType] = useState<'INCLUDE' | 'EXCLUDE'>(initialRuleType);
  const [selection, setSelection] = useState<LocationSelection>(initialValue || {});

  const [countries, setCountries] = useState<LocationOption[]>([]);
  const [states, setStates] = useState<LocationOption[]>([]);
  const [cities, setCities] = useState<LocationOption[]>([]);
  const [countrySearch, setCountrySearch] = useState('');
  const [stateSearch, setStateSearch] = useState('');
  const [citySearch, setCitySearch] = useState('');

  const [loadingCountry, setLoadingCountry] = useState(false);
  const [loadingState, setLoadingState] = useState(false);
  const [loadingCity, setLoadingCity] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedRequest, setFailedRequest] = useState<FailedRequest | null>(null);

  const countryAbortRef = useRef<AbortController | null>(null);
  const stateAbortRef = useRef<AbortController | null>(null);
  const cityAbortRef = useRef<AbortController | null>(null);

  const fetchCountries = useCallback(async () => {
    countryAbortRef.current?.abort();
    const controller = new AbortController();
    countryAbortRef.current = controller;
    setLoadingCountry(true);
    setError(null);
    setFailedRequest(null);
    try {
      const response = await api.get('/locations/countries', { signal: controller.signal });
      if (countryAbortRef.current === controller) setCountries(responseRows(response));
    } catch (requestError) {
      if (!isCanceled(requestError) && countryAbortRef.current === controller) {
        setError((requestError as Error)?.message || 'Failed to load countries.');
        setFailedRequest({ kind: 'countries' });
      }
    } finally {
      if (countryAbortRef.current === controller) setLoadingCountry(false);
    }
  }, []);

  const fetchStates = useCallback(async (countryId: number) => {
    if (!countryId) return;
    stateAbortRef.current?.abort();
    const controller = new AbortController();
    stateAbortRef.current = controller;
    setLoadingState(true);
    setError(null);
    setFailedRequest(null);
    try {
      const response = await api.get(`/locations/countries/${countryId}/states`, { signal: controller.signal });
      if (stateAbortRef.current === controller) setStates(responseRows(response));
    } catch (requestError) {
      if (!isCanceled(requestError) && stateAbortRef.current === controller) {
        setError((requestError as Error)?.message || 'Failed to load states.');
        setFailedRequest({ kind: 'states', id: countryId });
      }
    } finally {
      if (stateAbortRef.current === controller) setLoadingState(false);
    }
  }, []);

  const fetchCities = useCallback(async (stateId: number) => {
    if (!stateId) return;
    cityAbortRef.current?.abort();
    const controller = new AbortController();
    cityAbortRef.current = controller;
    setLoadingCity(true);
    setError(null);
    setFailedRequest(null);
    try {
      const response = await api.get(`/locations/states/${stateId}/cities`, { signal: controller.signal });
      if (cityAbortRef.current === controller) setCities(responseRows(response));
    } catch (requestError) {
      if (!isCanceled(requestError) && cityAbortRef.current === controller) {
        setError((requestError as Error)?.message || 'Failed to load cities.');
        setFailedRequest({ kind: 'cities', id: stateId });
      }
    } finally {
      if (cityAbortRef.current === controller) setLoadingCity(false);
    }
  }, []);

  useEffect(() => {
    void fetchCountries();
    return () => {
      countryAbortRef.current?.abort();
      stateAbortRef.current?.abort();
      cityAbortRef.current?.abort();
    };
  }, [fetchCountries]);

  useEffect(() => {
    if (initialValue?.country) {
      setSelection(initialValue);
      void fetchStates(initialValue.country.id);
      if (initialValue.state) void fetchCities(initialValue.state.id);
    }
  }, [initialValue, fetchStates, fetchCities]);

  const handleCountrySearch = (value: string) => setCountrySearch(value);

  const handleCountrySelect = (country: LocationOption) => {
    const nextSelection = { country, state: undefined, city: undefined };
    setSelection(nextSelection);
    setStates([]);
    setCities([]);
    setStateSearch('');
    setCitySearch('');
    void fetchStates(country.id);
    onChange(nextSelection, worldwide, ruleType);
  };

  const handleStateSelect = (state: LocationOption) => {
    const nextSelection = { ...selection, state, city: undefined };
    setSelection(nextSelection);
    setCities([]);
    setCitySearch('');
    void fetchCities(state.id);
    onChange(nextSelection, worldwide, ruleType);
  };

  const handleCitySelect = (city: LocationOption) => {
    const nextSelection = { ...selection, city };
    setSelection(nextSelection);
    onChange(nextSelection, worldwide, ruleType);
  };

  const handleWorldwideChange = (value: boolean) => {
    setWorldwide(value);
    if (value) {
      const cleared = { country: undefined, state: undefined, city: undefined };
      setSelection(cleared);
      setStates([]);
      setCities([]);
      onChange(cleared, true, ruleType);
    } else {
      onChange(selection, false, ruleType);
    }
  };

  const handleRuleChange = (value: 'INCLUDE' | 'EXCLUDE') => {
    setRuleType(value);
    onChange(selection, worldwide, value);
  };

  const retryFailedRequest = () => {
    if (!failedRequest) return;
    if (failedRequest.kind === 'countries') void fetchCountries();
    if (failedRequest.kind === 'states') void fetchStates(failedRequest.id);
    if (failedRequest.kind === 'cities') void fetchCities(failedRequest.id);
  };

  return (
    <div className="space-y-4 rounded-xl border p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="font-semibold">{mode} Locations</div>
        <label htmlFor={`${mode}-worldwide`} className="flex items-center gap-2 text-sm">
          <input id={`${mode}-worldwide`} type="checkbox" checked={worldwide} onChange={(event) => handleWorldwideChange(event.target.checked)} />
          Worldwide
        </label>
      </div>

      {!worldwide && (
        <>
          <div className="flex flex-wrap gap-2">
            {(['INCLUDE', 'EXCLUDE'] as const).map((item) => (
              <button key={item} type="button" onClick={() => handleRuleChange(item)} className={`rounded-full border px-4 py-1 text-sm ${ruleType === item ? 'bg-black text-white' : ''}`}>
                {item}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor={`${mode}-country-search`} className="text-sm font-medium">Country</label>
            <input id={`${mode}-country-search`} type="search" value={countrySearch} onChange={(event) => handleCountrySearch(event.target.value)} placeholder="Search countries..." className="mt-1 w-full rounded border px-3 py-2 text-sm" />
            <select aria-label="Select Country" className="mt-1 w-full rounded border px-3 py-2 text-sm" value={selection.country?.id || ''} onChange={(event) => {
              const country = countries.find((item) => item.id === Number(event.target.value));
              if (country) handleCountrySelect(country);
            }}>
              <option value="">Select Country</option>
              {countries.filter((country) => !countrySearch.trim() || country.name.toLowerCase().includes(countrySearch.trim().toLowerCase())).map((country) => <option key={country.id} value={country.id}>{country.name}</option>)}
            </select>
          </div>

          {selection.country && (
            <div>
              <label htmlFor={`${mode}-state-search`} className="text-sm font-medium">State / Province</label>
              <input id={`${mode}-state-search`} type="search" value={stateSearch} onChange={(event) => setStateSearch(event.target.value)} placeholder="Search states..." className="mt-1 w-full rounded border px-3 py-2 text-sm" />
              <select aria-label="Select State" className="mt-1 w-full rounded border px-3 py-2 text-sm" value={selection.state?.id || ''} onChange={(event) => {
                const state = states.find((item) => item.id === Number(event.target.value));
                if (state) handleStateSelect(state);
              }}>
                <option value="">Select State</option>
                {states.filter((state) => !stateSearch.trim() || state.name.toLowerCase().includes(stateSearch.trim().toLowerCase())).map((state) => <option key={state.id} value={state.id}>{state.name}</option>)}
              </select>
            </div>
          )}

          {selection.state && (
            <div>
              <label htmlFor={`${mode}-city-search`} className="text-sm font-medium">City</label>
              <input id={`${mode}-city-search`} type="search" value={citySearch} onChange={(event) => setCitySearch(event.target.value)} placeholder="Search cities..." className="mt-1 w-full rounded border px-3 py-2 text-sm" />
              <select aria-label="Select City" className="mt-1 w-full rounded border px-3 py-2 text-sm" value={selection.city?.id || ''} onChange={(event) => {
                const city = cities.find((item) => item.id === Number(event.target.value));
                if (city) handleCitySelect(city);
              }}>
                <option value="">Select City</option>
                {cities.filter((city) => !citySearch.trim() || city.name.toLowerCase().includes(citySearch.trim().toLowerCase())).map((city) => <option key={city.id} value={city.id}>{city.name}</option>)}
              </select>
            </div>
          )}
        </>
      )}

      {(loadingCountry || loadingState || loadingCity) && <div role="status" className="text-sm text-gray-500">Loading locations…</div>}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <span role="alert">{error}</span>
          <button type="button" onClick={retryFailedRequest} disabled={loadingCountry || loadingState || loadingCity} className="font-semibold underline disabled:opacity-50">Retry</button>
        </div>
      )}
    </div>
  );
}
