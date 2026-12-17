import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Frontend → backend API contract.
 *
 * Three frontend calls targeted endpoints that do not exist on this API:
 *
 *   - `GET /auth/me`     (auth exposes only register/login/2fa/refresh/
 *                         forgot/reset/logout — the own-profile read is
 *                         `GET /users/profile`)
 *   - `POST /cart`       } no customer-facing cart API exists at all; the only
 *   - `POST /cart/items` } cart endpoints are the service-credentialed WINDELS
 *                         M2M gateway, which a browser cannot call.
 *
 * All three were wrapped in `.catch(...)`, so every one produced a silent 404
 * and a plausible-looking fallback instead of an error anybody would notice.
 * The voice page left `myUserId` null for ever (breaking the self-call guard
 * and the call-direction arrows) and the Telegram mini-app told users to
 * "Sign in / link account to sync cart" for a failure that had nothing to do
 * with signing in — while the item was silently never added.
 *
 * This test walks every `api.<verb>('/path')` literal in the frontend and
 * asserts it exists in the generated OpenAPI document, so the next mismatch
 * fails CI rather than degrading quietly in the browser.
 */

const ROOT = path.resolve('..');
const SPEC = path.join(ROOT, 'backend/docs/windels-platform.openapi.yaml');
const FRONTEND_SRC = path.join(ROOT, 'frontend/src');
const MOBILE_SRC = path.join(ROOT, 'mobile/src');

/** Normalise a path for comparison: strip prefix, params, query, trailing /. */
function normalise(p: string): string {
  let out = p.replace(/\$\{[^}]+\}/g, '{x}').replace(/\{[^}]+\}/g, '{x}');
  out = out.split('?')[0].replace(/\/+$/, '');
  if (out.startsWith('/api/v1')) out = out.slice('/api/v1'.length);
  return out || '/';
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe.each([
  ['frontend', FRONTEND_SRC, 150],
  ['mobile', MOBILE_SRC, 15],
])('%s API calls resolve to real backend endpoints', (label, SRC, minCalls) => {
  const spec = fs.readFileSync(SPEC, 'utf8');
  const specPaths = new Set(
    [...spec.matchAll(/^ {2}(\/[^\s:]+):/gm)].map((m) => normalise(m[1])),
  );

  // `api.get('/x')`, `api.post<T>('/x', body)`, `apiClient.put('/x')`, ...
  // Group 1 is a `+` immediately before the literal: `path + '/rotate'` is a
  // concatenation whose base the regex cannot resolve — capturing the tail as
  // if it were a root path produces a false orphan (the real route is
  // `/licensing/me/licenses/{id}/rotate`, which IS in the spec).
  const CALL = /(?:api|apiClient|client|http)\.(?:get|post|put|patch|delete)[<(][^('"]*?([+]?)\s*['"](\/[^'"]+)['"]/g;

  const calls = new Map<string, string>(); // normalised path -> first source file
  for (const file of walk(SRC)) {
    const src = fs.readFileSync(file, 'utf8');
    for (const match of src.matchAll(CALL)) {
      if (match[1]) continue; // dynamic base path — not a literal endpoint
      const key = normalise(match[2]);
      if (!calls.has(key)) calls.set(key, path.relative(ROOT, file));
    }
  }

  it('parses a meaningful number of paths from both sides', () => {
    // Guards the guard: a broken regex would make the assertion below vacuous.
    expect(specPaths.size).toBeGreaterThan(1000);
    expect(calls.size).toBeGreaterThan(minCalls);
  });

  it(`has no ${label} call without a matching OpenAPI path`, () => {
    const orphans = [...calls.entries()]
      .filter(([p]) => !specPaths.has(p))
      .map(([p, file]) => `${p}  (${file})`);
    expect(orphans).toEqual([]);
  });

  it('still has no customer-facing cart REST endpoint to call', () => {
    // Documents *why* the Telegram mini-app uses the Redux cart. If a real
    // cart API is ever added, this fails and the mini-app should be revisited.
    expect(specPaths.has('/cart')).toBe(false);
    expect(specPaths.has('/cart/items')).toBe(false);
    // The M2M gateway cart is service-credentialed, not browser-callable.
    expect(specPaths.has('/integrations/windels/cart')).toBe(true);
  });

  it('exposes the own-profile read the voice page now uses', () => {
    expect(specPaths.has('/users/profile')).toBe(true);
    expect(specPaths.has('/auth/me')).toBe(false);
  });
});
