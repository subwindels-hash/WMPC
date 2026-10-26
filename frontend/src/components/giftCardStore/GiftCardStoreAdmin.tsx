'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { FALLBACK_THEMES, findTheme, formatValue, toMinorUnits, type StoreTheme } from '@/components/giftCardStore/storeTheme';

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

/** How a denomination's face value came to exist. */
type Derivation = {
  derivation: 'FX_DERIVED' | 'ADMIN_FIXED' | 'LEGACY_SEED';
  base_currency: string | null;
  base_face_value: string | null;
  tier_index: number | null;
  fx_rate: string | null;
  fx_provider: string | null;
  fx_source: string | null;
  fx_retrieved_at: string | null;
  fx_derived_at: string | null;
  note: string;
};

type Denomination = {
  id: number;
  currency: string;
  face_value: number;
  /** Exact decimal string of the stored face value — use this, not the float. */
  face_value_exact: string;
  region_code: string;
  theme_key: string;
  alternate_theme_keys: string[];
  label: string | null;
  is_active: boolean;
  sort_order: number;
  provenance: Derivation;
  /** What customers may actually be offered for this denomination right now. */
  finishes?: {
    default_key: string;
    default: StoreTheme;
    alternatives: StoreTheme[];
    customer_selectable: boolean;
    selectable_keys: string[];
    unavailable_keys: string[];
  };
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

type FxPolicy = {
  id: number;
  from_currency: string;
  to_currency: string;
  is_enabled: boolean;
  markup_bps: number;
  max_rate_age_hours: number;
  /** May this pair be used to SHOW a converted value? (default true) */
  allow_display: boolean;
  /** May this pair be used to CHARGE a converted amount? (default false) */
  allow_purchase: boolean;
};

/** Platform-wide gift-card FX configuration (`giftcard.fx` setting). */
type FxConfig = {
  baseCurrency: string;
  provider: string | null;
  cacheTtlMinutes: number;
  maxRateAgeMinutes: number;
  autoRefresh: boolean;
  conversionMarkupBps: number;
  platformFeeBps: number;
  ladderRetailStep: Record<string, string>;
  ladderRefreshThresholdBps: number;
};

/** The live rate for one currency and the ladder it derives right now. */
type FxRateRow = {
  currency: string;
  base_currency: string;
  rate: string | null;
  provider: string | null;
  source: string | null;
  retrieved_at: string | null;
  age_minutes: number | null;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  derived_ladder: string[];
};

type FxConsole = {
  config: FxConfig;
  fees: { baseCurrency: string; platformFeeBps: number; conversionMarkupBps: number };
  unavailable_currencies: string[];
  rates: FxRateRow[];
};

/** Result of a ladder refresh (dry run or applied). */
type LadderCurrencyRefresh = {
  currency: string;
  status: 'UP_TO_DATE' | 'REFRESHED' | 'WOULD_REFRESH' | 'UNAVAILABLE' | 'RETIRED' | 'WOULD_RETIRE' | 'ADMIN_FIXED';
  rate: string | null;
  provider: string | null;
  source: string | null;
  retrieved_at: string | null;
  /** What the canonical ladder converts to at the current rate. */
  expected: string[];
  /** What is on sale right now. */
  current: string[];
  /** Largest per-tier deviation between the two, in basis points. */
  max_deviation_bps: number | null;
  threshold_bps: number;
  created: Array<{ id: number | null; face_value: string; base_face_value: string; tier_index: number }>;
  superseded: Array<{ id: number; face_value: string; replaced_by: string }>;
  /** Pre-provenance values taken off sale because no audited rate can replace them. */
  retired: Array<{ id: number; face_value: string }>;
  note: string;
};

type LadderRefreshReport = {
  base_currency: string;
  threshold_bps: number;
  dry_run: boolean;
  refreshed_at: string;
  currencies: LadderCurrencyRefresh[];
};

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
  const [config, setConfig] = useState<{
    products: Array<{ id: number; code: string; name: string; is_active: boolean }>;
    regions: Region[];
    denominations: Denomination[];
    fx_policies: FxPolicy[];
    themes: StoreTheme[];
    defaults: { base_currency: string; usd_denominations: string[]; tier_themes: string[] };
    /** Finish availability + whether customers may choose an alternative. */
    design?: {
      config: { unavailableThemes: string[]; customerFinishChoice: boolean };
      available: string[];
      unavailable: string[];
      tier_themes: string[];
      note: string;
    };
    fx: FxConsole;
  } | null>(null);
  // Draft of the finish-availability form, seeded from the server once.
  const [designDraft, setDesignDraft] = useState<{ unavailableThemes: string[]; customerFinishChoice: boolean }>({
    unavailableThemes: [],
    customerFinishChoice: true,
  });
  const [designLoaded, setDesignLoaded] = useState(false);
  const [ladderReport, setLadderReport] = useState<LadderRefreshReport | null>(null);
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
  // fx policy form
  const [fx, setFx] = useState({
    fromCurrency: 'NGN',
    toCurrency: 'USD',
    isEnabled: false,
    markupBps: '150',
    maxRateAgeHours: '24',
    allowDisplay: true,
    allowPurchase: false,
  });
  // platform fx configuration form (mirrors config.fx.config once loaded)
  const [fxConfig, setFxConfig] = useState({
    provider: '',
    cacheTtlMinutes: '15',
    maxRateAgeMinutes: '1440',
    conversionMarkupBps: '0',
    platformFeeBps: '0',
    ladderRefreshThresholdBps: '200',
    autoRefresh: true,
  });
  const [fxConfigLoaded, setFxConfigLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const [cfg, orderRows] = await Promise.all([api<typeof config>('/catalogue'), api<OrderRow[]>('/orders')]);
      setConfig(cfg);
      setOrders(orderRows ?? []);
      // Seed the platform FX form once, so an admin edit starts from the truth.
      if (cfg?.fx?.config && !fxConfigLoaded) {
        setFxConfig({
          provider: cfg.fx.config.provider ?? '',
          cacheTtlMinutes: String(cfg.fx.config.cacheTtlMinutes),
          maxRateAgeMinutes: String(cfg.fx.config.maxRateAgeMinutes),
          conversionMarkupBps: String(cfg.fx.config.conversionMarkupBps),
          platformFeeBps: String(cfg.fx.config.platformFeeBps),
          ladderRefreshThresholdBps: String(cfg.fx.config.ladderRefreshThresholdBps),
          autoRefresh: cfg.fx.config.autoRefresh,
        });
        setFxConfigLoaded(true);
      }
      // Seed the finish form once, so an administrator edits the live truth.
      if (cfg?.design?.config && !designLoaded) {
        setDesignDraft({
          unavailableThemes: [...cfg.design.config.unavailableThemes],
          customerFinishChoice: cfg.design.config.customerFinishChoice,
        });
        setDesignLoaded(true);
      }
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [fxConfigLoaded, designLoaded]);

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

  /** What is on sale right now for a currency, in exact decimal strings. */
  const onSaleLadder = useCallback((code: string) => (config?.denominations ?? [])
    .filter((d) => d.currency === code && d.is_active && d.region_code === 'GLOBAL')
    .sort((a, b) => {
      const bySort = a.sort_order - b.sort_order;
      if (bySort !== 0) return bySort;
      const left = toMinorUnits(a.face_value_exact ?? a.face_value, a.currency);
      const right = toMinorUnits(b.face_value_exact ?? b.face_value, b.currency);
      return left < right ? -1 : left > right ? 1 : 0;
    })
    .map((d) => d.face_value_exact ?? String(d.face_value)), [config]);

  /** Drift between the on-sale ladder and what the current rate derives, in bps. */
  const driftBps = (next: string, current: string | undefined, code: string): number | null => {
    if (!current) return null;
    const a = toMinorUnits(next, code);
    const b = toMinorUnits(current, code);
    if (b === BigInt(0)) return null;
    const diff = a > b ? a - b : b - a;
    return Number((diff * BigInt(10000)) / b);
  };

  /** Preview (dry run) or apply a ladder re-derivation from the current rates. */
  const runLadderRefresh = async (dryRun: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const report = await api<LadderRefreshReport>('/denominations/refresh', { method: 'POST', body: JSON.stringify({ dryRun }) });
      setLadderReport(report);
      const changing = report.currencies.filter((c) => c.status === 'WOULD_REFRESH' || c.status === 'REFRESHED');
      const retiring = report.currencies.filter((c) => c.status === 'WOULD_RETIRE' || c.status === 'RETIRED');
      setNotice(dryRun
        ? `Preview ready — ${changing.length} of ${report.currencies.length} ladder(s) would change at the ${report.threshold_bps} bps threshold${retiring.length ? `, ${retiring.length} pre-provenance ladder(s) would come off sale for want of an audited rate` : ''}.`
        : `Applied — ${changing.length} ladder(s) re-derived from the current rates${retiring.length ? `, ${retiring.length} pre-provenance ladder(s) taken off sale (no audited rate to derive them from)` : ''}. Previous denominations were superseded, never edited.`);
      setTimeout(() => setNotice(null), 8000);
      if (!dryRun) await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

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
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Premium finishes</h2>
                <p className="mt-1 max-w-3xl text-[11px] leading-4 text-slate-600">
                  {config?.design?.note ?? 'Each denomination is issued in its own default finish; approved alternatives can be offered to customers.'}
                  {' '}Changes here apply to the live customer page immediately — no deployment needed.
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void act(() => api('/design', { method: 'PUT', body: JSON.stringify(designDraft) }), 'Finish availability updated')
                  .then(() => load())}
                className="rounded-lg bg-slate-950 px-3 py-2 text-[11px] font-bold text-white disabled:bg-slate-300"
              >
                Save finish settings
              </button>
            </div>

            <div className="mt-3 rounded-xl border border-slate-200 p-3">
              <label htmlFor="gift-card-customer-finish-choice" className="flex items-start gap-2 text-[11px] font-extrabold text-slate-900">
                <input
                  id="gift-card-customer-finish-choice"
                  type="checkbox"
                  checked={designDraft.customerFinishChoice}
                  onChange={(e) => setDesignDraft((prev) => ({ ...prev, customerFinishChoice: e.target.checked }))}
                  className="mt-0.5"
                />
                Let customers choose an approved alternative finish
              </label>
              <p className="mt-1 pl-6 text-[10px] leading-4 text-slate-600">
                When off, every denomination is sold in its configured default finish only. Approved alternatives stay configured but are not offered.
              </p>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {themes.map((t) => {
                const withdrawn = designDraft.unavailableThemes.includes(t.key);
                const inUseBy = (config?.denominations ?? []).filter((d) => d.theme_key === t.key).length;
                return (
                  <div key={t.key} className={`rounded-xl border p-2.5 ${withdrawn ? 'border-rose-200 bg-rose-50/60' : 'border-slate-200'}`}>
                    <div className="flex items-center gap-2">
                      <span className="h-6 w-10 shrink-0 rounded" style={{ backgroundImage: `linear-gradient(115deg, ${t.colors.gradient.join(', ')})` }} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] font-extrabold text-slate-900">{t.name}</p>
                        <p className="truncate text-[9px] text-slate-500">{t.key} · tier {t.tier}</p>
                      </div>
                    </div>
                    <p className="mt-1 text-[9px] leading-4 text-slate-600">{t.description}</p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className={`rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide ${withdrawn ? 'bg-rose-200 text-rose-900' : 'bg-emerald-100 text-emerald-800'}`}>
                        {withdrawn ? 'Withdrawn' : 'Available'}
                      </span>
                      <span className="text-[9px] text-slate-500">{inUseBy} default{inUseBy === 1 ? '' : 's'}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setDesignDraft((prev) => ({
                        ...prev,
                        unavailableThemes: withdrawn
                          ? prev.unavailableThemes.filter((k) => k !== t.key)
                          : [...prev.unavailableThemes, t.key],
                      }))}
                      className={`mt-2 w-full rounded border px-2 py-1 text-[9px] font-bold ${withdrawn ? 'border-emerald-300 text-emerald-800 hover:bg-emerald-50' : 'border-rose-300 text-rose-700 hover:bg-rose-50'}`}
                    >
                      {withdrawn ? 'Restore finish' : 'Withdraw finish'}
                    </button>
                    {withdrawn && inUseBy > 0 && (
                      <p className="mt-1 text-[9px] leading-4 text-rose-700">
                        {inUseBy} denomination{inUseBy === 1 ? '' : 's'} use this as their default — they will fall back to their tier finish until it is restored or re-assigned.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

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
                onClick={() => void act(() => api('/denominations', { method: 'POST', body: JSON.stringify({ currency: newDenom.currency, faceValue: newDenom.faceValue.trim(), regionCode: newDenom.regionCode || 'GLOBAL', themeKey: newDenom.themeKey }) }), 'Denomination created')}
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
                      <p className="mt-2 text-[11px] font-extrabold text-slate-900">{formatValue(d.face_value_exact ?? d.face_value, d.currency)} · {theme.name}</p>
                      <p className="text-[10px] text-slate-500">{d.region_code} · {d.is_active ? 'active' : 'disabled'}</p>
                      <p className="mt-1 text-[9px] leading-4 text-slate-500" title={d.provenance?.note ?? ''}>
                        <span className={`mr-1 rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wide ${
                          d.provenance?.derivation === 'FX_DERIVED' ? 'bg-sky-100 text-sky-800'
                            : d.provenance?.derivation === 'ADMIN_FIXED' ? 'bg-violet-100 text-violet-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}>{(d.provenance?.derivation ?? 'LEGACY_SEED').replace('_', ' ')}</span>
                        {d.provenance?.note ?? 'No rate provenance recorded.'}
                      </p>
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
                      {/* Approved alternatives for this denomination. */}
                      <div className="mt-2 border-t border-slate-100 pt-2">
                        <p className="text-[9px] font-black uppercase tracking-[0.12em] text-slate-500">Approved alternatives</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {themes.filter((t) => t.key !== d.theme_key).map((t) => {
                            const approved = (d.alternate_theme_keys ?? []).includes(t.key);
                            const offered = d.finishes?.alternatives.some((a) => a.key === t.key) ?? false;
                            return (
                              <button
                                key={t.key}
                                type="button"
                                disabled={busy}
                                aria-pressed={approved}
                                title={approved && !offered ? 'Approved but withdrawn from sale' : t.description}
                                onClick={() => void act(() => api(`/denominations/${d.id}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({
                                    alternateThemeKeys: approved
                                      ? (d.alternate_theme_keys ?? []).filter((k) => k !== t.key)
                                      : [...(d.alternate_theme_keys ?? []), t.key],
                                  }),
                                }), approved ? 'Alternative removed' : 'Alternative approved').then(() => load())}
                                className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${approved ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-600 hover:border-slate-500'}`}
                              >
                                {t.name}{approved && !offered ? ' (withdrawn)' : ''}
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-1 text-[9px] text-slate-500">
                          {d.finishes?.customer_selectable
                            ? `Customers may choose: ${d.finishes.selectable_keys.map((k) => findTheme(themes, k).name).join(', ')}`
                            : 'Customer choice is switched off — sold in the default finish only.'}
                        </p>
                      </div>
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
        <>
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
            <label className="text-[10px] font-bold text-slate-700">Max rate age (hours)
              <input value={fx.maxRateAgeHours} onChange={(e) => setFx({ ...fx, maxRateAgeHours: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <div className="mt-4 flex flex-col gap-1.5 text-[10px] font-bold text-slate-700">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={fx.isEnabled} onChange={(e) => setFx({ ...fx, isEnabled: e.target.checked })} /> Pair enabled
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={fx.allowDisplay} onChange={(e) => setFx({ ...fx, allowDisplay: e.target.checked })} /> Allow display conversion
              </label>
              <label className="flex items-center gap-2" title="Charging a converted amount is off by default: a card is sold in its own currency.">
                <input type="checkbox" checked={fx.allowPurchase} onChange={(e) => setFx({ ...fx, allowPurchase: e.target.checked })} /> Allow charging in target currency
              </label>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => api('/fx-policies', {
                method: 'POST',
                body: JSON.stringify({
                  fromCurrency: fx.fromCurrency,
                  toCurrency: fx.toCurrency,
                  isEnabled: fx.isEnabled,
                  markupBps: Number(fx.markupBps),
                  maxRateAgeHours: Number(fx.maxRateAgeHours),
                  allowDisplay: fx.allowDisplay,
                  allowPurchase: fx.allowPurchase,
                }),
              }), 'Currency policy saved')}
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
                <span className="text-slate-600">
                  markup {p.markup_bps} bps · max rate age {p.max_rate_age_hours}h ·
                  display {p.allow_display ? 'allowed' : 'blocked'} · charging in target {p.allow_purchase ? 'allowed' : 'blocked'}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${p.is_enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}>{p.is_enabled ? 'enabled' : 'disabled'}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ---------------- rates & derived ladders ---------------- */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Exchange rates &amp; denomination ladders</h2>
              <p className="mt-1 max-w-3xl text-[11px] leading-5 text-slate-600">
                Every ladder except {config?.defaults?.base_currency ?? 'USD'} is derived: the canonical{' '}
                {config?.defaults?.base_currency ?? 'USD'} ladder ({(config?.defaults?.usd_denominations ?? []).join(' · ')})
                converted at the rate below and rounded to that currency’s minor unit. Rates are refreshed from the configured
                provider on a schedule and cached for a bounded period; a ladder is re-priced only when the rate has drifted past
                the threshold. There is no hardcoded fallback rate — a currency without a fresh rate is unpublished rather than guessed.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void act(() => api('/fx/refresh', { method: 'POST', body: '{}' }), 'Rates refreshed from the provider')}
                className="rounded-lg border border-slate-300 px-3 py-2 text-[10px] font-bold text-slate-800 disabled:bg-slate-100"
              >
                Refresh rates now
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runLadderRefresh(true)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-[10px] font-bold text-slate-800 disabled:bg-slate-100"
              >
                Preview ladder refresh
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runLadderRefresh(false)}
                className="rounded-lg bg-slate-950 px-3 py-2 text-[10px] font-bold text-white disabled:bg-slate-300"
              >
                Apply ladder refresh
              </button>
            </div>
          </div>

          {/* platform configuration */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-[10px] font-bold text-slate-700">Rate provider code
              <input
                value={fxConfig.provider}
                placeholder="rest-api · wmpc-reference · open-er-api"
                onChange={(e) => setFxConfig({ ...fxConfig, provider: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]"
              />
            </label>
            <label className="text-[10px] font-bold text-slate-700">Rate cache (minutes)
              <input value={fxConfig.cacheTtlMinutes} onChange={(e) => setFxConfig({ ...fxConfig, cacheTtlMinutes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="text-[10px] font-bold text-slate-700">Max rate age (minutes)
              <input value={fxConfig.maxRateAgeMinutes} onChange={(e) => setFxConfig({ ...fxConfig, maxRateAgeMinutes: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="text-[10px] font-bold text-slate-700">Platform fee (bps of card value)
              <input value={fxConfig.platformFeeBps} onChange={(e) => setFxConfig({ ...fxConfig, platformFeeBps: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="text-[10px] font-bold text-slate-700">Conversion markup (bps)
              <input value={fxConfig.conversionMarkupBps} onChange={(e) => setFxConfig({ ...fxConfig, conversionMarkupBps: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="text-[10px] font-bold text-slate-700">Ladder refresh threshold (bps)
              <input value={fxConfig.ladderRefreshThresholdBps} onChange={(e) => setFxConfig({ ...fxConfig, ladderRefreshThresholdBps: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-[11px]" />
            </label>
            <label className="mt-5 flex items-center gap-2 text-[10px] font-bold text-slate-700">
              <input type="checkbox" checked={fxConfig.autoRefresh} onChange={(e) => setFxConfig({ ...fxConfig, autoRefresh: e.target.checked })} />
              Auto-refresh from the provider when a rate is missing or stale
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => void act(() => api('/fx', {
                method: 'PUT',
                body: JSON.stringify({
                  provider: fxConfig.provider.trim() || null,
                  cacheTtlMinutes: Number(fxConfig.cacheTtlMinutes),
                  maxRateAgeMinutes: Number(fxConfig.maxRateAgeMinutes),
                  conversionMarkupBps: Number(fxConfig.conversionMarkupBps),
                  platformFeeBps: Number(fxConfig.platformFeeBps),
                  ladderRefreshThresholdBps: Number(fxConfig.ladderRefreshThresholdBps),
                  autoRefresh: fxConfig.autoRefresh,
                }),
              }), 'FX configuration saved')}
              className="mt-4 rounded-lg bg-slate-950 px-3 py-2 text-[10px] font-bold text-white disabled:bg-slate-300"
            >
              Save FX configuration
            </button>
          </div>

          {/* live rates vs what is on sale */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="text-[9px] uppercase tracking-[0.14em] text-slate-500">
                <tr>
                  <th className="py-2">Currency</th>
                  <th>Rate per {config?.fx?.config.baseCurrency ?? 'USD'}</th>
                  <th>Provider / source</th>
                  <th>Retrieved</th>
                  <th>Age</th>
                  <th>Status</th>
                  <th>On sale</th>
                  <th>Derived at this rate</th>
                  <th>Drift</th>
                </tr>
              </thead>
              <tbody>
                {(config?.fx?.rates ?? []).map((rate) => {
                  const onSale = onSaleLadder(rate.currency);
                  const drift = rate.derived_ladder.length && onSale.length
                    ? driftBps(rate.derived_ladder[0], onSale[0], rate.currency)
                    : null;
                  const threshold = config?.fx?.config.ladderRefreshThresholdBps ?? 200;
                  return (
                    <tr key={rate.currency} className="border-t border-slate-100 align-top">
                      <td className="py-2 font-bold text-slate-900">{rate.currency}</td>
                      <td className="font-mono text-[10px]">{rate.rate ?? '—'}</td>
                      <td className="text-[10px] text-slate-600">{rate.provider ?? '—'}<span className="block text-[9px] text-slate-400">{rate.source ?? ''}</span></td>
                      <td className="text-[10px] text-slate-600">{rate.retrieved_at ? new Date(rate.retrieved_at).toLocaleString() : '—'}</td>
                      <td className="text-[10px] text-slate-600">{rate.age_minutes === null ? '—' : `${rate.age_minutes}m`}</td>
                      <td>
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${rate.status === 'AVAILABLE' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                          {rate.status === 'AVAILABLE' ? 'fresh' : 'no fresh rate'}
                        </span>
                      </td>
                      <td className="font-mono text-[9px] leading-4 text-slate-600">{onSale.length ? onSale.join(' · ') : '— none published —'}</td>
                      <td className="font-mono text-[9px] leading-4 text-slate-600">{rate.derived_ladder.length ? rate.derived_ladder.join(' · ') : '—'}</td>
                      <td className="text-[10px]">
                        {drift === null ? '—' : (
                          <span className={`font-bold ${drift >= threshold ? 'text-amber-700' : 'text-slate-500'}`}>
                            {(drift / 100).toFixed(2)}%{drift >= threshold ? ' · above threshold' : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {(config?.fx?.rates ?? []).length === 0 && (
                  <tr><td colSpan={9} className="py-6 text-center text-slate-500">No rates have been published for the gift-card currencies yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {(config?.fx?.unavailable_currencies ?? []).length > 0 && (
            <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[10px] font-semibold leading-4 text-amber-800">
              No fresh rate for {(config?.fx?.unavailable_currencies ?? []).join(', ')} — those ladders are not published. WMPC never
              derives a card value from a hardcoded or stale rate.
            </p>
          )}

          {ladderReport && (
            <div className="mt-4 rounded-xl border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11px] font-extrabold text-slate-900">
                  {ladderReport.dry_run ? 'Ladder refresh preview' : 'Ladder refresh applied'} · threshold {ladderReport.threshold_bps} bps
                </h3>
                <button type="button" onClick={() => setLadderReport(null)} className="rounded border border-slate-300 px-2 py-1 text-[9px] font-bold text-slate-600">Close</button>
              </div>
              <div className="mt-2 space-y-2">
                {ladderReport.currencies.map((c) => (
                  <div key={c.currency} className="rounded-lg border border-slate-200 px-3 py-2 text-[10px]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{c.currency}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                        c.status === 'REFRESHED' ? 'bg-emerald-100 text-emerald-800'
                          : c.status === 'UP_TO_DATE' ? 'bg-slate-100 text-slate-600'
                            : c.status === 'UNAVAILABLE' || c.status === 'RETIRED' ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                      }`}>{c.status.replace(/_/g, ' ').toLowerCase()}</span>
                    </div>
                    <p className="mt-1 text-slate-600">
                      {c.rate ? `rate ${c.rate} per ${ladderReport.base_currency} (${c.provider ?? 'unknown'}${c.source ? ` · ${c.source}` : ''})` : 'no fresh rate'}
                      {c.max_deviation_bps !== null ? ` · drift ${(c.max_deviation_bps / 100).toFixed(2)}% vs the ${c.threshold_bps / 100}% threshold` : ''}
                    </p>
                    <p className="mt-0.5 text-slate-500">{c.note}</p>
                    <div className="mt-1 grid gap-1 font-mono text-[9px] text-slate-700 sm:grid-cols-2">
                      <span>on sale: {c.current.length ? c.current.join(' · ') : '—'}</span>
                      <span>derived: {c.expected.length ? c.expected.join(' · ') : '—'}</span>
                    </div>
                    {(c.created.length > 0 || c.superseded.length > 0 || c.retired.length > 0) && (
                      <p className="mt-1 text-[9px] text-slate-500">
                        {c.created.length} new denomination(s) inserted
                        {c.superseded.length ? ` · ${c.superseded.length} superseded (kept for audit, no longer on sale)` : ''}
                        {c.retired.length ? ` · ${c.retired.length} pre-provenance value(s) taken off sale: ${c.retired.map((r) => r.face_value).join(' · ')}` : ''}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
        </>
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
