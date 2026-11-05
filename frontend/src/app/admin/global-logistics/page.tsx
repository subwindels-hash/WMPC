'use client';

import { useState, type FormEvent } from 'react';
import { useSelector } from 'react-redux';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import api from '@/lib/api';
import { errorMessage } from '@/lib/delivery';
import type { RootState } from '@/store';

type Agent = { id: number; user_id: number; vehicle_type: string; region_ids: string[]; verified: boolean; available: boolean };
type Rate = { id: number; city_id: string | null; level: string; currency: string; amount_minor: number; min_distance_meters: number; max_distance_meters: number | null; active: boolean };
const field = 'w-full rounded border border-slate-300 p-2 text-slate-900';
const button = 'rounded bg-slate-900 px-4 py-2 text-white disabled:opacity-50';

function Registry() {
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const [country, setCountry] = useState('');
  const [loaded, setLoaded] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [rates, setRates] = useState<Rate[]>([]);
  const [agent, setAgent] = useState({ userId: '', region: '', level: 'LOCAL', vehicle: '', capacity: '', jobs: '' });
  const [rate, setRate] = useState({ city: '', level: 'LOCAL', currency: '', min: '0', max: '', amount: '', priority: '100', from: '', to: '' });
  const [grantUser, setGrantUser] = useState('');
  const path = (code: string) => `/admin/global-logistics/${encodeURIComponent(code)}`;

  async function load(code: string) {
    const [a, r] = await Promise.all([api.get(`${path(code)}/agents`), api.get(`${path(code)}/rates`)]);
    setAgents(a.data.data); setRates(r.data.data); setLoaded(code);
  }
  async function perform(fn: () => Promise<void>, success: string) {
    setBusy(true); setNotice('');
    try { await fn(); setNotice(success); } catch (e) { setNotice(errorMessage(e)); } finally { setBusy(false); }
  }
  function loadCountry(e: FormEvent) {
    e.preventDefault(); setLoaded(''); setAgents([]); setRates([]);
    void perform(() => load(country), 'Country registry loaded.');
  }
  function addAgent(e: FormEvent) {
    e.preventDefault();
    void perform(async () => { await api.post(`${path(loaded)}/agents`, { userId: Number(agent.userId), regionIds: [agent.region.trim()], supportedLevels: [agent.level], vehicleType: agent.vehicle.trim(), capacityGrams: Number(agent.capacity), maxActiveDeliveries: Number(agent.jobs) }); await load(loaded); }, 'Agent registered, pending verification.');
  }
  function addRate(e: FormEvent) {
    e.preventDefault();
    void perform(async () => { await api.post(`${path(loaded)}/rates`, { cityId: rate.city.trim() || null, level: rate.level, currency: rate.currency, minDistanceMeters: Number(rate.min), maxDistanceMeters: rate.max ? Number(rate.max) : null, amountMinor: Number(rate.amount), priority: Number(rate.priority), effectiveFrom: new Date(rate.from).toISOString(), effectiveTo: rate.to ? new Date(rate.to).toISOString() : null }); await load(loaded); }, 'Rate saved. No payments are made by this registry.');
  }
  return <main className="mx-auto max-w-6xl space-y-6 p-6">
    <header><h1 className="text-2xl font-bold">Global logistics registry</h1><p className="mt-2 text-sm text-slate-600">Country-scoped configuration only. Assignments, verification and payouts are not yet connected.</p></header>
    <form onSubmit={loadCountry} className="flex flex-wrap items-end gap-3 rounded border p-4">
      <label className="text-sm font-medium">Country code <input className={field} value={country} onChange={e => { setCountry(e.target.value.toUpperCase()); setLoaded(''); setAgents([]); setRates([]); }} pattern="[A-Z]{2}" maxLength={2} placeholder="NG" required disabled={busy} /></label>
      <button className={button} disabled={busy}>Load country</button>
    </form>
    {notice && <p role="status" className="rounded bg-slate-100 p-3 text-sm">{notice}</p>}
    {loaded && <>
      <p className="text-sm text-slate-600">Managing {loaded}. Lists show the first 100 records; use the API cursor for additional records. Country codes, region IDs and currency codes must be agreed with your operations team.</p>
      {role === 'SUPER_ADMIN' && <form onSubmit={e => { e.preventDefault(); void perform(async () => { await api.put(`${path(loaded)}/grants`, { userId: Number(grantUser), active: false }); }, 'Country grant revoked.'); }} className="space-y-3 rounded border p-4">
        <h2 className="font-bold">Revoke country access</h2><p className="text-sm text-slate-600">New country administrator accounts and grants are disabled pending security review. Existing grants may still be revoked.</p>
        <label className="block text-sm">Administrator user ID <input type="number" min="1" required className={field} value={grantUser} onChange={e => setGrantUser(e.target.value)} /></label><button className={button} disabled={busy || !grantUser}>Revoke access</button>
      </form>}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded border p-4"><h2 className="font-bold">Register agent</h2><p className="text-sm text-slate-600">An active platform delivery user is required. Registration does not verify or activate the agent.</p>
          <form onSubmit={addAgent} className="space-y-3">
            <label className="block text-sm">Delivery user ID <input type="number" min="1" required className={field} value={agent.userId} onChange={e => setAgent({ ...agent, userId: e.target.value })} /></label>
            <label className="block text-sm">Region ID <input required className={field} value={agent.region} onChange={e => setAgent({ ...agent, region: e.target.value })} /></label>
            <label className="block text-sm">Delivery level <select className={field} value={agent.level} onChange={e => setAgent({ ...agent, level: e.target.value })}>{['LOCAL','NATIONAL','CROSS_BORDER','INTERNATIONAL'].map(x => <option key={x}>{x}</option>)}</select></label>
            <label className="block text-sm">Vehicle type <input required className={field} value={agent.vehicle} onChange={e => setAgent({ ...agent, vehicle: e.target.value })} /></label>
            <label className="block text-sm">Capacity (grams) <input type="number" min="1" required className={field} value={agent.capacity} onChange={e => setAgent({ ...agent, capacity: e.target.value })} /></label>
            <label className="block text-sm">Maximum active deliveries <input type="number" min="1" required className={field} value={agent.jobs} onChange={e => setAgent({ ...agent, jobs: e.target.value })} /></label>
            <button className={button} disabled={busy}>Register agent</button>
          </form>
          <h3 className="font-semibold">Registered agents</h3>{agents.length === 0 ? <p className="text-sm">No agents found.</p> : <ul className="space-y-2 text-sm">{agents.map(a => <li key={a.id}>User {a.user_id} · {a.region_ids.join(', ')} · {a.vehicle_type} · {a.verified ? 'Verified' : 'Unverified'} · {a.available ? 'Available' : 'Unavailable'}</li>)}</ul>}
        </section>
        <section className="space-y-3 rounded border p-4"><h2 className="font-bold">Configure agent rate</h2><p className="text-sm text-slate-600">Enter the amount in the currency’s minor unit. Distance bands include the minimum and exclude the maximum. Dates use your device’s timezone.</p>
          <form onSubmit={addRate} className="space-y-3">
            <label className="block text-sm">City ID (optional) <input className={field} value={rate.city} onChange={e => setRate({ ...rate, city: e.target.value })} /></label>
            <label className="block text-sm">Delivery level <select className={field} value={rate.level} onChange={e => setRate({ ...rate, level: e.target.value })}>{['LOCAL','NATIONAL','CROSS_BORDER','INTERNATIONAL'].map(x => <option key={x}>{x}</option>)}</select></label>
            <label className="block text-sm">Currency code <input pattern="[A-Z]{3}" maxLength={3} required className={field} value={rate.currency} onChange={e => setRate({ ...rate, currency: e.target.value.toUpperCase() })} /></label>
            <label className="block text-sm">Minimum distance (meters) <input type="number" min="0" required className={field} value={rate.min} onChange={e => setRate({ ...rate, min: e.target.value })} /></label>
            <label className="block text-sm">Maximum distance (meters, optional) <input type="number" min="1" className={field} value={rate.max} onChange={e => setRate({ ...rate, max: e.target.value })} /></label>
            <label className="block text-sm">Amount (minor units) <input type="number" min="0" required className={field} value={rate.amount} onChange={e => setRate({ ...rate, amount: e.target.value })} /></label>
            <label className="block text-sm">Priority (lower wins) <input type="number" min="0" required className={field} value={rate.priority} onChange={e => setRate({ ...rate, priority: e.target.value })} /></label>
            <label className="block text-sm">Effective from <input type="datetime-local" required className={field} value={rate.from} onChange={e => setRate({ ...rate, from: e.target.value })} /></label>
            <label className="block text-sm">Effective until (optional) <input type="datetime-local" className={field} value={rate.to} onChange={e => setRate({ ...rate, to: e.target.value })} /></label>
            <button className={button} disabled={busy}>Save rate</button>
          </form>
          <h3 className="font-semibold">Configured rates</h3>{rates.length === 0 ? <p className="text-sm">No rates found.</p> : <ul className="space-y-3 text-sm">{rates.map(r => <li key={r.id}>#{r.id} · {r.city_id || 'Country-wide'} · {r.level} · {r.currency} {r.amount_minor} minor units · {r.min_distance_meters}–{r.max_distance_meters ?? '∞'} m · {r.active ? 'Active' : 'Inactive'} {r.active && <button type="button" className="ml-2 underline" disabled={busy} onClick={() => void perform(async () => { await api.post(`${path(loaded)}/rates/${r.id}/deactivate`); await load(loaded); }, 'Rate deactivated.')}>Deactivate</button>}</li>)}</ul>}
        </section>
      </div>
    </>}
  </main>;
}
export default function GlobalLogisticsPage() { return <ProtectedRoute redirectTo="/admin/global-logistics/login" allowedRoles={['SUPER_ADMIN', 'LOGISTICS_COUNTRY_ADMIN']}><Registry /></ProtectedRoute>; }
