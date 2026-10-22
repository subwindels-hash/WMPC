'use client';

const CONSENT_KEY = 'wmpc:browsing-history-consent:v1';
const HISTORY_KEY = 'wmpc:browsing-history:v1';
export const BROWSING_HISTORY_CHANGED_EVENT = 'wmpc:browsing-history-changed';
const MAX_ITEMS = 24;

export type BrowsingHistoryConsent = 'unknown' | 'granted' | 'denied';

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage; } catch { return null; }
}

export function getBrowsingHistoryConsent(): BrowsingHistoryConsent {
  const value = storage()?.getItem(CONSENT_KEY);
  return value === 'granted' || value === 'denied' ? value : 'unknown';
}

export function setBrowsingHistoryConsent(consent: Exclude<BrowsingHistoryConsent, 'unknown'>): void {
  try {
    storage()?.setItem(CONSENT_KEY, consent);
    if (consent === 'denied') storage()?.removeItem(HISTORY_KEY);
  } catch { /* Privacy mode: the in-memory React state still honors the choice. */ }
  notifyBrowsingHistoryChanged();
}

export function getLocalBrowsingHistory(): number[] {
  if (getBrowsingHistoryConsent() !== 'granted') return [];
  try {
    const parsed = JSON.parse(storage()?.getItem(HISTORY_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, MAX_ITEMS);
  } catch { return []; }
}

/** Device-only guest history. Account views are recorded by the backend. */
export function rememberLocalProductView(productId: number): void {
  if (!Number.isSafeInteger(productId) || productId <= 0 || getBrowsingHistoryConsent() !== 'granted') return;
  const next = [productId, ...getLocalBrowsingHistory().filter((id) => id !== productId)].slice(0, MAX_ITEMS);
  try { storage()?.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* storage can be unavailable */ }
  notifyBrowsingHistoryChanged();
}

export function clearLocalBrowsingHistory(): void {
  try { storage()?.removeItem(HISTORY_KEY); } catch { /* ignored */ }
  notifyBrowsingHistoryChanged();
}

export function notifyBrowsingHistoryChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(BROWSING_HISTORY_CHANGED_EVENT));
}

export function onBrowsingHistoryChanged(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === HISTORY_KEY || event.key === CONSENT_KEY) listener();
  };
  window.addEventListener(BROWSING_HISTORY_CHANGED_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(BROWSING_HISTORY_CHANGED_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}
