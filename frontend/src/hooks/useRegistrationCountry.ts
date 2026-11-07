'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { detectBrowserCountry } from '@/lib/countryDetection';
import { REGISTRATION_COUNTRIES } from '@/lib/countries';

function supportedCountry(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return REGISTRATION_COUNTRIES.some((country) => country.code === code) ? code : null;
}

/** Suggest a country without ever overwriting a choice made on the form. */
export default function useRegistrationCountry() {
  const [countryCode, setCountryCode] = useState('');
  const manuallySelected = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const browserCountry = supportedCountry(detectBrowserCountry(''));
    if (browserCountry && !manuallySelected.current) setCountryCode(browserCountry);

    // The endpoint only trusts a geo header configured behind a trusted ingress.
    // If unavailable, retain the browser suggestion rather than guessing a country.
    fetch('/api/localization/country', { cache: 'no-store', signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        const geoCountry = supportedCountry(data?.country);
        if (!controller.signal.aborted && !manuallySelected.current && geoCountry) {
          setCountryCode(geoCountry);
        }
      })
      .catch(() => { /* Browser suggestion remains available offline. */ });

    return () => controller.abort();
  }, []);

  const chooseCountry = useCallback((country: string) => {
    manuallySelected.current = true;
    setCountryCode(country);
  }, []);

  return { countryCode, chooseCountry };
}
