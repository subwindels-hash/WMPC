'use client';

import useDetectedCountry from '@/hooks/useDetectedCountry';
import { countryName } from '@/lib/countryDetection';
import CountryFlag from '@/components/ui/CountryFlag';

/** Detected visitor market plus an explicit global-marketplace position. */
export default function GlobalMarketLabel({ className = '' }: { className?: string }) {
  const country = useDetectedCountry();
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`.trim()}>
      <CountryFlag code={country} className="h-3 w-4 rounded-[1px] ring-1 ring-white/20" />
      <span>{country ? `${countryName(country)} · Global` : 'Global marketplace'}</span>
    </span>
  );
}
