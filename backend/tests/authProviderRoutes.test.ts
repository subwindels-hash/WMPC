import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

// ---------------------------------------------------------------------------
// HTTP surface + authorization boundary for the configurable providers.
//
// Two things must never regress:
//   1. the admin endpoints exist on the existing /super-admin mount and are
//      unreachable without authenticate + requireRoles('SUPER_ADMIN');
//   2. the public endpoints expose only what the browser needs — no secret can
//      be read through any auth route.
// ---------------------------------------------------------------------------

function registered(router: Router): string[] {
  const stack = (router as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean> } }> }).stack;
  const out: string[] = [];
  for (const layer of stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) out.push(`${method.toUpperCase()} ${layer.route.path}`);
  }
  return out;
}

const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8');

describe('auth provider HTTP surface', () => {
  it('publishes the public configuration and both callback verbs', async () => {
    const { authRoutes } = await import('../src/routes/auth.routes.js');
    const routes = registered(authRoutes);
    for (const route of [
      'GET /providers',
      'GET /oauth/:provider/start',
      'GET /oauth/:provider/callback',
      'POST /oauth/:provider/callback', // Apple posts form_post
      'POST /oauth/exchange',
      'POST /oauth/:provider/link/start',
    ]) {
      expect(routes, `${route} must be registered`).toContain(route);
    }
  });

  it('keeps the existing email/password surface untouched', async () => {
    const { authRoutes } = await import('../src/routes/auth.routes.js');
    const routes = registered(authRoutes);
    for (const route of ['POST /register', 'POST /login', 'POST /logout', 'POST /forgot-password', 'POST /reset-password', 'POST /refresh-token', 'POST /2fa/verify']) {
      expect(routes).toContain(route);
    }
    // Linking a social identity to an existing account requires a session.
    const source = read('backend/src/routes/auth.routes.ts');
    expect(source).toContain("router.post('/oauth/:provider/link/start', authenticate");
    // The start endpoint is the only rate-limited redirect; callbacks are not
    // (Apple POSTs a form and must not be rejected by a burst limit).
    expect(source).toContain("router.get('/oauth/:provider/callback', authProviderController.oauthCallback)");
  });

  it('guards every admin endpoint with authenticate + SUPER_ADMIN before handlers', async () => {
    const { superAdminConfigurationRoutes } = await import('../src/routes/superAdminConfiguration.routes.js');
    const routes = registered(superAdminConfigurationRoutes);
    for (const route of [
      'GET /configuration/auth-providers',
      'PATCH /configuration/auth-providers/:provider',
      'POST /configuration/auth-providers/:provider/validate',
      'PATCH /configuration/auth-providers/:provider/state',
    ]) {
      expect(routes, `${route} must be registered`).toContain(route);
    }

    const source = read('backend/src/routes/superAdminConfiguration.routes.ts');
    const guardIndex = source.indexOf("requireRoles('SUPER_ADMIN')");
    expect(guardIndex).toBeGreaterThan(-1);
    expect(source.indexOf("router.use(authenticate)")).toBeLessThan(guardIndex);
    // The guard is registered before the first route so no handler can run
    // unauthenticated.
    expect(guardIndex).toBeLessThan(source.indexOf("router.get('/configuration/auth-providers'"));
    expect(guardIndex).toBeLessThan(source.indexOf("router.patch('/configuration/auth-providers/:provider'"));
  });

  it('declares the admin routes under the existing /super-admin mount', () => {
    const source = read('backend/src/routes/index.ts');
    expect(source).toContain("router.use('/super-admin', superAdminConfigurationRoutes)");
    expect(source).toContain("router.use('/auth', authRoutes)");
  });

  it('never reads a secret into a response body', () => {
    // Credentials are written through the vault and read back only as
    // presence/metadata plus a masked tail — no controller ever receives a
    // decrypted secret in a response payload.
    const controller = read('backend/src/controllers/authProvider.controller.ts');
    expect(controller).toContain('providerConfig.');
    expect(controller).not.toMatch(/res\.json\([^)]*credential/i);
    const service = read('backend/src/services/authProviders/authProviderConfig.service.ts');
    const start = service.indexOf('export async function getPublicAuthProviderConfig');
    const end = service.indexOf('export async function', start + 10);
    const publicConfigFn = service.slice(start, end === -1 ? undefined : end);
    expect(publicConfigFn).not.toContain('resolveSecret');
    expect(publicConfigFn).not.toContain('decryptSecret');
  });
});
