import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { isPublicCatalogRead, publicCatalogLimiter, rateLimiter } from '../src/middleware/rateLimit.middleware.js';

/**
 * The storefront's category tree, catalogue and storefront feed are public,
 * cache-backed read models (5-minute Redis cache + ETag + `Cache-Control:
 * public`). They used to be counted against the 200-request blanket
 * page-traffic budget, so ordinary browsing spent the bucket and the very next
 * catalogue request came back 429 — which the UI reported as "Categories are
 * unavailable" / "Category options could not be loaded" even though the API was
 * healthy and the tree was cached.
 *
 * These tests pin the carve-out, and — just as importantly — that it did NOT
 * widen to mutations, auth, or the admin category surface.
 */
describe('rate limiting — public catalog reads have their own budget', () => {
  const read = (path: string) => isPublicCatalogRead({ method: 'GET', path });

  it('carves out the public catalog read models the storefront asks for', () => {
    for (const path of [
      '/api/v1/products/categories', // mega menu, catalog filter, /categories page
      '/api/v1/products', // catalog listings
      '/api/v1/products/68', // product detail
      '/api/v1/storefront/homepage', // active homepage template
      '/api/v1/storefront/feed',
      '/api/v1/monetization/promotions', // promo carousel
      '/api/v1/products/categories/', // trailing slash tolerated
    ]) {
      expect(read(path), `${path} should be a public catalog read`).toBe(true);
    }
  });

  it('does not carve out the admin/vendor category surface', () => {
    // Same prefix, different (authenticated) resource — must keep the strict
    // 200/window budget.
    for (const path of [
      '/api/v1/products/categories/manage',
      '/api/v1/products/bulk-csv',
      '/api/v1/products/reactions',
      '/api/v1/products/68/reactions',
      '/api/v1/admin/products',
      '/api/v1/vendor/products',
      '/api/v1/productsx/categories',
    ]) {
      expect(read(path), `${path} must stay on the blanket limiter`).toBe(false);
    }
  });

  it('never carves out a mutation, whatever its path', () => {
    expect(isPublicCatalogRead({ method: 'POST', path: '/api/v1/products' })).toBe(false);
    expect(isPublicCatalogRead({ method: 'POST', path: '/api/v1/products/categories' })).toBe(false);
    expect(isPublicCatalogRead({ method: 'DELETE', path: '/api/v1/products/68' })).toBe(false);
    expect(isPublicCatalogRead({ method: 'PATCH', path: '/api/v1/products/categories/12' })).toBe(false);
  });

  it('still leaves auth, cart, checkout, wallet and health on the blanket limiter', () => {
    for (const path of [
      '/api/v1/auth/login',
      '/api/v1/cart',
      '/api/v1/checkout',
      '/api/v1/wallet',
      '/health',
    ]) {
      expect(read(path), `${path} must stay on the blanket limiter`).toBe(false);
    }
  });
});

/**
 * Behavioural proof, against a real express app with both limiters mounted in
 * the same order as `src/index.ts`. Sequential by design: the two cases share
 * one per-IP bucket, exactly like a real client.
 */
describe('rate limiting — catalog traffic no longer spends the page-traffic budget', () => {
  const BLANKET_MAX = 200;
  let server: Server;
  let base = '';

  beforeAll(async () => {
    const app = express();
    // Production runs behind a proxy hop (src/index.ts: trust proxy = hop
    // count), so `req.ip` is the client address from X-Forwarded-For and only
    // genuine loopback server calls are exempted from the blanket budget.
    // Mirror that here, or the simulated external client would be mistaken
    // for an internal request and never limited.
    app.set('trust proxy', 1);
    app.use(publicCatalogLimiter);
    app.use(rateLimiter);
    app.get('/api/v1/products/categories', (_req, res) => { res.json({ ok: true }); });
    app.get('/api/v1/auth/session', (_req, res) => { res.json({ ok: true }); });
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    const address = server.address();
    base = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  });

  /** One simulated external client, arriving the way production sees it. */
  const externalGet = (path: string) =>
    fetch(`${base}${path}`, { headers: { 'X-Forwarded-For': '203.0.113.7' } });

  afterAll(async () => {
    await new Promise<void>((resolve) => { server.close(() => resolve()); });
  });

  it('keeps serving the category tree past the 200-request page-traffic cap', async () => {
    // 240 > BLANKET_MAX: under the old behaviour every one of these after #200
    // was a 429, which is what blanked the category tree mid-session.
    const statuses = new Set<number>();
    for (let index = 0; index < BLANKET_MAX + 40; index += 1) {
      const response = await externalGet('/api/v1/products/categories');
      statuses.add(response.status);
    }
    expect([...statuses]).toEqual([200]);
  });

  it('leaves the page-traffic budget untouched until non-catalog traffic spends it', async () => {
    // Catalog traffic above must not have consumed the blanket bucket: the
    // first 200 requests to a non-catalog endpoint still succeed...
    for (let index = 0; index < BLANKET_MAX; index += 1) {
      const response = await externalGet('/api/v1/auth/session');
      expect(response.status, `request ${index + 1} of ${BLANKET_MAX}`).toBe(200);
    }
    // ...and the bucket still exists and still bites on request #201.
    const exhausted = await externalGet('/api/v1/auth/session');
    expect(exhausted.status).toBe(429);
    const payload = await exhausted.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe('RATE_LIMIT_EXCEEDED');
  });
});
