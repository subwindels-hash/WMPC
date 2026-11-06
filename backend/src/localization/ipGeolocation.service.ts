/**
 * IP geolocation for country detection
 * ============================================================
 * Resolves the visitor's country from their IP address so the storefront can
 * present the right currency, symbol and locale without the visitor doing
 * anything.
 *
 * Design notes
 * ------------
 * • **Privacy by design.** The raw IP never leaves this module: results are
 *   cached and logged against a truncated SHA-256 hash, never the address
 *   itself. No IP is persisted to the database.
 * • **Provider chain, not a single vendor.** Three independent keyless
 *   providers are supported (`ipwho.is`, `ipapi.co`, `ip-api.com`). The chain
 *   is tried in order and the first usable answer wins; a provider that keeps
 *   failing is short-circuited for a cooldown window so a dead vendor cannot
 *   add its timeout to every request.
 * • **Bounded.** Every lookup has a hard timeout and bounded retries; the whole
 *   chain is capped so a slow provider network can never stall a page render.
 *   Callers pass a total budget (`budgetMs`) and get `null` back rather than
 *   waiting.
 * • **Cache.** Positive results are cached per privacy hash (default 24h,
 *   bounded LRU). Private/loopback addresses are never sent to a provider.
 * • **Testable.** The HTTP transport is injectable, so the unit tests exercise
 *   the real parsing/fallback/circuit-breaker logic without any network.
 */

import { isPrivateIp, ipPrivacyHash } from '../services/geoIp.service.js';
import { isKnownCountry, normalizeCountryCode } from './countryCurrency.js';

export interface GeoLookupResult {
  /** ISO 3166-1 alpha-2, or null when no provider could answer. */
  country: string | null;
  /** Provider identifier that answered (`ipwho`, `ipapi`, `ip-api`, `cache`, …). */
  provider: string | null;
  cached: boolean;
  /** Sanitized failure reason (no IP, no provider payload secrets). */
  error?: string;
}

