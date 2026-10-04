'use client';

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import api from '@/lib/api';

// Customer Marketplace Experience §20 / §35 — customer settings.
// Currency and language come from platform configuration (never a
// hard-coded single currency); wallet auto-deduct drives the checkout
// payment plan server-side.

interface Preferences {
  currency: string;
  language: string;
  wallet_auto_deduct: boolean;
  location_sharing: boolean;
  marketing_opt_in: boolean;
}

interface Options {
  currencies: { code: string; symbol: string; label: string }[];
  languages: string[];
}

const LANGUAGE_LABEL: Record<string, string> = {
  en: 'English',
  fr: 'Français',
  yo: 'Yorùbá',
  ig: 'Igbo',
  ha: 'Hausa',
  ar: 'العربية',
  es: 'Español',
};

function SettingsScreen() {
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [options, setOptions] = useState<Options>({ currencies: [], languages: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const load = useCallback(async () => {
    try {
      const [preferenceResponse, optionResponse] = await Promise.all([
        api.get('/customer/preferences'),
        api.get('/customer/preferences/options'),
      ]);
      setPreferences(preferenceResponse.data.data);
      setOptions(optionResponse.data.data);
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'Could not load your settings');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const response = await api.put('/customer/preferences', patch);
      setPreferences(response.data.data);
      setSaved('Settings saved');
    } catch (e: any) {
      setError(e?.response?.data?.error?.message || 'Could not save your settings');
    } finally {
      setBusy(false);
    }
  }

  if (!preferences) {
    return (
      <div className="space-y-4" data-testid="settings-loading">
        <h1 className="text-3xl font-bold">Settings</h1>
        {error ? (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        ) : (
          <p className="text-sm text-gray-500">Loading your settings…</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="customer-settings">
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary-600">Your account</p>
        <h1 className="mt-1 text-3xl font-bold">Settings</h1>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {saved && <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">{saved}</div>}

      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold">Currency</h2>
        <p className="mt-1 text-sm text-gray-500">Prices across WMPC are displayed in this currency.</p>
        <select
          aria-label="Currency"
          value={preferences.currency}
          disabled={busy}
          onChange={(e) => void save({ currency: e.target.value })}
          className="mt-3 block w-full max-w-sm rounded-lg border px-3 py-2"
        >
          {options.currencies.map((currency) => (
            <option key={currency.code} value={currency.code}>
              {currency.symbol} {currency.code} — {currency.label}
            </option>
          ))}
        </select>
      </section>

      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold">Language</h2>
        <p className="mt-1 text-sm text-gray-500">More languages are added as they are enabled on the platform.</p>
        <select
          aria-label="Language"
          value={preferences.language}
          disabled={busy}
          onChange={(e) => void save({ language: e.target.value })}
          className="mt-3 block w-full max-w-sm rounded-lg border px-3 py-2"
        >
          {options.languages.map((language) => (
            <option key={language} value={language}>
              {LANGUAGE_LABEL[language] ?? language.toUpperCase()}
            </option>
          ))}
        </select>
      </section>

      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold">Payments</h2>
        <label className="mt-3 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Use my wallet balance automatically at checkout"
            checked={preferences.wallet_auto_deduct}
            disabled={busy}
            onChange={(e) => void save({ walletAutoDeduct: e.target.checked })}
            className="mt-1"
          />
          <span>
            <strong className="block">Use my wallet balance automatically at checkout</strong>
            <span className="text-gray-500">
              Your wallet is applied first and only the remaining amount goes to your payment method.
            </span>
          </span>
        </label>
      </section>

      <section className="rounded-xl border bg-white p-5">
        <h2 className="font-semibold">Privacy</h2>
        <label className="mt-3 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Use my location to show nearby vendors"
            checked={preferences.location_sharing}
            disabled={busy}
            onChange={(e) => void save({ locationSharing: e.target.checked })}
            className="mt-1"
          />
          <span>
            <strong className="block">Use my location to show nearby vendors</strong>
            <span className="text-gray-500">Only your city and state are used — never your exact position.</span>
          </span>
        </label>
        <label className="mt-4 flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            aria-label="Send me offers and promotions"
            checked={preferences.marketing_opt_in}
            disabled={busy}
            onChange={(e) => void save({ marketingOptIn: e.target.checked })}
            className="mt-1"
          />
          <span>
            <strong className="block">Send me offers and promotions</strong>
            <span className="text-gray-500">Order and payment notifications are always sent.</span>
          </span>
        </label>
      </section>

      <div>
        <Button type="button" onClick={() => void load()} isLoading={busy} variant="secondary">
          Refresh
        </Button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <SettingsScreen />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
