'use client';

// ============================================================
// WMPC — Meta Pixel: marketing-measurement consent on this device
//
// Same device-local opt-in pattern as browsing history
// (src/lib/browsingHistory.ts): nothing is assumed, the default is "unknown",
// and only an explicit "granted" lets a third-party script load. A signed-in
// customer's choice is also recorded in the Consent Center, where the server
// enforces it before releasing any conversion.
// ============================================================

const CONSENT_KEY = 'wmpc:marketing-measurement-consent:v1';
export const MARKETING_CONSENT_CHANGED_EVENT = 'wmpc:marketing-measurement-consent-changed';

export type MarketingConsent = 'unknown' | 'granted' | 'denied';

/** Honours the choice for this page view when storage is unavailable (privacy mode). */
let memoryConsent: MarketingConsent = 'unknown';

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage; } catch { return null; }
}

export function getMarketingConsent(): MarketingConsent {
  try {
    const value = storage()?.getItem(CONSENT_KEY);
    if (value === 'granted' || value === 'denied') return value;
  } catch { /* fall through to the in-memory choice */ }
  return memoryConsent;
}

export function setMarketingConsent(consent: Exclude<MarketingConsent, 'unknown'>): void {
  memoryConsent = consent;
  try { storage()?.setItem(CONSENT_KEY, consent); } catch { /* privacy mode: memoryConsent still applies */ }
  if (typeof window !== 'undefined') {
    try { window.dispatchEvent(new Event(MARKETING_CONSENT_CHANGED_EVENT)); } catch { /* never break the caller */ }
  }
}

/** Test hook: forget the in-memory choice. */
export function resetMarketingConsentForTests(): void {
  memoryConsent = 'unknown';
}
