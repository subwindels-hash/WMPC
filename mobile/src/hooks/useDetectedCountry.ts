/**
 * Detects the visitor's country (ISO 3166-1 alpha-2) for the flag pill.
 *
 * Mirrors the precedence of the web hook (`frontend/src/hooks/useDetectedCountry.ts`):
 *   1. explicit flag chosen from the footer picker (`prefs.countryCode`);
 *   2. the signed-in account's country (chosen at sign-up, delivered by
 *      /auth/login + /users/profile as `auth.user.countryCode`);
 *   3. on-device detection — preferred locale region subtags from
 *      expo-localization, then the IANA time zone (`lib/countryDetection`);
 *   4. the platform base country (Nigeria).
 *
 * The hook subscribes to the store so the flag updates live when the user
 * signs in/out or picks another country from the footer sheet.
 */

import { useEffect, useState } from "react";
import { useAppSelector } from "../store";
import {
  detectDeviceCountry,
  PLATFORM_COUNTRY,
} from "../lib/countryDetection";

function isCountryCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z]{2}$/.test(value.trim());
}

export default function useDetectedCountry(): string {
  const manualOverride = useAppSelector((s) => s.prefs.countryCode);
  const accountCountry = useAppSelector((s) => s.auth.user?.countryCode);
  // `auth.bootstrapped` is read so the hook re-resolves after the profile
  // fetch completes on cold start (countryCode arrives with bootstrapAuth).
  const bootstrapped = useAppSelector((s) => s.auth.bootstrapped);
  const [country, setCountry] = useState<string>(PLATFORM_COUNTRY);

  useEffect(() => {
    if (isCountryCode(manualOverride)) {
      setCountry(manualOverride.trim().toUpperCase());
      return;
    }
    if (isCountryCode(accountCountry)) {
      setCountry(accountCountry.trim().toUpperCase());
      return;
    }
    setCountry(detectDeviceCountry());
  }, [manualOverride, accountCountry, bootstrapped]);

  return country;
}
