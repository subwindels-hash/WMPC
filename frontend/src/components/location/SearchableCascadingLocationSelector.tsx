'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';

interface LocationOption {
  id: number;
  name: string;
}

interface LocationSelection {
  country?: LocationOption;
  state?: LocationOption;
  city?: LocationOption;
}

interface Props {
  mode: 'display' | 'shipping';
  initialValue?: LocationSelection;
  onChange: (selection: LocationSelection, worldwide: boolean, ruleType: 'INCLUDE' | 'EXCLUDE') => void;
  ruleType?: 'INCLUDE' | 'EXCLUDE';
  worldwide?: boolean;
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

  const abortControllerRef = useRef<AbortController | null>(null);

  const countrySearchTimer = useRef<NodeJS.Timeout | null>(null);

  // Fetch countries with search
  const fetchCountries = useCallback(async (search = '') => {
    if (abortControllerRef.current) abortControllerRef.current.abort();
    abortControllerRef.current = new AbortController();

    setLoadingCountry(true);
    try {
      const res = await fetch(
        `/api/v1/locations/countries?search=${encodeURIComponent(search)}`,
        { signal: abortControllerRef.current.signal }
      );
      if (!res.ok) throw new Error('Failed to load countries');
      const data = await res.json();
      setCountries(data.data || data);
    } catch (err: any) {
      if (err.name !== 'AbortError') setError('Failed to load countries');
    } finally {
      setLoadingCountry(false);
    }
  }, []);

  // Fetch states
  const fetchStates = useCallback(async (countryId: number, search = '') => {
    if (!countryId) return;
    setLoadingState(true);
    try {
      const res = await fetch(
        `/api/v1/locations/countries/${countryId}/states?search=${encodeURIComponent(search)}`
      );
      if (!res.ok) throw new Error();
      const data = await res.json();
      setStates(data.data || data);
    } catch {
      setError('Failed to load states');
    } finally {
      setLoadingState(false);
    }
  }, []);

