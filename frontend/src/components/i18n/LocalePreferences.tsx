'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import MenuHeader from '@/components/layout/MenuHeader';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';
import {
  LANGUAGES,
  applyDetectedPreferences,
  isFollowingDevice,
  loadCurrency,
  loadLanguage,
  saveCurrency,
  saveLanguage,
} from '@/components/sourcing-home/preferences';
import { translateText } from '@/lib/platformTranslations';
import { MARKET_COUNTRIES, getMarketProfile } from '@/lib/marketLocalization';
import { detectMarketCountry, loadMarketCountry, selectMarketCountry } from '@/lib/marketPreferences';
import { useLocalization } from '@/components/localization/LocalizationProvider';
import { saveManualSelection } from '@/lib/displayCurrency/preferences';

/**
 * Always-available language + currency control.
 *
 * WMPC detects both on the first visit (`applyDetectedPreferences`), but a
 * shopper must be able to override either one from any page — public
 * storefront, vendor store, dashboard or checkout. This renders one compact
 * pill in the bottom-left corner on every route (mounted once in
 * `app/Providers`), with the two selectors inside and a "use device settings"
 * action that hands control back to auto-detection.
 *
 * The pill is offset above the mobile bottom navigation and hidden in print.
 * It opts out of the page-wide DOM translator (`data-no-translate`) because it
 * localises itself — that keeps the language names in their own language.
 */

export default function LocalePreferences() {
  const localization = useLocalization();
  const [country, setCountry] = useState('NG');
  const [language, setLanguage] = useState('en');
  const [currency, setCurrency] = useState('NGN');
  // The priced truth: whatever the localization provider resolved for this
  // visitor. The country/currency the shopper *sees* must be the ones their
  // prices were rendered in, never a second, legacy source.
  const displayCountry = localization.status === 'ready' ? localization.country : country;
  const displayCurrency = localization.status === 'ready' ? localization.currency : currency;
  const displaySymbol = localization.status === 'ready' ? localization.symbol : '';
  const countryLabel = getMarketProfile(displayCountry)?.name ?? localization.countryName ?? displayCountry;
  const [open, setOpen] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const sync = useCallback(() => {
    setCountry(loadMarketCountry());
    setLanguage(loadLanguage());
    setCurrency(loadCurrency());
    setAutoDetected(isFollowingDevice());
  }, []);

  useEffect(() => {
    sync();
    const onPrefs = () => sync();
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => window.removeEventListener('wmpc:prefs-changed', onPrefs);
  }, [sync]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useExclusiveMenu('locale-preferences', open, () => setOpen(false));

  const languageLabel = LANGUAGES.find((item) => item.code === language)?.label ?? 'English';

  return (
    <div ref={rootRef} data-no-translate className="fixed bottom-20 left-3 z-[60] print:hidden rtl:left-auto rtl:right-3 lg:bottom-4">
      <button
        type="button"
        data-testid="locale-preferences-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${translateText('Country', language)}: ${countryLabel}; ${translateText('Language and currency', language)}: ${languageLabel}, ${displayCurrency}`}
        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-[11px] font-bold text-slate-700 shadow-lg backdrop-blur transition hover:border-primary-300 hover:text-primary-700"
      >
        <span aria-hidden="true">🌐</span>
        <span>{displayCountry}</span>
        <span className="uppercase">{language}</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>{displaySymbol ? `${displaySymbol} ${displayCurrency}` : displayCurrency}</span>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          data-testid="locale-preferences-panel"
          aria-label={translateText('Language and currency', language)}
          className="absolute bottom-full left-0 mb-2 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-800 shadow-2xl rtl:left-auto rtl:right-0"
        >
          {/* Same header as every other menu: the lockup centred in the middle
              grid track and a close control in the right track. The label is
              the panel's own name, so a long translation truncates inside its
              track instead of moving the mark. */}
          <MenuHeader
            onClose={() => setOpen(false)}
            closeLabel={`${translateText('Close', language)} — ${translateText('Language and currency', language)}`}
            tone="light"
          />
          <div className="p-3">
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
            {translateText('Country', language)} / region
            <select data-testid="locale-preferences-country" value={displayCountry}
              onChange={(event) => {
                // Country and currency move together; the provider re-resolves
                // and re-prices the page from the persisted choice.
                const code = event.target.value;
                // Market defaults (country key + currency + language when no
                // manual language was chosen) persist quietly — the display
                // selection below is the single announcement for this change.
                selectMarketCountry(code, false);
                saveManualSelection({ country: code, currency: getMarketProfile(code)?.currency ?? null });
                sync();
              }}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800">
              {MARKET_COUNTRIES.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}
            </select>
          </label>
          {!getMarketProfile(country)?.currency && <p className="mt-1 text-[10px] text-slate-500">Local currency is not configured for this market.</p>}
          <label className="mt-3 block text-[10px] font-black uppercase tracking-wider text-slate-500">
            {translateText('Language', language)}
            <select
              data-testid="locale-preferences-language"
              value={language}
              onChange={(event) => {
                saveLanguage(event.target.value);
                sync();
              }}
              className="mt-1 block w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800"
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>

          <p className="mt-3 text-[10px] text-slate-500" data-testid="locale-preferences-currency">
            {translateText('Prices are shown in', language)} <strong>{displayCurrency}</strong>
            {displaySymbol ? ` (${displaySymbol})` : ''} — {translateText('the currency of the country you are shopping from', language)}.
          </p>

          <p className="mt-3 text-[10px] text-slate-500">Local currency display may be unavailable; the final charge is shown at checkout. Delivery and payment availability depend on your address.</p>
          <button
            type="button"
            data-testid="locale-preferences-device"
            onClick={() => {
              applyDetectedPreferences({ force: true });
              void detectMarketCountry(true).then(sync);
              // Drop the manual country/currency so the next request re-detects.
              localization.useAutomaticDetection();
              sync();
            }}
            className="mt-3 w-full rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 transition hover:bg-primary-50 hover:text-primary-700"
          >
            {translateText('Use automatic settings', language)}
          </button>
          {autoDetected && (
            <p className="mt-2 text-[10px] text-slate-400" role="status" data-testid="locale-preferences-status">
              {translateText('Using automatic settings', language)}
            </p>
          )}
          </div>
        </div>
      )}
    </div>
  );
}
