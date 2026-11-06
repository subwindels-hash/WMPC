/** Presentation profiles, not a statement that commerce is enabled in a market.
 * Settlement, tax, availability and delivery remain server-authoritative. */
import { REGISTRATION_COUNTRIES } from '@/lib/countries';

export interface MarketProfile {
  code: string;
  name: string;
  currency: string | null;
  language: string;
  languages: readonly string[];
  locale: string;
  regionLabel: string;
  postalLabel: string;
}

type ProfileOverrides = Omit<MarketProfile, 'code' | 'name'>;
const PROFILES: Record<string, ProfileOverrides> = {
  NG: { currency: 'NGN', language: 'en', languages: ['en', 'ha', 'yo', 'ig', 'pcm'], locale: 'en-NG', regionLabel: 'State', postalLabel: 'Postal code' },
  GB: { currency: 'GBP', language: 'en', languages: ['en'], locale: 'en-GB', regionLabel: 'County / region', postalLabel: 'Postcode' },
  US: { currency: 'USD', language: 'en', languages: ['en', 'es'], locale: 'en-US', regionLabel: 'State', postalLabel: 'ZIP code' },
  CA: { currency: 'CAD', language: 'en', languages: ['en', 'fr'], locale: 'en-CA', regionLabel: 'Province / territory', postalLabel: 'Postal code' },
  DE: { currency: 'EUR', language: 'de', languages: ['de', 'en'], locale: 'de-DE', regionLabel: 'State / region', postalLabel: 'Postcode' },
  FR: { currency: 'EUR', language: 'fr', languages: ['fr', 'en'], locale: 'fr-FR', regionLabel: 'Region', postalLabel: 'Postal code' },
  AE: { currency: 'AED', language: 'ar', languages: ['ar', 'en'], locale: 'ar-AE', regionLabel: 'Emirate', postalLabel: 'Postal code' },
  ZA: { currency: 'ZAR', language: 'en', languages: ['en', 'af', 'zu', 'xh'], locale: 'en-ZA', regionLabel: 'Province', postalLabel: 'Postal code' },
  IN: { currency: 'INR', language: 'hi', languages: ['hi', 'en', 'bn', 'ur'], locale: 'hi-IN', regionLabel: 'State / territory', postalLabel: 'PIN code' },
  AU: { currency: 'AUD', language: 'en', languages: ['en'], locale: 'en-AU', regionLabel: 'State / territory', postalLabel: 'Postcode' },
};

export function getMarketProfile(code: string): MarketProfile | null {
  const country = REGISTRATION_COUNTRIES.find(item => item.code === code.toUpperCase());
  if (!country) return null;
  const profile = PROFILES[country.code] ?? {
    currency: null, language: 'en', languages: ['en'], locale: `en-${country.code}`,
    regionLabel: 'State / region', postalLabel: 'Postal code',
  };
  return { code: country.code, name: country.name, ...profile };
}

export function formatMarketAmount(amount: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'symbol' }).format(amount);
}

export const MARKET_COUNTRIES = [...REGISTRATION_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name));
