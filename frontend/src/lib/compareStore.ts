import api, { getAccessToken } from '@/lib/api';

const STORAGE_KEY = 'wmpc_compare_ids_v1';
const EVENT_NAME = 'wmpc:compare-changed';
const MAX_COMPARE = 4;

export function getCompareIds(): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((n) => Number(n))
      .filter((n) => Number.isSafeInteger(n) && n > 0)
      .slice(0, MAX_COMPARE);
  } catch {
    return [];
  }
}

function saveCompareIds(ids: number[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids.slice(0, MAX_COMPARE)));
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: ids }));
  } catch {
    /* ignore storage quota errors */
  }
}

export function toggleCompareProduct(productId: number): { added: boolean; ids: number[]; maxedOut: boolean } {
  const current = getCompareIds();
  if (current.includes(productId)) {
    const next = current.filter((id) => id !== productId);
    saveCompareIds(next);
    if (getAccessToken()) {
      void api.delete(`/products/compare/saved/${productId}`).catch(() => undefined);
    }
    return { added: false, ids: next, maxedOut: false };
  }
  if (current.length >= MAX_COMPARE) {
    return { added: false, ids: current, maxedOut: true };
  }
  const next = [...current, productId];
  saveCompareIds(next);
  if (getAccessToken()) {
    void api.post('/products/compare/saved', { productId }).catch(() => undefined);
  }
  return { added: true, ids: next, maxedOut: false };
}

export function removeCompareProduct(productId: number): number[] {
  const next = getCompareIds().filter((id) => id !== productId);
  saveCompareIds(next);
  if (getAccessToken()) {
    void api.delete(`/products/compare/saved/${productId}`).catch(() => undefined);
  }
  return next;
}

export function setCompareProducts(productIds: number[]): number[] {
  const clean = [...new Set(productIds.map((n) => Number(n)).filter((n) => Number.isSafeInteger(n) && n > 0))].slice(
    0,
    MAX_COMPARE,
  );
  saveCompareIds(clean);
  return clean;
}

export function clearCompareProducts(): void {
  const prev = getCompareIds();
  saveCompareIds([]);
  if (getAccessToken()) {
    for (const id of prev) {
      void api.delete(`/products/compare/saved/${id}`).catch(() => undefined);
    }
  }
}

export function subscribeCompare(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(EVENT_NAME, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(EVENT_NAME, callback);
    window.removeEventListener('storage', callback);
  };
}
