'use client';

import { useCallback, useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';

/**
 * Super Admin → Currency & FX.
 *
 * Owns the multi-currency listing-pricing controls that are not part of a
 * provider credential card:
 *  - platform default currency (impact preview → audited confirm; historical
 *    financial records are never touched),
 *  - enabled listing currencies,
 *  - FX sync status / manual sync / stale-pair monitoring,
 *  - a conversion tester between any two currencies,
 *  - manual rate entry (source 'manual', fully attributed),
 *  - the FX sync audit trail.
 *
 * Provider + credentials + refresh policy live on the “FX rate provider”
 * integration card above (write-only vault credential). Converted listing
 * prices are display-only throughout — checkout and payments never read them.
 */

interface CurrencyOption { code: string; name?: string; symbol?: string }

interface PricingConfig {
  defaultCurrency: string;
  listingCurrencies: string[];
  provider: string;
  refreshMinutes: number;
  maxRateAgeMinutes: number;
}

interface Impact {
  currentDefault: string;
  requestedDefault: string;
  currentListings: number;
  conversionsToAppend: number;
  protectedRecords: string[];
  sample: Array<{ entityType: string; entityId: number; originalAmount: string; originalCurrency: string }>;
}

interface SyncRow {
  id: number;
  provider: string;
  status: string;
  base_currency: string;
  rates_updated: number;
  errors: unknown;
  triggered_by: string | null;
  started_at: string;
  finished_at: string;
}

interface Monitoring {
  provider: string;
  maxRateAgeMinutes: number;
  lastSync: SyncRow | null;
  recentFailures: SyncRow[];
  staleOrMissingPairs: Array<{ from: string; to: string; reason: 'MISSING' | 'STALE'; retrievedAt: string | null }>;
}

const ALL_CODES = ['NGN', 'USD', 'GBP', 'EUR', 'GHS', 'KES', 'ZAR', 'CAD', 'AUD', 'CHF', 'INR', 'AED', 'JPY', 'EGP', 'AED', 'XOF', 'XAF', 'MAD', 'TZS', 'UGX', 'RWF', 'ETB', 'SAR', 'CNY', 'BRL', 'TRY', 'SGD'];

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function toConfig(raw: unknown): PricingConfig | null {
  const cfg = raw as Partial<PricingConfig> | null | undefined;
  if (!cfg || typeof cfg !== 'object' || typeof cfg.defaultCurrency !== 'string' || !/^[A-Z]{3}$/.test(cfg.defaultCurrency)) {
    return null;
  }
  return {
    defaultCurrency: cfg.defaultCurrency,
    listingCurrencies: asStringArray(cfg.listingCurrencies).length
      ? asStringArray(cfg.listingCurrencies)
      : [cfg.defaultCurrency],
    provider: typeof cfg.provider === 'string' ? cfg.provider : 'wmpc-reference',
    refreshMinutes: Number(cfg.refreshMinutes) > 0 ? Number(cfg.refreshMinutes) : 360,
    maxRateAgeMinutes: Number(cfg.maxRateAgeMinutes) > 0 ? Number(cfg.maxRateAgeMinutes) : 1440,
  };
}

function toMonitoring(raw: unknown): Monitoring | null {
  const mon = raw as Partial<Monitoring> | null | undefined;
  if (!mon || typeof mon !== 'object' || typeof mon.provider !== 'string') return null;
  return {
    provider: mon.provider,
    maxRateAgeMinutes: Number(mon.maxRateAgeMinutes) > 0 ? Number(mon.maxRateAgeMinutes) : 1440,
    lastSync: (mon.lastSync as SyncRow | null) ?? null,
    recentFailures: Array.isArray(mon.recentFailures) ? (mon.recentFailures as SyncRow[]) : [],
    staleOrMissingPairs: Array.isArray(mon.staleOrMissingPairs) ? mon.staleOrMissingPairs : [],
  };
}

function errMessage(error: unknown): string {
  return (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message
    || (error instanceof Error ? error.message : 'Request failed');
}

export default function CurrencyFxPanel() {
  const [config, setConfig] = useState<PricingConfig | null>(null);
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([]);
  const [monitoring, setMonitoring] = useState<Monitoring | null>(null);
  const [audit, setAudit] = useState<SyncRow[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Default-currency change flow
  const [targetCurrency, setTargetCurrency] = useState('');
  const [impact, setImpact] = useState<Impact | null>(null);

  // Listing currencies editor
  const [enabledDraft, setEnabledDraft] = useState<string[]>([]);

  // Test conversion
  const [testAmount, setTestAmount] = useState('100');
  const [testFrom, setTestFrom] = useState('USD');
  const [testTo, setTestTo] = useState('NGN');
  const [testResult, setTestResult] = useState<null | { status: string; convertedAmount: string | null; convertedCurrency: string; exchangeRate: string | null; rateProvider: string | null; rateRetrievedAt: string | null }>(null);

  // Manual rate
  const [manualFrom, setManualFrom] = useState('USD');
  const [manualTo, setManualTo] = useState('NGN');
  const [manualRate, setManualRate] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [cfgRes, syncRes, auditRes] = await Promise.all([
        api.get('/currency/config'),
        api.get('/currency/sync'),
        api.get('/currency/audit?limit=10'),
      ]);
      const cfg = toConfig(cfgRes.data?.data);
      setConfig(cfg);
      if (cfg) {
        setEnabledDraft(cfg.listingCurrencies);
        setTargetCurrency(cfg.defaultCurrency);
      }
      setMonitoring(toMonitoring(syncRes.data?.data));
      setAudit(Array.isArray(auditRes.data?.data?.fxSyncs) ? (auditRes.data.data.fxSyncs as SyncRow[]) : []);
    } catch (cause) {
      setError(errMessage(cause));
    }
    try {
      const res = await api.get('/currency/listing-currencies');
      const list: CurrencyOption[] = res.data?.data?.currencies ?? [];
      if (Array.isArray(list) && list.length) setCurrencies(list);
    } catch {
      /* options fall back to ALL_CODES */
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const saveListingCurrencies = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await api.put('/currency/config', { listingCurrencies: enabledDraft });
      const cfg = toConfig(res.data?.data);
      if (cfg) {
        setConfig(cfg);
        setEnabledDraft(cfg.listingCurrencies);
      }
      setNotice('Enabled listing currencies saved. The default currency is always included.');
    } catch (cause) { setError(errMessage(cause)); }
    finally { setBusy(false); }
  };

  const previewDefaultChange = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await api.post('/currency/config/default-currency/preview', { currency: targetCurrency });
      setImpact(res.data?.data as Impact);
    } catch (cause) { setError(errMessage(cause)); }
    finally { setBusy(false); }
  };

  const confirmDefaultChange = async () => {
    if (!impact) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await api.post('/currency/config/default-currency/confirm', { currency: targetCurrency, confirm: true });
      const migration = res.data?.data?.migration;
      setNotice(`Default currency is now ${targetCurrency}. Listing conversions re-versioned: ${migration?.migrated ?? 0} converted, ${migration?.unavailable ?? 0} temporarily unavailable (kept at their original price). Orders, payments, wallets, ledgers, payouts, refunds and settlements were not modified.`);
      setImpact(null);
      await load();
    } catch (cause) { setError(errMessage(cause)); }
    finally { setBusy(false); }
  };

  const runSync = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await api.post('/currency/sync', {});
      const result = res.data?.data;
      setNotice(`Sync ${result?.status}: ${result?.ratesUpdated ?? 0} rates updated${result?.errors?.length ? ` — ${result.errors.join('; ')}` : ''}.`);
      await load();
    } catch (cause) { setError(errMessage(cause)); }
    finally { setBusy(false); }
  };

  const runTest = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const res = await api.post('/currency/test-conversion', { amount: testAmount, from: testFrom, to: testTo });
      setTestResult(res.data?.data);
    } catch (cause) { setError(errMessage(cause)); }
    finally { setBusy(false); }
  };

  const saveManualRate = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      await api.put('/currency/rates/manual', { from: manualFrom, to: manualTo, rate: manualRate });
      setNotice(`Manual rate saved: 1 ${manualFrom} = ${manualRate} ${manualTo} (source “manual”, attributed to you).`);
      setManualRate('');
      await load();
    } catch (cause) { setError(errMessage(cause)); }
    finally { setBusy(false); }
  };

  const codeOptions = currencies.length ? currencies.map((c) => c.code) : ALL_CODES;
  const symbolOf = (code: string) => currencies.find((c) => c.code === code)?.symbol ?? code;

  return (
    <Card title="Currency & multi-currency listing pricing" subtitle="Default currency, enabled listing currencies, FX sync and audit. Converted listing prices are display-only — checkout and payments never read them.">
      {error && <Alert variant="error" className="mb-3">{error}</Alert>}
      {notice && <Alert variant="success" className="mb-3">{notice}</Alert>}

      {config && (
        <div className="space-y-6">
          <section aria-label="Default currency">
            <h3 className="text-sm font-semibold">Platform default currency</h3>
            <p className="text-xs text-gray-500">Currently <strong>{config.defaultCurrency}</strong> ({symbolOf(config.defaultCurrency)}). Listing prices are auto-converted to this currency for comparison. Changing it re-versions listing conversions only — historical orders, payments, wallets, ledgers, payouts, refunds and settlements are never altered.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select aria-label="New default currency" className="rounded border px-2 py-1.5 text-sm" value={targetCurrency} onChange={(e) => { setTargetCurrency(e.target.value); setImpact(null); }}>
                {codeOptions.map((code) => <option key={code} value={code}>{code} — {symbolOf(code)}</option>)}
              </select>
              <Button variant="secondary" onClick={previewDefaultChange} disabled={busy || targetCurrency === config.defaultCurrency}>Preview impact</Button>
              {impact && (
                <Button onClick={confirmDefaultChange} disabled={busy}>Confirm change to {impact.requestedDefault}</Button>
              )}
            </div>
            {impact && (
              <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3 text-xs leading-5">
                <p><strong>Impact preview</strong> — {impact.currentDefault} → {impact.requestedDefault}:</p>
                <ul className="mt-1 list-disc pl-5">
                  <li>{impact.currentListings} current listing conversion(s); {impact.conversionsToAppend} would get a new audited version.</li>
                  <li>Protected (never modified): {impact.protectedRecords.join(', ')}.</li>
                  {impact.sample.slice(0, 5).map((row) => (
                    <li key={`${row.entityType}-${row.entityId}`}>{row.entityType} #{row.entityId}: original {row.originalAmount} {row.originalCurrency} stays exactly as the seller entered it.</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section aria-label="Listing currencies">
            <h3 className="text-sm font-semibold">Enabled listing currencies</h3>
            <p className="text-xs text-gray-500">Vendors can price in any enabled currency. Disabled currencies cannot be selected on listing forms.</p>
            <div className="mt-2 grid max-h-48 grid-cols-3 gap-1 overflow-y-auto rounded border p-2 sm:grid-cols-4 md:grid-cols-6">
              {[...new Set(ALL_CODES.concat(codeOptions))].sort().map((code) => (
                <label key={code} className="flex items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={enabledDraft.includes(code)}
                    onChange={(e) => setEnabledDraft((draft) => e.target.checked ? [...new Set([...draft, code])] : draft.filter((c) => c !== code))}
                  />
                  {code} ({symbolOf(code)})
                </label>
              ))}
            </div>
            <Button className="mt-2" onClick={saveListingCurrencies} disabled={busy || enabledDraft.length === 0}>Save listing currencies</Button>
          </section>

          <section aria-label="FX sync status">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Exchange-rate sync — {monitoring?.provider ?? config.provider}</h3>
              <Button variant="secondary" onClick={runSync} disabled={busy}>Sync now</Button>
            </div>
            <p className="text-xs text-gray-500">
              Max rate age {config.maxRateAgeMinutes} min · refresh every {config.refreshMinutes} min.
              {monitoring?.lastSync ? ` Last sync #${monitoring.lastSync.id} ${monitoring.lastSync.status} at ${new Date(monitoring.lastSync.finished_at).toLocaleString()} (${monitoring.lastSync.rates_updated} rates).` : ' No sync recorded yet.'}
            </p>
            {monitoring && monitoring.staleOrMissingPairs.length > 0 && (
              <div className="mt-2 rounded border border-amber-200 bg-amber-50 p-2 text-xs">
                <strong>Stale or missing pairs</strong> (conversions for these report “temporarily unavailable” — never an invented rate):
                <ul className="mt-1 list-disc pl-5">
                  {(monitoring.staleOrMissingPairs ?? []).map((pair) => (
                    <li key={`${pair.from}-${pair.to}`}>{pair.from} → {pair.to}: {pair.reason}{pair.retrievedAt ? ` (last retrieved ${new Date(pair.retrievedAt).toLocaleString()})` : ''}</li>
                  ))}
                </ul>
              </div>
            )}
            {monitoring && (monitoring.recentFailures?.length ?? 0) > 0 && (
              <div className="mt-2 rounded border border-red-200 bg-red-50 p-2 text-xs">
                <strong>Recent failed/partial syncs</strong>
                <ul className="mt-1 list-disc pl-5">
                  {(monitoring.recentFailures ?? []).map((row) => (
                    <li key={row.id}>#{row.id} {row.provider} {row.status} at {new Date(row.finished_at).toLocaleString()}: {Array.isArray(row.errors) ? (row.errors as string[]).join('; ') : '—'}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section aria-label="Test conversion" className="grid gap-2 sm:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold">Test a conversion</h3>
              <p className="text-xs text-gray-500">Uses the same server-side engine as listing conversion, with full rate provenance.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input aria-label="Test amount" type="number" min="0" step="0.01" className="w-24 rounded border px-2 py-1.5 text-sm" value={testAmount} onChange={(e) => setTestAmount(e.target.value)} />
                <select aria-label="Test from currency" className="rounded border px-2 py-1.5 text-sm" value={testFrom} onChange={(e) => setTestFrom(e.target.value)}>
                  {codeOptions.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
                <span className="text-xs">→</span>
                <select aria-label="Test to currency" className="rounded border px-2 py-1.5 text-sm" value={testTo} onChange={(e) => setTestTo(e.target.value)}>
                  {codeOptions.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
                <Button variant="secondary" onClick={runTest} disabled={busy}>Convert</Button>
              </div>
              {testResult && (
                <p className="mt-2 text-xs" role="status">
                  {testResult.status === 'UNAVAILABLE'
                    ? `Conversion temporarily unavailable — no sufficiently fresh rate for ${testFrom} → ${testTo}.`
                    : `${testAmount} ${testFrom} = ${testResult.convertedAmount} ${testResult.convertedCurrency} (rate ${testResult.exchangeRate} · ${testResult.rateProvider}${testResult.rateRetrievedAt ? ` · rate retrieved ${new Date(testResult.rateRetrievedAt).toLocaleString()}` : ''})`}
                </p>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold">Manual rate entry</h3>
              <p className="text-xs text-gray-500">Stored with source “manual” and your admin identity as provider. Use when no automatic provider is configured.</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select aria-label="Manual from currency" className="rounded border px-2 py-1.5 text-sm" value={manualFrom} onChange={(e) => setManualFrom(e.target.value)}>
                  {codeOptions.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
                <span className="text-xs">→</span>
                <select aria-label="Manual to currency" className="rounded border px-2 py-1.5 text-sm" value={manualTo} onChange={(e) => setManualTo(e.target.value)}>
                  {codeOptions.map((code) => <option key={code} value={code}>{code}</option>)}
                </select>
                <input aria-label="Manual rate" type="number" min="0" step="0.00000001" placeholder="Rate" className="w-28 rounded border px-2 py-1.5 text-sm" value={manualRate} onChange={(e) => setManualRate(e.target.value)} />
                <Button variant="secondary" onClick={saveManualRate} disabled={busy || !manualRate || manualFrom === manualTo}>Save rate</Button>
              </div>
            </div>
          </section>

          <section aria-label="FX audit">
            <h3 className="text-sm font-semibold">FX sync audit</h3>
            <div className="mt-2 overflow-x-auto rounded border">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b bg-gray-50 text-left">
                    <th className="p-2">#</th><th className="p-2">Provider</th><th className="p-2">Status</th><th className="p-2">Base</th><th className="p-2">Rates</th><th className="p-2">Triggered by</th><th className="p-2">Finished</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.length === 0 && <tr><td colSpan={7} className="p-3 text-center text-gray-500">No sync runs recorded yet.</td></tr>}
                  {audit.map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="p-2">{row.id}</td>
                      <td className="p-2">{row.provider}</td>
                      <td className="p-2"><span className={row.status === 'SUCCESS' ? 'text-green-700' : row.status === 'FAILED' ? 'text-red-700' : 'text-amber-700'}>{row.status}</span></td>
                      <td className="p-2">{row.base_currency}</td>
                      <td className="p-2">{row.rates_updated}</td>
                      <td className="p-2">{row.triggered_by ?? '—'}</td>
                      <td className="p-2">{new Date(row.finished_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {!config && !error && <p className="text-sm text-gray-500">Loading currency configuration…</p>}
    </Card>
  );
}
