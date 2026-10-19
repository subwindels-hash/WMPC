import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { syncPlatformDomPreferences } from '@/lib/platformTranslations';
import {
  detectBrowserLocale,
  detectCurrency,
  detectLanguage,
  detectLocale,
  normalizeLanguageTag,
  regionFromTag,
  PLATFORM_CURRENCY,
  SUPPORTED_CURRENCY_CODES,
  SUPPORTED_LANGUAGE_CODES,
} from '@/lib/localeDetection';
import {
  applyDetectedPreferences,
  hasSavedCurrency,
  hasSavedLanguage,
  loadCurrency,
  loadLanguage,
  saveCurrency,
  saveLanguage,
} from '@/components/sourcing-home/preferences';

/**
 * A shopper's first visit should already be in their language and currency.
 * These tests pin the mapping rules (browser tags → WMPC's supported lists)
 * and the rule that matters most: a manual choice is never overwritten.
 */

describe('language detection', () => {
  it('matches the base subtag against the languages the storefront ships', () => {
    expect(detectLanguage(['fr-CA', 'en-US'])).toBe('fr');
    expect(detectLanguage(['pt-BR'])).toBe('pt');
    expect(detectLanguage(['zh-TW'])).toBe('zh');
    expect(detectLanguage(['de-AT'])).toBe('de');
    expect(detectLanguage(['sw-KE'])).toBe('sw');
    expect(detectLanguage(['ha-NG'])).toBe('ha');
    expect(detectLanguage(['pcm-NG'])).toBe('pcm');
  });

  it('takes the first supported language in the user order of preference', () => {
    expect(detectLanguage(['xx-YY', 'ig-NG', 'fr-FR'])).toBe('ig');
  });

  it('falls back to English when nothing is supported', () => {
    expect(detectLanguage([])).toBe('en');
    expect(detectLanguage(['tl-PH'])).toBe('en');
    expect(detectLanguage([null, undefined, ''])).toBe('en');
  });

  it('normalises legacy and script-style tags', () => {
    expect(normalizeLanguageTag('iw-IL')).toBe('he');
    expect(normalizeLanguageTag('in-ID')).toBe('id');
    expect(normalizeLanguageTag('zh-Hans-CN')).toBe('zh');
    expect(normalizeLanguageTag('FR')).toBe('fr');
  });

  it('only returns codes the selector can render', () => {
    for (const tag of ['fr', 'es', 'de', 'ar', 'zh', 'yo', 'ig', 'sw', 'am', 'af']) {
      expect(SUPPORTED_LANGUAGE_CODES).toContain(detectLanguage([tag]));
    }
  });
});

describe('currency detection', () => {
  it('maps the region subtag to the local currency', () => {
    expect(detectCurrency(['en-NG'], null)).toBe('NGN');
    expect(detectCurrency(['en-US'], null)).toBe('USD');
    expect(detectCurrency(['en-GB'], null)).toBe('GBP');
    expect(detectCurrency(['fr-FR'], null)).toBe('EUR');
    expect(detectCurrency(['de-DE'], null)).toBe('EUR');
    expect(detectCurrency(['sw-KE'], null)).toBe('KES');
    expect(detectCurrency(['ar-EG'], null)).toBe('EGP');
    expect(detectCurrency(['ar-AE'], null)).toBe('AED');
    expect(detectCurrency(['pt-BR'], null)).toBe('BRL');
    expect(detectCurrency(['ja-JP'], null)).toBe('JPY');
    expect(detectCurrency(['ha-NG'], null)).toBe('NGN');
  });

  it('skips tags without a region and keeps scanning', () => {
    expect(detectCurrency(['fr', 'en-KE'], null)).toBe('KES');
  });

  it('falls back to the time zone when no region is reported', () => {
    expect(detectCurrency([], 'Africa/Lagos')).toBe('NGN');
    expect(detectCurrency(['en'], 'Europe/Berlin')).toBe('EUR');
    expect(detectCurrency(['en'], 'America/Los_Angeles')).toBe('USD');
    expect(detectCurrency(['en'], 'Australia/Sydney')).toBe('AUD');
    expect(detectCurrency(['en'], 'Asia/Kolkata')).toBe('INR');
  });

  it('falls back to the platform base currency only as a last resort', () => {
    expect(detectCurrency([], undefined)).toBe(PLATFORM_CURRENCY);
    expect(detectCurrency(['tl-PH'], 'Antarctica/Troll')).toBe(PLATFORM_CURRENCY);
  });

  it('only returns currencies the storefront can display', () => {
    for (const tag of ['en-NG', 'en-US', 'fr-FR', 'ja-JP', 'ar-SA', 'en-AU']) {
      expect(SUPPORTED_CURRENCY_CODES).toContain(detectCurrency([tag], null));
    }
  });

  it('reads region out of multi-subtag BCP-47 tags', () => {
    expect(regionFromTag('zh-Hans-CN')).toBe('CN');
    expect(regionFromTag('en_US')).toBe('US');
    expect(regionFromTag('fr')).toBe('');
  });
});

