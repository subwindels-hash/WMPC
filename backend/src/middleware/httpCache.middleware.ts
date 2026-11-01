import { createHash } from 'crypto';
import type { Request, Response, NextFunction } from 'express';

/**
 * WMPC — HTTP caching helpers for public read models.
 *
 * These sit *after* the default `noStoreApiResponses` (which sets
 * `Cache-Control: no-store` for every /api response). Public handlers
 * overwrite that header with a time-bounded `public, max-age=…` policy;
 * private responses keep no-store, so browsers/proxies never cache
 * user-specific or financial data.
 *
 * ── Safety contract ───────────────────────────────────────────
 * • Only use on PUBLIC, non-sensitive GETs (categories, product list/
 *   detail, storefront feed, search) when the response does NOT vary
 *   by identity. If `req.user` is present, callers must leave the
 *   no-store in place (or use `private, max-age=…` if they own the
 *   semantics). A cache hit must never leak one user's view to another.
 * • TTLs are short (≤300s) and every write invalidates the
 *   server-side cache (cache.service.ts); this layer only adds
 *   browser/CDN reuse on top.
 * ──────────────────────────────────────────────────────────────
 */

/**
 * Deterministic weak ETag from the JSON body. Stable across instances
 * because it hashes the serialized payload, not a random value, so
 * conditional requests work behind multiple API replicas.
 */
export function weakEtagFor(payload: unknown): string {
  const json = JSON.stringify(payload);
  const hash = createHash('sha1').update(json).digest('hex').slice(0, 16);
  return `W/\"${hash}\"`;
}

/**
 * If the request carries an `If-None-Match` that matches `etag`,
 * end the response with 304 and skip the body entirely. Returns
 * true when the response was handled (caller must return), false
 * otherwise.
 */
export function handleConditionalGet(req: Request, res: Response, etag: string): boolean {
  const inm = req.headers['if-none-match'];
  if (!inm) return false;
  // Client may send multiple etags (If-None-Match: W/"a", W/"b").
  const tokens = String(inm).split(',').map((s) => s.trim());
  if (tokens.includes(etag) || tokens.includes('*')) {
    res.status(304).end();
    return true;
  }
  return false;
}

/**
 * Set a time-bounded public cache response.
 *
 * `maxAgeSeconds` — browser/proxy may serve it fresh.
 * `staleWhileRevalidateSeconds` — after expiry may be served stale
 * while the browser revalidates in the background (RFC 5861).
 * `etag` — weak etag for 304 optimisation.
 *
 * Must be called BEFORE sending the body (sets headers only).
 */
export function setPublicCache(
  res: Response,
  {
    maxAgeSeconds,
    staleWhileRevalidateSeconds,
    etag,
    varyOnAuth = true,
  }: {
    maxAgeSeconds: number;
    staleWhileRevalidateSeconds?: number;
    etag?: string | null;
    varyOnAuth?: boolean;
  },
): void {
  const parts = [`public, max-age=${maxAgeSeconds}`];
  if (staleWhileRevalidateSeconds != null && staleWhileRevalidateSeconds > 0) {
    parts.push(`stale-while-revalidate=${staleWhileRevalidateSeconds}`);
  }
  parts.push(`stale-if-error=${Math.max(staleWhileRevalidateSeconds ?? 60, 60)}`);
  res.setHeader('Cache-Control', parts.join(', '));
  // Tell caches that anonymous vs authenticated responses differ, so a
  // public anonymous entry is never served to an authed user (and vice
  // versa). Cookie + Authorization covers both auth channels.
  if (varyOnAuth) {
    res.setHeader('Vary', 'Accept-Encoding, Cookie, Authorization');
  } else {
    res.setHeader('Vary', 'Accept-Encoding');
  }
  if (etag) res.setHeader('ETag', etag);
}

export type PublicCachePolicy = {
  maxAgeSeconds: number;
  staleWhileRevalidateSeconds: number;
};

/** Recommended policies for the hot public catalog/search paths. */
export const PUBLIC_CACHE_POLICIES = {
  categories: { maxAgeSeconds: 300, staleWhileRevalidateSeconds: 600 } as PublicCachePolicy,
  productList: { maxAgeSeconds: 30, staleWhileRevalidateSeconds: 60 } as PublicCachePolicy,
  productDetail: { maxAgeSeconds: 30, staleWhileRevalidateSeconds: 90 } as PublicCachePolicy,
  storefrontFeed: { maxAgeSeconds: 30, staleWhileRevalidateSeconds: 60 } as PublicCachePolicy,
  search: { maxAgeSeconds: 15, staleWhileRevalidateSeconds: 30 } as PublicCachePolicy,
  saasTenant: { maxAgeSeconds: 60, staleWhileRevalidateSeconds: 120 } as PublicCachePolicy,
} satisfies Record<string, PublicCachePolicy>;

/**
 * Convenience middleware factory — wraps a handler's JSON envelope in
 * ETag + Cache-Control when the request is anonymous. Authenticated
 * requests pass through without caching so per-user enrichments
 * (isLiked, pricing) are never served from a shared cache.
 *
 * This is used where the handler calls `successResponse` directly.
 * For custom controllers you can call `setPublicCache` + `weakEtagFor`
 * manually instead.
 */
export function publicCacheMiddleware(policy: PublicCachePolicy) {
  return (req: Request, res: Response, next: NextFunction): void => {
    // Authenticated callers must never receive a shared public entry.
    if ((req as unknown as { user?: unknown }).user) {
      next();
      return;
    }
    // Patch `res.json` for this request so the ETag/Cache-Control are
    // attached atomically when the body is written, and conditional
    // 304s are handled without touching upstream handlers.
    const originalJson = res.json.bind(res);
    (res as unknown as { json: typeof res.json }).json = ((body: unknown) => {
      try {
        const etag = weakEtagFor(body);
        if (handleConditionalGet(req, res, etag)) return res;
        setPublicCache(res, {
          maxAgeSeconds: policy.maxAgeSeconds,
          staleWhileRevalidateSeconds: policy.staleWhileRevalidateSeconds,
          etag,
        });
      } catch {
        // ETag generation is best-effort; a failure just means no 304.
      }
      return originalJson(body);
    }) as typeof res.json;
    next();
  };
}
