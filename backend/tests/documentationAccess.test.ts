import express, { type Request, type Response, type NextFunction } from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Exercise the real router and real requireRoles middleware, replacing only
// authentication/identity persistence and document storage. JWT claims alone
// must not grant access: requireRoles reads the persisted identity's role.
const state = vi.hoisted(() => ({ role: 'CUSTOMER', reads: 0 }));
vi.mock('@prisma/client', () => ({ PrismaClient: class {} }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: vi.fn() }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));
vi.mock('../src/config/database.js', () => ({
  withTenantContext: async (_context: unknown, run: (db: unknown) => unknown) => run({
    user: { findUnique: async () => ({ tenant_id: null, role: { name: state.role } }) },
    auditLog: { create: async () => ({}) },
  }),
  withTenantId: (data: unknown) => data,
  getServiceContext: () => ({}),
}));
vi.mock('../src/middleware/auth.middleware.js', () => ({
  authenticate: (req: Request, res: Response, next: NextFunction) => {
    if (!req.headers.authorization) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    // Even an admin claim cannot overrule the DB role.
    req.user = { userId: 1, roleName: 'SUPER_ADMIN' } as Request['user'];
    next();
  },
}));
vi.mock('../src/services/documentationArchitecture.service.js', () => ({
  listVolumes: async () => { state.reads++; return [{ id: 1, title: 'Internal volume' }]; },
  listDocPages: async () => { state.reads++; return [{ content: 'INTERNAL BUILD RECORD' }]; },
  createVolume: async () => { state.reads++; return { id: 1 }; },
  addDocPage: async () => { state.reads++; return { id: 1 }; },
}));

import { documentationArchitectureRoutes } from '../src/routes/documentationArchitecture.routes.js';

let server: Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/documentation', documentationArchitectureRoutes);
  app.use((err: { statusCode?: number }, _req: Request, res: Response, _next: NextFunction) => {
    res.status(err.statusCode ?? 500).json({ error: 'Access denied' });
  });
  await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server has no port');
  base = `http://127.0.0.1:${address.port}/documentation`;
});
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });

const routes = [
  { path: '/volumes', method: 'GET', body: undefined },
  { path: '/volumes/1/pages', method: 'GET', body: undefined },
  { path: '/volumes', method: 'POST', body: { volume: 1, title: 'Internal' } },
  { path: '/pages', method: 'POST', body: { volumeId: 1, title: 'Internal', slug: 'internal', content: 'private' } },
];

describe('internal documentation authorization', () => {
  it.each(['guest', 'CUSTOMER', 'VENDOR', 'DELIVERY'])('blocks %s on every read and write before document storage', async (role) => {
    state.role = role;
    state.reads = 0;
    for (const route of routes) {
      const response = await fetch(base + route.path, {
        method: route.method,
        headers: { 'Content-Type': 'application/json', ...(role === 'guest' ? {} : { Authorization: 'Bearer test-identity' }) },
        body: route.body ? JSON.stringify(route.body) : undefined,
      });
      expect(response.status).toBe(role === 'guest' ? 401 : 403);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      expect(await response.text()).not.toContain('INTERNAL BUILD RECORD');
    }
    expect(state.reads).toBe(0);
  });

  it.each(['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'])('preserves authorized %s workflows', async (role) => {
    state.role = role;
    state.reads = 0;
    for (const route of routes) {
      const response = await fetch(base + route.path, {
        method: route.method,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-identity' },
        body: route.body ? JSON.stringify(route.body) : undefined,
      });
      expect(response.status).toBe(route.method === 'POST' ? 201 : 200);
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
    expect(state.reads).toBe(4);
  });
});
