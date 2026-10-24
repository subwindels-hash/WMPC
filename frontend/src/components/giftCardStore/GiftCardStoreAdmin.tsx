'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FALLBACK_THEMES, findTheme, formatValue, type StoreTheme } from '@/components/giftCardStore/storeTheme';

// ============================================================
// Super Admin — WMPC Gift Card store console.
//
// Manage denominations (currency, face value, region, default premium theme,
// approved alternatives, on/off), supported regions and their currencies,
// the explicit cross-currency policy, orders, card search and card controls
// (suspend / unsuspend / cancel / audited credential reveal).
//
// Every write is audited server-side. Secrets are never listed here: the
// credential reveal is a separate, deliberate, rate-limited action.
// ============================================================

const API = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');

type Denomination = {
  id: number;
  currency: string;
  face_value: number;
  region_code: string;
  theme_key: string;
  alternate_theme_keys: string[];
  label: string | null;
  is_active: boolean;
  sort_order: number;
};

type Region = {
  id: number;
  country_code: string;
  country_name: string;
  region: string;
  currency: string;
  purchase_enabled: boolean;
  redemption_enabled: boolean;
  is_active: boolean;
  restriction_note: string | null;
};

type FxPolicy = { id: number; from_currency: string; to_currency: string; is_enabled: boolean; markup_bps: number; max_rate_age_hours: number };

type OrderRow = {
  purchase_id: number;
  status: string;
  order_number: string | null;
  order_status: string | null;
  paid_at: string | null;
  buyer: { id: number; email: string } | null;
  face_value: number;
  currency: string;
  charge_amount: number;
  region_code: string;
  theme_key: string;
  recipient_email: string | null;
  card_id: number | null;
  serial: string | null;
  card_status: string | null;
  created_at: string;
};

type CardRow = {
  id: number;
  card_number: string | null;
  amount: unknown;
  currency: string;
  status: string;
  region_code: string | null;
  theme_key: string | null;
  order_id: number | null;
  expires_at: string | null;
  created_at: string;
  recipient_name: string | null;
};

function authHeaders(): Record<string, string> {
  try {
    const t = localStorage.getItem('wmpc_access_token');
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch { return {}; }
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}/gift-cards/store/admin${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(init.headers as Record<string, string> | undefined) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error?.message ?? 'Request failed');
  return body.data as T;
}

