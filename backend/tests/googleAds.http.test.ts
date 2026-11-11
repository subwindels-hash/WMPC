import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
const auth = vi.hoisted(() => ({ role: '' }));
vi.mock('../src/config/database.js', () => ({
  withTenantContext: async (_context: unknown, callback: (tx: unknown) => unknown) => callback({
    user: { findUnique: async () => auth.role ? { tenant_id: null, role: { name: auth.role } } : null },
    auditLog: { create: async () => ({ id: 1 }) },
  }),
  withTenantId: (data: unknown) => data,
  getServiceContext: () => ({}),
}));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: vi.fn() }));
import { requireRoles } from '../src/middleware/rbac.middleware.js';
import { adminRoutes } from '../src/routes/admin.routes.js';

async function authorized(roleName: string | undefined, required: string[]) {
  auth.role = roleName || '';
  const req = { user: roleName ? { userId: 7, roleName } : undefined };
  const res = {};
  const next = vi.fn();
  await requireRoles(...required as never[])(req as never, res as never, next);
  return next.mock.calls[0]?.[0] as { statusCode?: number; code?: string } | undefined;
}

describe('Google Ads HTTP authorization and credential boundary', () => {
  it.each(['CUSTOMER', 'VENDOR', 'CONTROL_ADMIN', 'ADMIN'])('denies sensitive writes to %s', async (role) => {
    expect(await authorized(role, ['SUPER_ADMIN'])).toMatchObject({ statusCode: 403 });
  });
  it('denies anonymous access and permits Super Admin sensitive writes', async () => {
    expect(await authorized(undefined, ['SUPER_ADMIN'])).toMatchObject({ statusCode: 401 });
    expect(await authorized('SUPER_ADMIN', ['SUPER_ADMIN'])).toBeUndefined();
  });
  it('registers OAuth/configuration mutations as Super Admin only', () => {
    const layers = (adminRoutes as unknown as { stack: Array<{ route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: unknown }> } }> }).stack;
    const routes = layers.filter((layer) => layer.route).flatMap((layer) => Object.keys(layer.route!.methods).map((method) => ({
      key: `${method.toUpperCase()} ${layer.route!.path}`, handlers: layer.route!.stack.length,
    })));
    for (const key of ['PUT /google-ads', 'POST /google-ads/oauth/start', 'DELETE /google-ads/oauth', 'POST /google-ads/verify']) {
      expect(routes.find((route) => route.key === key), key).toBeDefined();
    }
    const source = fs.readFileSync('src/routes/admin.routes.ts', 'utf8');
    for (const route of ["router.put('/google-ads'", "router.post('/google-ads/oauth/start'", "router.delete('/google-ads/oauth'", "router.post('/google-ads/verify'"]) {
      const line = source.split('\n').find((value) => value.includes(route));
      expect(line).toContain("requireRoles('SUPER_ADMIN')");
    }
    // The provider callback is the sole pre-authentication route; everything
    // else is behind router.use(authenticate).
    expect(source.indexOf("router.get('/google-ads/oauth/callback'")).toBeLessThan(source.indexOf('router.use(authenticate)'));
    expect(source.indexOf("router.get('/google-ads',")).toBeGreaterThan(source.indexOf('router.use(authenticate)'));
  });
  it('has no browser route for OAuth secrets or client-declared purchases', () => {
    const source = fs.readFileSync('src/controllers/googleAds.controller.ts', 'utf8');
    expect(source).not.toMatch(/clientSecret|refreshToken|accessToken|developerToken/);
    expect(source).not.toMatch(/req\.body\.(?:value|currency|transactionId|orderId)/);
    expect(source).toContain('claimSchema');
  });
});