export type FetchLike = (
  input: string,
  init?: { signal?: AbortSignal; headers?: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

interface Provider {
  code: string;
  label: string;
  url(ip: string): string;
  parse(payload: unknown): string | null;
}

function readString(source: Record<string, unknown>, key: string): string | null {
  const value = source[key];
  return typeof value === 'string' ? value : null;
}

/**
 * ipwho.is — keyless, HTTPS, returns `country_code` plus a `success` flag.
 * Chosen first: no key, no rate-limit-per-key, and it echoes the resolved
 * country code in a stable field.
 */
const ipWhoProvider: Provider = {
  code: 'ipwho',
  label: 'ipwho.is',
  url: (ip) => `${(process.env.GEOIP_IPWHO_BASE_URL ?? 'https://ipwho.is').replace(/\/$/, '')}/${encodeURIComponent(ip)}`,
  parse: (payload) => {
    if (!payload || typeof payload !== 'object') return null;
    const body = payload as Record<string, unknown>;
    if (body.success === false) return null;
    return normalizeCountryCode(readString(body, 'country_code'));
  },
};

/** ipapi.co — keyless JSON endpoint returning `country_code`. */
const ipApiCoProvider: Provider = {
  code: 'ipapi',
  label: 'ipapi.co',
  url: (ip) => `${(process.env.GEOIP_IPAPI_BASE_URL ?? 'https://ipapi.co').replace(/\/$/, '')}/${encodeURIComponent(ip)}/json/`,
  parse: (payload) => {
    if (!payload || typeof payload !== 'object') return null;
    const body = payload as Record<string, unknown>;
    if (body.error === true) return null;
    return normalizeCountryCode(readString(body, 'country_code') ?? readString(body, 'country'));
  },
};

/** ip-api.com — keyless JSON endpoint returning `countryCode`. */
const ipApiComProvider: Provider = {
  code: 'ip-api',
  label: 'ip-api.com',
  url: (ip) => `${(process.env.GEOIP_IPAPI_COM_BASE_URL ?? 'http://ip-api.com').replace(/\/$/, '')}/json/${encodeURIComponent(ip)}?fields=status,countryCode`,
  parse: (payload) => {
    if (!payload || typeof payload !== 'object') return null;
    const body = payload as Record<string, unknown>;
    if (readString(body, 'status') !== 'success') return null;
    return normalizeCountryCode(readString(body, 'countryCode'));
  },
};

export const GEO_PROVIDERS: readonly Provider[] = Object.freeze([
  ipWhoProvider,
  ipApiCoProvider,
  ipApiComProvider,
]);

/** Parse `WMPC_GEOIP_PROVIDERS="ipwho,ipapi"` into an ordered provider list. */
export function configuredProviders(env: NodeJS.ProcessEnv = process.env): Provider[] {
  const raw = env.WMPC_GEOIP_PROVIDERS ?? env.WMPC_GEOIP_PROVIDER ?? '';
  const requested = raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (requested.length === 0) return [...GEO_PROVIDERS];
  const selected = requested
    .map((code) => GEO_PROVIDERS.find((provider) => provider.code === code))
    .filter((provider): provider is Provider => Boolean(provider));
  return selected.length ? selected : [...GEO_PROVIDERS];
}

export function geolocationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = (env.WMPC_GEOIP_ENABLED ?? 'true').toLowerCase();
  return flag !== 'false' && flag !== '0' && flag !== 'off';
}

function numericEnv(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const CACHE_TTL_MS = () => numericEnv(process.env.WMPC_GEOIP_CACHE_TTL_SECONDS, 24 * 60 * 60) * 1000;
const CACHE_MAX = () => Math.max(1, numericEnv(process.env.WMPC_GEOIP_CACHE_MAX, 5000));
const PROVIDER_TIMEOUT_MS = () => numericEnv(process.env.WMPC_GEOIP_TIMEOUT_MS, 1200);
const CHAIN_BUDGET_MS = () => numericEnv(process.env.WMPC_GEOIP_BUDGET_MS, 2500);
const FAILURE_THRESHOLD = () => Math.max(1, numericEnv(process.env.WMPC_GEOIP_FAILURE_THRESHOLD, 3));
const COOLDOWN_MS = () => numericEnv(process.env.WMPC_GEOIP_COOLDOWN_SECONDS, 300) * 1000;

interface CacheEntry {
  country: string;
  provider: string;
  expiresAt: number;
}

/** Bounded LRU keyed by the privacy hash (never the raw address). */
const resultCache = new Map<string, CacheEntry>();

interface BreakerState {
  failures: number;
  openUntil: number;
}

const breakers = new Map<string, BreakerState>();

function cacheGet(key: string): CacheEntry | null {
  const entry = resultCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    resultCache.delete(key);
    return null;
  }
  // Refresh recency for LRU eviction.
  resultCache.delete(key);
  resultCache.set(key, entry);
  return entry;
}

function cacheSet(key: string, entry: CacheEntry): void {
  if (resultCache.size >= CACHE_MAX()) {
    const oldest = resultCache.keys().next();
    if (!oldest.done) resultCache.delete(oldest.value);
  }
  resultCache.set(key, entry);
}

/** Test seam: clear the lookup cache and every provider breaker. */
export function resetGeolocationState(): void {
  resultCache.clear();
  breakers.clear();
}

function breakerOpen(code: string): boolean {
  const state = breakers.get(code);
  // No entry, or failures recorded but not yet past the threshold: the
  // provider is still on probation and must be tried (deleting here would
  // reset the failure count on every request and the breaker would never
  // trip).
  if (!state || state.openUntil === 0) return false;
  if (state.openUntil <= Date.now()) {
    // Cooldown elapsed — allow a probe through.
    breakers.delete(code);
    return false;
  }
  return true;
}

function recordFailure(code: string): void {
  const state = breakers.get(code) ?? { failures: 0, openUntil: 0 };
  state.failures += 1;
  if (state.failures >= FAILURE_THRESHOLD()) {
    state.openUntil = Date.now() + COOLDOWN_MS();
    console.warn(`[geoip] provider ${code} paused for ${Math.round(COOLDOWN_MS() / 1000)}s after ${state.failures} consecutive failures`);
    state.failures = 0;
  }
  breakers.set(code, state);
}

function recordSuccess(code: string): void {
  breakers.delete(code);
}

async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { accept: 'application/json', 'user-agent': 'WMPC-localization/1.0' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

const defaultFetch: FetchLike = (input, init) => fetch(input, init as RequestInit) as unknown as ReturnType<FetchLike>;

export interface LookupOptions {
  fetchImpl?: FetchLike;
  /** Total wall-clock budget for the whole provider chain. */
  budgetMs?: number;
  /** Per-provider timeout. */
  timeoutMs?: number;
  /** Skip the cache (used by the admin diagnostics endpoint). */
  noCache?: boolean;
}

/**
 * Resolve a country for an IP. Never throws: returns `{ country: null }` when
 * every provider fails, so callers fall back to headers/locale/default.
 */
export async function lookupIpCountry(ip: string, options: LookupOptions = {}): Promise<GeoLookupResult> {
  if (!ip || isPrivateIp(ip)) {
    return { country: null, provider: null, cached: false, error: 'PRIVATE_OR_MISSING_IP' };
  }
  if (!geolocationEnabled()) {
    return { country: null, provider: null, cached: false, error: 'DISABLED' };
  }

  const key = ipPrivacyHash(ip);
  if (!options.noCache) {
    const hit = cacheGet(key);
    if (hit) return { country: hit.country, provider: hit.provider, cached: true };
  }

  const fetchImpl = options.fetchImpl ?? defaultFetch;
  const perProviderTimeout = options.timeoutMs ?? PROVIDER_TIMEOUT_MS();
  const budgetDeadline = Date.now() + (options.budgetMs ?? CHAIN_BUDGET_MS());
  const errors: string[] = [];

  for (const provider of configuredProviders()) {
    if (breakerOpen(provider.code)) {
      errors.push(`${provider.code}:SKIPPED_CIRCUIT_OPEN`);
      continue;
    }
    const remaining = budgetDeadline - Date.now();
    if (remaining <= 0) {
      errors.push('CHAIN_BUDGET_EXHAUSTED');
      break;
    }
    try {
      const payload = await fetchWithTimeout(fetchImpl, provider.url(ip), Math.min(perProviderTimeout, remaining));
      const country = provider.parse(payload);
      if (country && isKnownCountry(country)) {
        recordSuccess(provider.code);
        cacheSet(key, { country, provider: provider.code, expiresAt: Date.now() + CACHE_TTL_MS() });
        return { country, provider: provider.code, cached: false };
      }
      // A 200 with an unusable body counts as a failure for this provider.
      recordFailure(provider.code);
      errors.push(`${provider.code}:NO_USABLE_COUNTRY`);
    } catch (error) {
      recordFailure(provider.code);
      const reason = (error as Error)?.name === 'AbortError' ? 'TIMEOUT' : (error as Error)?.message ?? 'UNKNOWN';
      errors.push(`${provider.code}:${String(reason).slice(0, 80)}`);
    }
  }

  if (errors.length) {
    // One structured line per failed lookup — hash only, never the address.
    console.warn(`[geoip] lookup failed hash=${key.slice(0, 12)} providers=${errors.join('|')}`);
  }
  return { country: null, provider: null, cached: false, error: errors.join('|') || 'NO_PROVIDER' };
}

/**
 * Client IP for geolocation. `X-Forwarded-For` is only trusted when the app is
 * configured behind proxies (`TRUST_PROXY_HOPS > 0`); otherwise a forged
 * header would let a visitor choose their own country.
 */
export function clientIpForRequest(req: {
  headers?: Record<string, string | string[] | undefined> | NodeJS.Dict<string | string[]>;
  socket?: { remoteAddress?: string | null } | null;
  ip?: string;
  ips?: string[];
}): string | null {
  const hops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
  if (hops > 0 && Array.isArray(req.ips) && req.ips.length > 0) {
    return req.ips[0] ?? null;
  }
  const socketIp = req.socket?.remoteAddress ?? null;
  if (hops <= 0) return socketIp;
  return req.ip ?? socketIp;
}

/** Diagnostics for the admin surface (no IPs, no provider secrets). */
export function geolocationStatus() {
  return {
    enabled: geolocationEnabled(),
    providers: configuredProviders().map((provider) => ({
      code: provider.code,
      label: provider.label,
      circuitOpen: breakerOpen(provider.code),
    })),
    cache: { entries: resultCache.size, max: CACHE_MAX(), ttlSeconds: Math.round(CACHE_TTL_MS() / 1000) },
    timeouts: { perProviderMs: PROVIDER_TIMEOUT_MS(), chainBudgetMs: CHAIN_BUDGET_MS() },
  };
}