describe('detectLocale', () => {
  it('reports which values were actually inferred', () => {
    expect(detectLocale({ languages: ['fr-SN'], timeZone: 'Africa/Dakar' })).toEqual({
      language: 'fr',
      currency: 'XOF',
      languageDetected: true,
      currencyDetected: true,
    });
    expect(detectLocale({ languages: ['en'], timeZone: 'UTC' })).toEqual({
      language: 'en',
      currency: 'NGN',
      languageDetected: false,
      currencyDetected: false,
    });
  });

  it('accepts a single preferred language when no list is available', () => {
    expect(detectLocale({ language: 'sw-TZ', timeZone: null }).currency).toBe('TZS');
  });

  it('reads the live browser signals without throwing', () => {
    const detected = detectBrowserLocale();
    expect(SUPPORTED_LANGUAGE_CODES).toContain(detected.language);
    expect(SUPPORTED_CURRENCY_CODES).toContain(detected.currency);
  });
});

describe('applyDetectedPreferences', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adopts the detected language and currency on a first visit', () => {
    const applied = applyDetectedPreferences();
    expect(applied.languageApplied).toBe(true);
    expect(applied.currencyApplied).toBe(true);
    expect(hasSavedLanguage()).toBe(true);
    expect(hasSavedCurrency()).toBe(true);
    expect(loadLanguage()).toBe(applied.language);
    expect(loadCurrency()).toBe(applied.currency);
  });

  it('never overwrites a manual choice', () => {
    saveLanguage('yo');
    saveCurrency('GBP');
    const applied = applyDetectedPreferences();
    expect(applied.languageApplied).toBe(false);
    expect(applied.currencyApplied).toBe(false);
    expect(loadLanguage()).toBe('yo');
    expect(loadCurrency()).toBe('GBP');
  });

  it('replaces both when asked to use device settings', () => {
    saveLanguage('yo');
    saveCurrency('GBP');
    const applied = applyDetectedPreferences({ force: true });
    expect(applied.languageApplied).toBe(true);
    expect(applied.currencyApplied).toBe(true);
    expect(loadLanguage()).toBe(applied.language);
    expect(loadCurrency()).toBe(applied.currency);
  });
});

describe('first visit end to end', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders copy in the detected language and prices in the detected currency', () => {
    window.localStorage.clear();
    Object.defineProperty(window.navigator, 'languages', { value: ['fr-FR'], configurable: true });
    Object.defineProperty(window.navigator, 'language', { value: 'fr-FR', configurable: true });

    const applied = applyDetectedPreferences();
    expect(applied.language).toBe('fr');
    expect(applied.currency).toBe('EUR');

    document.body.innerHTML = '<h2>Fast Delivery</h2>';
    syncPlatformDomPreferences(document.body);
    expect(document.querySelector('h2')?.textContent).toBe('Livraison rapide');
  });
});
