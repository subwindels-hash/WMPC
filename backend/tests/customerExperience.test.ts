import { describe, it, expect, afterEach } from 'vitest';
import {
  supportedCurrencies,
  supportedLanguages,
  assertSupportedCurrency,
  assertSupportedLanguage,
} from '../src/services/customerPreference.service.js';
import {
  newContactReference,
  contactPriority,
  CONTACT_CATEGORIES,
} from '../src/services/contact.service.js';

// Customer Marketplace Experience §35 (settings) and §36 (contact).

describe('customer settings: currency (§35)', () => {
  it('is not limited to a single currency', () => {
    const currencies = supportedCurrencies();
    expect(currencies.length).toBeGreaterThan(1);
    expect(currencies).toContain('NGN');
    expect(currencies).toContain('USD');
  });

  it('accepts a supported currency case-insensitively', () => {
    expect(assertSupportedCurrency('ngn')).toBe('NGN');
    expect(assertSupportedCurrency(' usd ')).toBe('USD');
  });

  it('rejects a currency the platform has not configured', () => {
    expect(() => assertSupportedCurrency('XYZ')).toThrow();
  });
});

describe('customer settings: language (§35)', () => {
  const original = process.env.WMPC_ENABLED_LOCALES;
  afterEach(() => {
    if (original === undefined) delete process.env.WMPC_ENABLED_LOCALES;
    else process.env.WMPC_ENABLED_LOCALES = original;
  });

  it('always offers English', () => {
    delete process.env.WMPC_ENABLED_LOCALES;
    expect(supportedLanguages()).toContain('en');
    expect(assertSupportedLanguage('EN')).toBe('en');
  });

  it('enables additional languages through configuration, without duplicates', () => {
    process.env.WMPC_ENABLED_LOCALES = 'fr, yo ,en';
    const languages = supportedLanguages();
    expect(languages).toEqual(['en', 'fr', 'yo']);
    expect(assertSupportedLanguage('fr')).toBe('fr');
  });

  it('rejects a language that is not enabled', () => {
    delete process.env.WMPC_ENABLED_LOCALES;
    expect(() => assertSupportedLanguage('de')).toThrow();
  });
});

describe('Contact WMPC (§36)', () => {
  it('issues a unique, quotable reference number', () => {
    const ref = newContactReference(new Date('2026-10-04T10:00:00Z'), 'a1b2c3');
    expect(ref).toBe('WMPC-C-20261004-A1B2C3');
    expect(newContactReference()).not.toBe(newContactReference());
  });

  it('prioritises money and order problems above general enquiries', () => {
    expect(contactPriority('PAYMENT')).toBe('HIGH');
    expect(contactPriority('ORDER')).toBe('MEDIUM');
    expect(contactPriority('TECHNICAL')).toBe('MEDIUM');
    expect(contactPriority('GENERAL')).toBe('LOW');
  });

  it('exposes the categories the form offers', () => {
    expect(CONTACT_CATEGORIES).toContain('ORDER');
    expect(CONTACT_CATEGORIES).toContain('PAYMENT');
  });
});
