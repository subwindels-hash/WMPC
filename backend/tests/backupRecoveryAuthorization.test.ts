import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ role: 'ADMIN', called: 0 }));

vi.mock('@prisma/client', () => ({ PrismaClient: class {}, Prisma: {} }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));
vi.mock('../src/config/database.js', () => ({
  withTenantContext: async (_context: unknown, run: (tx: unknown) => unknown) => run({
    // email_verified: the mandatory-verification gate (2026-12-14) 403s any
    // authenticated row without it before the role guard is reached.
    user: { findUnique: async () => ({ id: 1, account_status: 'ACTIVE', email_verified: true, tenant_id: null, auth_token_version: 1, role_id: 1, role: { name: state.role } }) },
    auditLog: { create: async () => ({}) },
  }),
  tenantContextStorage: { run: (_context: unknown, callback: () => void) => callback() },
  withTenantId: (data: unknown) => data,
  getServiceContext: () => ({}),
}));
vi.mock('../src/controllers/backupRecovery.controller.js', () => ({
  listBackups: (_req: unknown, res: express.Response) => res.json({ success: true }),
  createBackup: (_req: unknown, res: express.Response) => res.json({ success: true }),
  testRestore: (_req: unknown, res: express.Response) => {
    state.called++;
    res.json({ success: true });
  },
  createDrPlan: (_req: unknown, res: express.Response) => res.json({ success: true }),
  listHa: (_req: unknown, res: express.Response) => res.json({ success: true }),
  failover: (_req: unknown, res: express.Response) => res.json({ success: true }),
}));

import { backupRecoveryRoutes } from '../src/routes/backupRecovery.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/token.js';

let server: Server;
let base: string;

async function call(role?: string) {
  if (role) state.role = role;
  const token = role
    ? signAccessToken({ userId: 1, email: 'operator@example.test', roleId: 1, roleName: role, tokenVersion: 1 })
    : undefined;
  const response = await fetch(`${base}/records/7/test-restore`, {
    method: 'POST',
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  return response.status;
}

beforeAll(async () => {
  const app = express();
  app.use('/backup', backupRecoveryRoutes);
  app.use(globalErrorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}/backup`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

it('requires authentication and an administrator role for restore preflight', async () => {
  state.called = 0;
  expect(await call()).toBe(401);
  expect(await call('CUSTOMER')).toBe(403);
  expect(await call('VENDOR')).toBe(403);
  expect(state.called).toBe(0);
  expect(await call('ADMIN')).toBe(200);
  expect(state.called).toBe(1);
});
