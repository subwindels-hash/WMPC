'use client';

import { useEffect, useState } from 'react';
import { detectBrowserCountry, PLATFORM_COUNTRY } from '@/lib/countryDetection';

/**
 * The visitor's detected country (ISO 3166-1 alpha-2) for flag display.
 *
 * SSR renders the platform base country (Nigeria) and the browser detection
 * runs after hydration, so server and client markup never mismatch; the flag
 * swaps in immediately on the client, the same pattern localeDetection uses
 * for language/currency adoption.
 */
export default function useDetectedCountry(): string {
  const [country, setCountry] = useState(PLATFORM_COUNTRY);
  useEffect(() => {
    setCountry(detectBrowserCountry());
  }, []);
  return country;
}
