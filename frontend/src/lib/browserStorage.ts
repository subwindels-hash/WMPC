/**
 * Best-effort storage for non-sensitive UI preferences. Accessing the storage
 * property itself can throw in embedded previews and privacy-restricted browsers;
 * writes can also fail when the quota is exhausted. Do not keep a module-level
 * fallback (it could leak between server requests), or use this for auth tokens.
 */
export const preferenceStorage = {
  getItem(key: string): string | null {
    try {
      return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
    } catch { /* Persistence is optional; the current page must remain usable. */ }
  },
  removeItem(key: string): void {
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(key);
    } catch { /* Storage may be disabled. */ }
  },
};