  // Fetch cities
  const fetchCities = useCallback(async (stateId: number, search = '') => {
    if (!stateId) return;
    setLoadingCity(true);
    try {
      const res = await fetch(
        `/api/v1/locations/states/${stateId}/cities?search=${encodeURIComponent(search)}`
      );
      if (!res.ok) throw new Error();
      const data = await res.json();
      setCities(data.data || data);
    } catch {
      setError('Failed to load cities');
    } finally {
      setLoadingCity(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchCountries();
  }, [fetchCountries]);

  // Load initial value (important for reload)
  useEffect(() => {
    if (initialValue?.country) {
      setSelection(initialValue);
      fetchStates(initialValue.country.id);
      if (initialValue.state) {
        fetchCities(initialValue.state.id);
      }
    }
  }, [initialValue, fetchStates, fetchCities]);

  const handleCountrySearch = (val: string) => {
    setCountrySearch(val);
    if (countrySearchTimer.current) clearTimeout(countrySearchTimer.current);
    countrySearchTimer.current = setTimeout(() => {
      void fetchCountries(val);
    }, 300);
  };

  // Selection handlers
  const handleCountrySelect = (country: LocationOption) => {
    const newSel = { country, state: undefined, city: undefined };
    setSelection(newSel);
    setStates([]);
    setCities([]);
    fetchStates(country.id);
    onChange(newSel, worldwide, ruleType);
  };

  const handleStateSelect = (state: LocationOption) => {
    const newSel = { ...selection, state, city: undefined };
    setSelection(newSel);
    setCities([]);
    fetchCities(state.id);
    onChange(newSel, worldwide, ruleType);
  };

  const handleCitySelect = (city: LocationOption) => {
    const newSel = { ...selection, city };
    setSelection(newSel);
    onChange(newSel, worldwide, ruleType);
  };

  const handleWorldwideChange = (val: boolean) => {
    setWorldwide(val);
    if (val) {
      const cleared = { country: undefined, state: undefined, city: undefined };
      setSelection(cleared);
      onChange(cleared, true, ruleType);
    } else {
      onChange(selection, false, ruleType);
    }
  };

  const handleRuleChange = (type: 'INCLUDE' | 'EXCLUDE') => {
    setRuleType(type);
    onChange(selection, worldwide, type);
  };

  return (
    <div className="border rounded-xl p-5 space-y-4">
      <div className="flex justify-between items-center">
        <div className="font-semibold">{mode} Locations</div>
        <label htmlFor={`${mode}-worldwide`} className="flex items-center gap-2 text-sm">
          <input id={`${mode}-worldwide`} type="checkbox" checked={worldwide} onChange={e => handleWorldwideChange(e.target.checked)} />
          Worldwide
        </label>
      </div>

      {!worldwide && (
        <>
          <div className="flex gap-2">
            {(['INCLUDE', 'EXCLUDE'] as const).map(t => (
              <button
                key={t}
                onClick={() => handleRuleChange(t)}
                className={`px-4 py-1 text-sm rounded-full border ${ruleType === t ? 'bg-black text-white' : ''}`}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Country */}
          <div>
            <label htmlFor={`${mode}-country-search`} className="text-sm font-medium">Country</label>
            <input id={`${mode}-country-search`}
              type="text"
              value={countrySearch}
              onChange={e => handleCountrySearch(e.target.value)}
              placeholder="Search countries..."
              className="w-full border px-3 py-2 rounded mt-1 text-sm"
            />
            <select
              className="w-full border mt-1 px-3 py-2 rounded text-sm"
              value={selection.country?.id || ''}
              onChange={e => {
                const c = countries.find(x => x.id === Number(e.target.value));
                if (c) handleCountrySelect(c);
              }}
            >
              <option value="">Select Country</option>
              {countries.filter(c => !countrySearch.trim() || c.name.toLowerCase().includes(countrySearch.trim().toLowerCase())).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          {/* State */}
          {selection.country && (
            <div>
              <label htmlFor={`${mode}-state-search`} className="text-sm font-medium">State / Province</label>
              <input id={`${mode}-state-search`}
                type="text"
                value={stateSearch}
                onChange={e => setStateSearch(e.target.value)}
                placeholder="Search states..."
                className="w-full border px-3 py-2 rounded mt-1 text-sm"
              />
              <select
                className="w-full border mt-1 px-3 py-2 rounded text-sm"
                value={selection.state?.id || ''}
                onChange={e => {
                  const s = states.find(x => x.id === Number(e.target.value));
                  if (s) handleStateSelect(s);
                }}
              >
                <option value="">Select State</option>
                {states.filter(s => !stateSearch.trim() || s.name.toLowerCase().includes(stateSearch.trim().toLowerCase())).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}

          {/* City */}
          {selection.state && (
            <div>
              <label htmlFor={`${mode}-city-search`} className="text-sm font-medium">City</label>
              <input id={`${mode}-city-search`}
                type="text"
                value={citySearch}
                onChange={e => setCitySearch(e.target.value)}
                placeholder="Search cities..."
                className="w-full border px-3 py-2 rounded mt-1 text-sm"
              />
              <select
                className="w-full border mt-1 px-3 py-2 rounded text-sm"
                value={selection.city?.id || ''}
                onChange={e => {
                  const c = cities.find(x => x.id === Number(e.target.value));
                  if (c) handleCitySelect(c);
                }}
              >
                <option value="">Select City</option>
                {cities.filter(c => !citySearch.trim() || c.name.toLowerCase().includes(citySearch.trim().toLowerCase())).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
        </>
      )}

      {loadingCountry || loadingState || loadingCity ? (
        <div className="text-sm text-gray-500">Loading...</div>
      ) : null}
      {error && <div className="text-sm text-red-600">{error}</div>}
    </div>
  );
}