export default function GiftCardStoreAdmin() {
  const [config, setConfig] = useState<{ products: Array<{ id: number; code: string; name: string; is_active: boolean }>; regions: Region[]; denominations: Denomination[]; fx_policies: FxPolicy[]; themes: StoreTheme[] } | null>(null);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [tab, setTab] = useState<'designs' | 'regions' | 'fx' | 'orders' | 'cards'>('designs');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [revealed, setRevealed] = useState<{ cardId: number; code: string; pin: string | null } | null>(null);

  // new denomination form
  const [newDenom, setNewDenom] = useState({ currency: 'USD', faceValue: '25', regionCode: 'GLOBAL', themeKey: 'PREMIUM_BLACK' });
  // new region form
  const [newRegion, setNewRegion] = useState({ countryCode: '', countryName: '', region: 'Europe', currency: 'EUR', restrictionNote: '' });
  // fx form
  const [fx, setFx] = useState({ fromCurrency: 'NGN', toCurrency: 'USD', isEnabled: false, markupBps: '150' });

  const load = useCallback(async () => {
    try {
      const [cfg, orderRows] = await Promise.all([api<typeof config>('/catalogue'), api<OrderRow[]>('/orders')]);
      setConfig(cfg);
      setOrders(orderRows ?? []);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadCards = useCallback(async () => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (statusFilter) params.set('status', statusFilter);
    if (currencyFilter) params.set('currency', currencyFilter);
    try {
      setCards(await api<CardRow[]>(`/cards?${params.toString()}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [search, statusFilter, currencyFilter]);

  useEffect(() => { if (tab === 'cards') void loadCards(); }, [tab, loadCards]);

  const themes = config?.themes?.length ? config.themes : FALLBACK_THEMES;
  const grouped = useMemo(() => {
    const map = new Map<string, Denomination[]>();
    for (const d of config?.denominations ?? []) {
      const list = map.get(d.currency) ?? [];
      list.push(d);
      map.set(d.currency, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [config]);

  const act = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      setNotice(message);
      setTimeout(() => setNotice(null), 5000);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-700">Gift Card store</p>
        <h1 className="mt-1 text-xl font-extrabold text-slate-900">Global gift card configuration</h1>
        <p className="mt-1 max-w-3xl text-[11px] leading-5 text-slate-600">
          Denominations, currencies, permitted regions, premium finishes, the explicit cross-currency policy, orders and issued
          cards. Cards are only ever minted from a paid order — nothing here can activate an unpaid card.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {([['designs', 'Denominations & designs'], ['regions', 'Regions & currencies'], ['fx', 'Currency policy'], ['orders', 'Orders'], ['cards', 'Cards']] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${tab === key ? 'bg-slate-950 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {notice && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">{notice}</p>}
        {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">{error}</p>}
      </header>

      {tab === 'designs' && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">Add a denomination</h2>
            <p className="mt-1 text-[11px] text-slate-600">Each denomination owns a default premium finish; approved alternatives can be added afterwards.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-[10px] font-bold text-slate-700">Currency
                <select value={newDenom.currency} onChange={(e) => setNewDenom({ ...newDenom, currency: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]">
                  {(config?.denominations ?? []).map((d) => d.currency).filter((v, i, a) => a.indexOf(v) === i).map((c) => <option key={c} value={c}>{c}</option>)}
                  {!config?.denominations?.length && <option value="USD">USD</option>}
                </select>
              </label>
              <label className="text-[10px] font-bold text-slate-700">Face value
                <input value={newDenom.faceValue} onChange={(e) => setNewDenom({ ...newDenom, faceValue: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <label className="text-[10px] font-bold text-slate-700">Region
                <input value={newDenom.regionCode} onChange={(e) => setNewDenom({ ...newDenom, regionCode: e.target.value.toUpperCase() })} placeholder="GLOBAL or ISO-2" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <label className="text-[10px] font-bold text-slate-700">Default theme
                <select value={newDenom.themeKey} onChange={(e) => setNewDenom({ ...newDenom, themeKey: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]">
                  {themes.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
                </select>
              </label>
              <button
                type="button"
                disabled={busy}
                onClick={() => void act(() => api('/denominations', { method: 'POST', body: JSON.stringify({ currency: newDenom.currency, faceValue: Number(newDenom.faceValue), regionCode: newDenom.regionCode || 'GLOBAL', themeKey: newDenom.themeKey }) }), 'Denomination created')}
                className="mt-4 rounded-lg bg-slate-950 px-3 py-2 text-[11px] font-bold text-white disabled:bg-slate-300"
              >
                Add denomination
              </button>
            </div>
          </section>

          {grouped.map(([currency, rows]) => (
            <section key={currency} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">{currency} denominations</h2>
                <span className="text-[10px] font-bold text-slate-500">{rows.length} configured</span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {rows.map((d) => {
                  const theme = findTheme(themes, d.theme_key);
                  return (
                    <div key={d.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="h-12 rounded-lg" style={{ backgroundImage: `linear-gradient(115deg, ${theme.colors.gradient.join(', ')})` }} aria-hidden="true" />
                      <p className="mt-2 text-[11px] font-extrabold text-slate-900">{formatValue(d.face_value, d.currency)} · {theme.name}</p>
                      <p className="text-[10px] text-slate-500">{d.region_code} · {d.is_active ? 'active' : 'disabled'}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <select
                          value={d.theme_key}
                          onChange={(e) => void act(() => api(`/denominations/${d.id}`, { method: 'PATCH', body: JSON.stringify({ themeKey: e.target.value }) }), 'Default theme updated')}
                          className="rounded border border-slate-300 px-1.5 py-1 text-[9px] font-semibold"
                          aria-label={`Default theme for ${d.currency} ${d.face_value}`}
                        >
                          {themes.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
                        </select>
                        <button
                          type="button"
                          onClick={() => void act(() => api(`/denominations/${d.id}`, { method: 'PATCH', body: JSON.stringify({ isActive: !d.is_active }) }), d.is_active ? 'Denomination disabled' : 'Denomination enabled')}
                          className="rounded border border-slate-300 px-2 py-1 text-[9px] font-bold text-slate-700"
                        >
                          {d.is_active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                      {d.alternate_theme_keys?.length > 0 && <p className="mt-1 text-[9px] text-slate-500">Alternates: {d.alternate_theme_keys.join(', ')}</p>}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}

      {tab === 'regions' && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">Add or update a region</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <label className="text-[10px] font-bold text-slate-700">ISO-2
                <input value={newRegion.countryCode} maxLength={2} onChange={(e) => setNewRegion({ ...newRegion, countryCode: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <label className="text-[10px] font-bold text-slate-700">Country
                <input value={newRegion.countryName} onChange={(e) => setNewRegion({ ...newRegion, countryName: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <label className="text-[10px] font-bold text-slate-700">Region
                <input value={newRegion.region} onChange={(e) => setNewRegion({ ...newRegion, region: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <label className="text-[10px] font-bold text-slate-700">Currency
                <input value={newRegion.currency} maxLength={3} onChange={(e) => setNewRegion({ ...newRegion, currency: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <label className="text-[10px] font-bold text-slate-700 sm:col-span-2">Restriction note
                <input value={newRegion.restrictionNote} onChange={(e) => setNewRegion({ ...newRegion, restrictionNote: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
              </label>
              <button
                type="button"
                disabled={busy || newRegion.countryCode.length !== 2 || !newRegion.countryName}
                onClick={() => void act(() => api('/regions', { method: 'POST', body: JSON.stringify({ ...newRegion, restrictionNote: newRegion.restrictionNote || null }) }), 'Region saved')}
                className="mt-4 rounded-lg bg-slate-950 px-3 py-2 text-[11px] font-bold text-white disabled:bg-slate-300 lg:col-span-1"
              >
                Save region
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">Supported regions</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
                  <tr><th className="py-2">Country</th><th>Currency</th><th>Purchase</th><th>Redeem</th><th>Restriction</th></tr>
                </thead>
                <tbody>
                  {(config?.regions ?? []).map((r) => (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="py-2 font-bold text-slate-900">{r.country_name} <span className="font-normal text-slate-500">({r.country_code})</span></td>
                      <td>{r.currency}</td>
                      <td>
                        <button type="button" onClick={() => void act(() => api('/regions', { method: 'POST', body: JSON.stringify({ countryCode: r.country_code, countryName: r.country_name, region: r.region, currency: r.currency, purchaseEnabled: !r.purchase_enabled, redemptionEnabled: r.redemption_enabled, isActive: r.is_active, restrictionNote: r.restriction_note }) }), 'Region updated')} className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${r.purchase_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>
                          {r.purchase_enabled ? 'enabled' : 'disabled'}
                        </button>
                      </td>
                      <td>
                        <button type="button" onClick={() => void act(() => api('/regions', { method: 'POST', body: JSON.stringify({ countryCode: r.country_code, countryName: r.country_name, region: r.region, currency: r.currency, purchaseEnabled: r.purchase_enabled, redemptionEnabled: !r.redemption_enabled, isActive: r.is_active, restrictionNote: r.restriction_note }) }), 'Region updated')} className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${r.redemption_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                          {r.redemption_enabled ? 'enabled' : 'disabled'}
                        </button>
                      </td>
                      <td className="max-w-[240px] text-slate-500">{r.restriction_note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === 'fx' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Cross-currency policy</h2>
          <p className="mt-1 text-[11px] leading-5 text-slate-600">
            A card is redeemable in its issuing currency only. Enabling a pair here allows redemption of that pair into the wallet at
            the configured market rate plus markup, using a rate no older than the maximum age. Nothing is converted implicitly.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-[10px] font-bold text-slate-700">From
              <input value={fx.fromCurrency} maxLength={3} onChange={(e) => setFx({ ...fx, fromCurrency: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="text-[10px] font-bold text-slate-700">To
              <input value={fx.toCurrency} maxLength={3} onChange={(e) => setFx({ ...fx, toCurrency: e.target.value.toUpperCase() })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="text-[10px] font-bold text-slate-700">Markup (bps)
              <input value={fx.markupBps} onChange={(e) => setFx({ ...fx, markupBps: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="mt-5 flex items-center gap-2 text-[10px] font-bold text-slate-700">
              <input type="checkbox" checked={fx.isEnabled} onChange={(e) => setFx({ ...fx, isEnabled: e.target.checked })} /> Enabled
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => api('/fx-policies', { method: 'POST', body: JSON.stringify({ fromCurrency: fx.fromCurrency, toCurrency: fx.toCurrency, isEnabled: fx.isEnabled, markupBps: Number(fx.markupBps) }) }), 'Currency policy saved')}
              className="mt-4 rounded-lg bg-slate-950 px-3 py-2 text-[11px] font-bold text-white disabled:bg-slate-300"
            >
              Save policy
            </button>
          </div>
          <div className="mt-4 space-y-2">
            {(config?.fx_policies ?? []).length === 0 && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-[11px] text-slate-500">No cross-currency pairs are enabled. Cards can only be redeemed in their issuing currency.</p>}
            {(config?.fx_policies ?? []).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-[11px]">
                <span className="font-bold text-slate-900">{p.from_currency} → {p.to_currency}</span>
                <span className="text-slate-600">markup {p.markup_bps} bps · max rate age {p.max_rate_age_hours}h</span>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${p.is_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{p.is_enabled ? 'enabled' : 'disabled'}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'orders' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-slate-900">Gift card orders</h2>
            <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-700">Refresh</button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
                <tr><th className="py-2">Order</th><th>Buyer</th><th>Value</th><th>Region</th><th>Card</th><th>Status</th><th>Recipient</th></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.purchase_id} className="border-t border-slate-100">
                    <td className="py-2 font-bold text-slate-900">{o.order_number ?? '—'}<span className="block text-[9px] font-normal text-slate-500">{o.paid_at ? new Date(o.paid_at).toLocaleString() : 'unpaid'}</span></td>
                    <td>{o.buyer?.email ?? '—'}</td>
                    <td>{formatValue(o.face_value, o.currency)}</td>
                    <td>{o.region_code}</td>
                    <td className="font-mono text-[10px]">{o.serial ?? '—'}</td>
                    <td><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-700">{o.card_status ?? o.status}</span></td>
                    <td className="text-slate-500">{o.recipient_email ?? '—'}</td>
                  </tr>
                ))}
                {orders.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">No gift card orders yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === 'cards' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Issued cards</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search serial or code" className="rounded-lg border border-slate-300 px-3 py-1.5 text-[11px]" />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]">
              <option value="">All statuses</option>
              {['ACTIVE', 'REDEEMED', 'EXPIRED', 'SUSPENDED', 'REVOKED', 'UNACTIVATED'].map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input value={currencyFilter} maxLength={3} onChange={(e) => setCurrencyFilter(e.target.value.toUpperCase())} placeholder="Currency" className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            <button type="button" onClick={() => void loadCards()} className="rounded-lg bg-slate-950 px-3 py-1.5 text-[10px] font-bold text-white">Search</button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
                <tr><th className="py-2">Serial</th><th>Value</th><th>Status</th><th>Region</th><th>Expiry</th><th>Controls</th></tr>
              </thead>
              <tbody>
                {cards.map((c) => (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="py-2 font-mono text-[10px] font-bold text-slate-900">{c.card_number ?? c.id}</td>
                    <td>{formatValue(Number(c.amount), c.currency)}</td>
                    <td><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-700">{c.status}</span></td>
                    <td>{c.region_code ?? '—'}</td>
                    <td className="text-slate-500">{c.expires_at ? new Date(c.expires_at).toLocaleDateString() : 'none'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {c.status === 'SUSPENDED'
                          ? <button type="button" onClick={() => void act(() => api(`/cards/${c.id}/unsuspend`, { method: 'POST' }), 'Card unsuspended')} className="rounded border border-slate-300 px-1.5 py-0.5 text-[9px] font-bold">Unsuspend</button>
                          : <button type="button" onClick={() => void act(() => api(`/cards/${c.id}/suspend`, { method: 'POST', body: JSON.stringify({ reason: 'admin console' }) }), 'Card suspended')} className="rounded border border-slate-300 px-1.5 py-0.5 text-[9px] font-bold">Suspend</button>}
                        <button type="button" onClick={() => void act(() => api(`/cards/${c.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: 'admin console' }) }), 'Card cancelled')} className="rounded border border-rose-300 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">Cancel</button>
                        <button
                          type="button"
                          onClick={() => void act(async () => {
                            const data = await api<{ code: string; pin: string | null }>(`/cards/${c.id}/reveal`, { method: 'POST', body: JSON.stringify({}) });
                            setRevealed({ cardId: c.id, code: data.code, pin: data.pin });
                          }, 'Credentials revealed (audited)')}
                          className="rounded border border-slate-300 px-1.5 py-0.5 text-[9px] font-bold"
                        >
                          Reveal
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {cards.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-slate-500">Search to list issued cards.</td></tr>}
              </tbody>
            </table>
          </div>
          {revealed && (
            <div className="mt-3 rounded-xl bg-slate-950 p-4 text-white">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">Card {revealed.cardId} code</p>
              <p className="mt-1 break-all font-mono text-sm font-bold tracking-[0.14em]">{revealed.code}</p>
              <p className="mt-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">PIN</p>
              <p className="font-mono text-sm font-bold tracking-[0.3em]">{revealed.pin ?? 'Not required'}</p>
              <button type="button" onClick={() => setRevealed(null)} className="mt-3 rounded-lg bg-white/15 px-3 py-1.5 text-[10px] font-bold">Hide</button>
              <p className="mt-2 text-[9px] text-slate-400">This reveal is written to the card’s lifecycle audit trail.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
