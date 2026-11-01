// ============================================================
// WMPC — Client-side public read-model cache
//
// Two problems this solves, both measured on the home route:
//   1. Single-flight de-duplication: SiteChrome, HomepageRenderer and the
//      active homepage template each independently GET /storefront/homepage
//      on first paint — three identical requests for one piece of data.
//      Concurrent callers for the same key now share ONE network promise.
//   2. Short-TTL reuse: reference data (homepage config, category tree) is
//      re-requested on every client navigation; a small time-bounded cache
//      serves repeat reads locally. TTLs are deliberately short (tens of
//      seconds) and this layer is for PUBLIC read models only.
//
// SAFETY CONTRACT — do not bypass:
//   • PUBLIC, non-sensitive GET data only (homepage config, categories,
//     storefront reference data). Never use for auth/session, wallet,
//     orders, cart, payments, admin or user PII.
//   • The cache key includes the active tenant id so entries can never leak
//     across tenants on a shared browser.
//   • Mutations never update this cache; entries simply expire, and any
//     write path that needs immediacy can call clearPublicDataCache().
//   • The Axios instance (with its auth/refresh interceptors) is still used,
//     so 401 refresh handling and request headers behave exactly as before.
// ============================================================

import api from './api';
import type { AxiosRequestConfig, AxiosResponse } from 'axios';

interface CacheEntry {
  savedAt: number;
  ttlMs: number;
  response: AxiosResponse;
}

const valueCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<AxiosResponse>>();

/** Reference-data TTLs, kept short to bound staleness on the client. */
export const PUBLIC_CACHE_TTL_MS = {
  homepage: 30_000,
  categories: 60_000,
  short: 15_000,
} as const;

// AxiosRequestConfig is mostly optional flags; keep the local type loose so
// callers can pass the same { params } objects they already use with api.get.
type AxiosConfig = AxiosRequestConfig;

function currentTenantKey(): string {
  if (typeof window === 'undefined') return 'ssr';
  try {
    return window.localStorage.getItem('wmpc_tenant_id')?.trim() || 'default';
  } catch {
    return 'default';
  }
}

function buildKey(url: string, config?: AxiosConfig): string {
  const params = config?.params ? JSON.stringify(config.params) : '';
  return `${currentTenantKey()}|${url}|${params}`;
}

/**
 * GET with single-flight de-duplication and a short TTL cache.
 * Returns the full AxiosResponse so it is a drop-in for `api.get(...)`.
 *
 * Pass ttlMs = 0 to bypass the value cache while still coalescing concurrent
 * identical calls (e.g. preview/admin screens that must always be fresh).
 */
// T defaults to any to match AxiosInstance.get's own generic default, so
// existing call sites that read res.data.data keep their established types.
/**
 * ── Extremely fast: stale-while-revalidate semantics ───────────────────
 * When a cached entry is fresh (age < ttlMs) it is returned instantly.
 * When it is stale but not ancient (age < ttlMs * 3) the stale value is
 * returned *immediately* for render, while a background refresh updates
 * the cache for the next caller. This makes repeat navigations instant
 * even when the TTL has just expired — the home feed or category tree
 * paints from stale cache in ~0ms while the network refresh stays off
 * the critical path.
 */
export async function cachedGet<T = any>(
  url: string,
  config?: AxiosConfig,
  ttlMs: number = PUBLIC_CACHE_TTL_MS.short,
): Promise<AxiosResponse<T>> {
  const key = buildKey(url, config);
  const now = Date.now();

  const cached = valueCache.get(key);
  if (cached) {
    const age = now - cached.savedAt;
    // Fresh — serve instantly.
    if (age < cached.ttlMs) {
      return cached.response as AxiosResponse<T>;
    }
    // Stale-while-revalidate window: serve stale immediately, refresh behind.
    const staleWindow = cached.ttlMs * 3;
    if (age < staleWindow) {
      // Fire background revalidation (single-flight guarded) without blocking caller.
      if (!inflight.has(key)) {
        const bg = api
          .get<T>(url, config)
          .then((response) => {
            if (response.status >= 200 && response.status < 300) {
              valueCache.set(key, { savedAt: Date.now(), ttlMs, response });
            }
            return response;
          })
          .catch(() => {
            // Background errors are silent — stale value remains usable.
            return cached.response as AxiosResponse<T>;
          })
          .finally(() => inflight.delete(key));
        inflight.set(key, bg);
      }
      return cached.response as AxiosResponse<T>;
    }
    // Beyond stale window — fall through to network.
  }

  // Last-known-good copy, used by the stale-if-error path below.
  const fallback = cached;

  const existing = inflight.get(key);
  if (existing) return existing as Promise<AxiosResponse<T>>;

  const promise = api
    .get<T>(url, config)
    .then((response) => {
      // Only cache successful responses; errors must not poison the cache.
      if (response.status >= 200 && response.status < 300 && ttlMs > 0) {
        valueCache.set(key, { savedAt: Date.now(), ttlMs, response });
      }
      return response;
    })
    .catch((error) => {
      // ── stale-if-error (RFC 5861) ──────────────────────────────────
      // A public read model that paints late is better than a screen that
      // announces it is broken. When the network call fails — rate limited,
      // API restarting, flaky connection — and we still hold an earlier copy
      // of the same public data, serve it instead of rejecting. This is what
      // keeps the category tree, mega menu and catalog filters populated
      // through a transient backend failure; the next successful read
      // refreshes the entry and the UI self-heals.
      //
      // Only ever reached for the PUBLIC read models this module is allowed
      // to hold (see the safety contract above) — never auth, cart, wallet
      // or anything identity-scoped.
      if (fallback) return fallback.response as AxiosResponse<T>;
      throw error;
    })
    .finally(() => {
      inflight.delete(key);
    });

  inflight.set(key, promise);
  return promise;
}

/** Drop all cached public read models (e.g. after a tenant switch or write). */
export function clearPublicDataCache(urlPrefix?: string): void {
  if (!urlPrefix) {
    valueCache.clear();
    return;
  }
  for (const key of valueCache.keys()) {
    // Key shape: tenant|url|params — match on the url segment.
    if (key.includes(`|${urlPrefix}`)) valueCache.delete(key);
  }
}

/** Test/debug helper. */
export function publicDataCacheSize(): number {
  return valueCache.size;
}
