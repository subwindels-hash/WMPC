'use client';

import { useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import styles from '@/components/marketplace/marketplace.module.css';

export interface LocationRuleEntry {
  country_id: number;
  country_name: string;
  state_id?: number;
  state_name?: string;
  city_id?: number;
  city_name?: string;
  ruleType?: 'INCLUDE' | 'EXCLUDE';
}
interface Props {
  mode: 'display' | 'shipping';
  productId?: number;
  onSave: (data: { locations: LocationRuleEntry[]; worldwide: boolean; ruleType: 'INCLUDE' | 'EXCLUDE' }) => void;
}
interface Place { id: number; name: string }
interface StoredRule { countryId: number; stateId?: number | null; cityId?: number | null; ruleType: 'INCLUDE' | 'EXCLUDE'; isWorldwide?: boolean }

/** Real hierarchy and existing PUT contract only. Never invent location IDs or
 * swallow failed saves. Stored shipping rules/rates have no read endpoint here,
 * so do not risk overwriting them with blank or zero-rate defaults. */
export default function AdvancedLocationSelector({ mode, productId, onSave }: Props) {
  const shippingBlocked = Boolean(productId && mode === 'shipping');
  const [countries, setCountries] = useState<Place[]>([]);
  const [states, setStates] = useState<Place[]>([]);
  const [cities, setCities] = useState<Place[]>([]);
  const [countryId, setCountryId] = useState('');
  const [stateId, setStateId] = useState('');
  const [cityId, setCityId] = useState('');
  const [locations, setLocations] = useState<LocationRuleEntry[]>([]);
  const [worldwide, setWorldwide] = useState(true);
  const [ruleType, setRuleType] = useState<'INCLUDE' | 'EXCLUDE'>('INCLUDE');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [childError, setChildError] = useState('');
  const [statesLoading, setStatesLoading] = useState(false);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [confirmed, setConfirmed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [revision, setRevision] = useState(0);
  const [childRevision, setChildRevision] = useState(0);
  useEffect(() => {
    if (shippingBlocked) return;
    let cancelled = false; const controller = new AbortController();
    setLoading(true); setError(''); setConfirmed(false); setSaved(false);
    const catalog = api.get('/locations/countries', { signal: controller.signal });
    const rules = productId ? api.get(`/locations/products/${productId}/display`, { signal: controller.signal }) : Promise.resolve(null);
    Promise.all([catalog, rules]).then(([catalogResponse, rulesResponse]) => {
      const list = catalogResponse.data?.data;
      if (!Array.isArray(list)) throw new Error('Invalid country response');
      const stored = rulesResponse?.data?.data;
      if (productId && !Array.isArray(stored)) throw new Error('Invalid display-rule response');
      if (cancelled) return;
      setCountries(list); setCountryId(''); setStateId(''); setCityId('');
      if (productId) {
        const entries = stored as StoredRule[];
        setWorldwide(!entries.length || entries.some(entry => entry.isWorldwide));
        setLocations(entries.filter(entry => !entry.isWorldwide).map(entry => ({ country_id: entry.countryId, country_name: list.find(country => country.id === entry.countryId)?.name || `Country #${entry.countryId}`, state_id: entry.stateId ?? undefined, city_id: entry.cityId ?? undefined, ruleType: entry.ruleType })));
      }
    }).catch(() => { if (!cancelled) setError('Location data or current display rules could not be loaded. No replacement data is used and saving is blocked until a successful reload.'); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [productId, revision, shippingBlocked]);
  useEffect(() => {
    setStates([]); setStatesLoading(false); setChildError(''); if (!countryId) return;
    let cancelled = false; const controller = new AbortController();
    setStatesLoading(true); setChildError('');
    api.get(`/locations/countries/${countryId}/states`, { signal: controller.signal }).then(response => {
      if (!Array.isArray(response.data?.data)) throw new Error('Invalid states');
      if (!cancelled) setStates(response.data.data);
    }).catch(() => { if (!cancelled) setChildError('States could not be loaded. You can select the country as a whole or retry.'); }).finally(() => { if (!cancelled) setStatesLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [countryId, childRevision]);
  useEffect(() => {
    setCities([]); setCitiesLoading(false); setChildError(''); if (!stateId) return;
    let cancelled = false; const controller = new AbortController();
    setCitiesLoading(true); setChildError('');
    api.get(`/locations/states/${stateId}/cities`, { signal: controller.signal }).then(response => {
      if (!Array.isArray(response.data?.data)) throw new Error('Invalid cities');
      if (!cancelled) setCities(response.data.data);
    }).catch(() => { if (!cancelled) setChildError('Cities could not be loaded. You can select the state as a whole or retry.'); }).finally(() => { if (!cancelled) setCitiesLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [stateId, childRevision]);
  const country = countries.find(item => item.id === Number(countryId));
  const state = states.find(item => item.id === Number(stateId));
  const city = cities.find(item => item.id === Number(cityId));
  function add() {
    if (!country) return;
    const entry: LocationRuleEntry = { country_id: country.id, country_name: country.name, state_id: state?.id, state_name: state?.name, city_id: city?.id, city_name: city?.name, ruleType };
    setLocations(current => current.some(item => item.country_id === entry.country_id && item.state_id === entry.state_id && item.city_id === entry.city_id && item.ruleType === entry.ruleType) ? current : [...current, entry]);
    setSaved(false);
  }
  async function save() {
    if (lock.current || loading || error || shippingBlocked || (productId && !confirmed)) return;
    lock.current = true; setSaving(true); setSaved(false);
    try {
      if (productId) {
        const response = await api.put(`/locations/products/${productId}/display`, { worldwide, rules: worldwide ? [] : locations.map(item => ({ countryId: item.country_id, stateId: item.state_id ?? null, cityId: item.city_id ?? null, ruleType: item.ruleType || ruleType })) });
        if (response.data?.data === undefined) throw new Error('Unconfirmed location save');
      }
      onSave({ locations, worldwide, ruleType }); setSaved(true); setConfirmed(false);
    } catch { setError('Location settings were not confirmed saved. No success has been reported. Reload the saved rules before trying again.'); }
    finally { lock.current = false; setSaving(false); }
  }
  if (shippingBlocked) return <section className={styles.panel} aria-label="Shipping location safety notice"><h2 className="text-sm font-bold">Shipping locations</h2><p className="mt-3 text-xs leading-5 text-neutral-600">Editing stored shipping coverage is unavailable in this editor: the existing API does not expose the saved rules and rates for safe loading. No shipping settings or rates have been changed. A readable, approved contract is required before replacing them.</p></section>;
  return <section className={styles.panel} aria-label={`${mode} location settings`}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-sm font-bold">{mode === 'display' ? 'Display' : 'Shipping'} locations</h2><button disabled={loading || saving} className={styles.secondary} onClick={() => setRevision(value => value + 1)}>Reload location data</button></div>
    {!productId && <p className="my-3 text-xs text-neutral-600">Selection only. The parent workflow is responsible for saving these settings; this selector does not write to a product.</p>}
    {loading ? <p role="status" className="mt-3">Loading locations and saved rules…</p> : <fieldset disabled={saving || Boolean(error)} className="mt-4 min-w-0 space-y-4">
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={worldwide} onChange={event => { setWorldwide(event.target.checked); setSaved(false); }} />Worldwide</label>
      {!worldwide && <>
        <label className="block text-xs">New rule type<select aria-label="New location rule type" value={ruleType} onChange={event => setRuleType(event.target.value as 'INCLUDE' | 'EXCLUDE')} className={`${styles.searchInput} mt-1`}><option value="INCLUDE">Include</option><option value="EXCLUDE">Exclude</option></select></label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs">Country<select className={`${styles.searchInput} mt-1`} value={countryId} onChange={event => { setCountryId(event.target.value); setStateId(''); setCityId(''); }}><option value="">Select a country</option>{countries.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-xs">State / Region<select className={`${styles.searchInput} mt-1`} disabled={!countryId || statesLoading} value={stateId} onChange={event => { setStateId(event.target.value); setCityId(''); }}><option value="">{statesLoading ? 'Loading states…' : 'All states'}</option>{states.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label className="text-xs">City / LGA<select className={`${styles.searchInput} mt-1`} disabled={!stateId || citiesLoading} value={cityId} onChange={event => setCityId(event.target.value)}><option value="">{citiesLoading ? 'Loading cities…' : 'All cities'}</option>{cities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        </div>
        {childError && <p role="alert" className="text-xs text-red-800">{childError}<button type="button" className="ml-2 underline" onClick={() => setChildRevision(value => value + 1)}>Retry hierarchy</button></p>}
        <button type="button" className={styles.secondary} disabled={!country || statesLoading || citiesLoading} onClick={add}>Add selected location</button>
        {!countries.length && <p className="text-xs text-neutral-600">No published countries are available.</p>}
        <ul className="space-y-2">{locations.map((item, index) => <li key={index} className="flex flex-wrap items-center justify-between gap-2 rounded border border-neutral-200 p-3 text-xs"><span>{item.ruleType || ruleType} · {item.country_name}{item.state_id ? ` → ${item.state_name || `State #${item.state_id}`}` : ''}{item.city_id ? ` → ${item.city_name || `City #${item.city_id}`}` : ''}</span><button type="button" className="text-red-800 underline" onClick={() => { setLocations(current => current.filter((_, itemIndex) => index !== itemIndex)); setSaved(false); }}>Remove location {index + 1}</button></li>)}</ul>
      </>}
      {productId && <label className="flex items-start gap-2 text-xs leading-5"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />I confirm replacing the product’s saved display rules with this selection. An empty non-worldwide selection clears explicit rules.</label>}
      <button type="button" disabled={saving || Boolean(productId && !confirmed)} onClick={save} className={styles.button}>{saving ? 'Saving…' : productId ? 'Save display settings' : 'Apply location selection'}</button>
    </fieldset>}
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    {saved && <p role="status" className="mt-3 text-sm text-green-800">{productId ? 'Display settings saved.' : 'Location selection applied to this workflow.'}</p>}
  </section>;
}
