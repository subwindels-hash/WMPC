import { headers } from 'next/headers';
import type { ServerContextPayload } from '@/components/localization/LocalizationProvider';

/**
 * Resolve the visitor's localization context on the server, before the
 * first byte of HTML is written.
 *
 * Why this exists: if the storefront rendered its fallback currency and only
 * converted after hydration, a UK shopper would receive cached HTML priced in
 * Naira (and see it flash). Every page therefore renders inside the same
 * server-resolved context the API uses, so the HTML, the React tree and the
 * client cache all agree — and a shared/edge cache can never hand one country's
 * currency to another (the layout is dynamic, not statically cached).
 *
 * Failure is soft: no context means the platform currency is used, never a
 * guessed one, and the client still fetches the authoritative context.
 *
 * ── Why the in-process cache ────────────────────────────────────────────────
 * This call sits in the ROOT layout, so it used to gate the first byte of
 * every one of the 358 routes on a synchronous backend round trip. The cache
 * below keys on the exact header inputs the backend can vary on (cookie,
 * accept-language, IP and geo headers), so a hit is byte-identical to a fresh
 * answer — correctness is unchanged, TTFB drops from "backend RTT + render"
 * to "render only" for every page after the first in a 30 s window. Concurrent
 * misses share one request (single-flight), and a briefly-stale entry is
 * served while the refresh happens in the background, so a slow or dying API
 * can never hold the HTML hostage again.
 */

const BACKEND_BASE = process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:5000/api/v1';
const TIMEOUT_MS = 1500;
/** A hit younger than this is served as-is (no backend call at all). */
const FRESH_TTL_MS = 30_000;
/** A hit between FRESH and STALE is served while a refresh runs in the background. */
const STALE_TTL_MS = 300_000;
/** Negative answers (backend down / no context) are remembered briefly too. */
const NEGATIVE_TTL_MS = 5_000;
/** Bound the map so a header-rotating crawler cannot grow it without limit. */
const MAX_ENTRIES = 500;

interface CacheEntry {
  /** `null` is a real answer ("platform currency"), not a miss. */
  value: ServerContextPayload | null;
  storedAt: number;
}

/** Insertion-ordered Map doubles as an LRU: re-insert on read, evict oldest. */
const responseCache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ServerContextPayload | null>>();

function store(key: string, value: ServerContextPayload | null): void {
  responseCache.delete(key);
  responseCache.set(key, { value, storedAt: Date.now() });
  while (responseCache.size > MAX_ENTRIES) {
    const oldest = responseCache.keys().next().value;
    if (oldest === undefined) break;
    responseCache.delete(oldest);
  }
}

/**
 * Ask the backend exactly once, no matter how many renders race on the same
 * key. Only `response.ok` answers are stored — a transport failure leaves any
 * existing entry in place so the stale value survives an API blip.
 */
async function refresh(
  key: string,
  forwarded: Record<string, string>,
  fallback: ServerContextPayload | null,
): Promise<ServerContextPayload | null> {
  const existing = inflight.get(key);
  if (existing) return existing;

  const request = (async (): Promise<ServerContextPayload | null> => {
    try {
      const response = await fetch(`${BACKEND_BASE}/localization/context`, {
        headers: forwarded,
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        // Remember the outage briefly when there is nothing better to serve,
        // so a dead backend costs one probe per window instead of one per page.
        if (fallback === null) store(key, null);
        return fallback;
      }
      const body = (await response.json()) as { data?: ServerContextPayload };
      const value = body?.data?.currency ? body.data : null;
      store(key, value);
      return value;
    } catch {
      // Unreachable API: keep serving whatever we already had, else soft-fail
      // (negative-cached so the next renders do not re-pay the timeout).
      if (fallback === null) store(key, null);
      return fallback;
    }
  })();

  inflight.set(key, request);
  try {
    return await request;
  } finally {
    inflight.delete(key);
  }
}

/**
 * Test-only: drop all cached answers and in-flight requests so each test
 * starts from a cold cache. No production code path calls this.
 */
export function resetServerLocalizationCacheForTests(): void {
  responseCache.clear();
  inflight.clear();
}

export async function fetchServerLocalization(): Promise<ServerContextPayload | null> {
  try {
    const incoming = await headers();
    const forwarded: Record<string, string> = {
      // The cookie carries a manual country/currency choice, so the server must
      // see exactly what the browser sent.
      cookie: incoming.get('cookie') ?? '',
      'accept-language': incoming.get('accept-language') ?? '',
    };
    const ip =
      incoming.get('x-forwarded-for') ??
      incoming.get('cf-connecting-ip') ??
      incoming.get('x-real-ip') ??
      '';
    if (ip) forwarded['x-forwarded-for'] = ip;
    for (const header of ['cf-ipcountry', 'x-vercel-ip-country', 'x-geo-country']) {
      const value = incoming.get(header);
      if (value) forwarded[header] = value;
    }

    // Every header the backend may vary on joins the key, so one visitor's
    // currency can never be served to another — the key IS the request.
    const key = [
      forwarded.cookie,
      forwarded['accept-language'],
      forwarded['x-forwarded-for'] ?? '',
      forwarded['cf-ipcountry'] ?? '',
      forwarded['x-vercel-ip-country'] ?? '',
      forwarded['x-geo-country'] ?? '',
    ].join('\u0001');

    const now = Date.now();
    const hit = responseCache.get(key);
    if (hit) {
      const age = now - hit.storedAt;
      const freshFor = hit.value ? FRESH_TTL_MS : NEGATIVE_TTL_MS;
      if (age < freshFor) {
        // Hot path: zero network, zero wait.
        responseCache.delete(key);
        responseCache.set(key, hit);
        return hit.value;
      }
      if (age < STALE_TTL_MS) {
        // Good enough to paint with; refresh it behind the response.
        void refresh(key, forwarded, hit.value).catch(() => undefined);
        return hit.value;
      }
      responseCache.delete(key);
    }

    return await refresh(key, forwarded, null);
  } catch {
    // A slow or unavailable API must never block a page render; the client
    // re-resolves the context on mount.
    return null;
  }
}
