// ============================================================
// D-25 regression tests — API-key routes (AUTHZ-17).
//
// Session 8/9 finding: GET /api-keys, /api-keys/:id and /api-keys/prefix/:keyPrefix
// were registered before the authenticate guard, so they were public and returned
// full rows including key_hash.
//
// Requirements tested:
//   1. Unauthenticated list and retrieval requests are rejected before the service runs.
//   2. Authenticated responses use an explicit allow-list; key_hash and unlisted
//      columns are never returned (also for create, update and delete responses).
//
// Residual, NOT covered here (needs an owner decision): any authenticated caller can
// still read API-key metadata across tenants, because the service uses the
// SUPER_ADMIN platform context. See docs/ops/session-9/04-….
//
// Runs WITHOUT a database: Prisma, the identity-lookup transaction and the
// API-key service are replaced. The real routes, controller, projection and the
// real authenticate middleware are exercised.
// ============================================================

import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  role: 'ADMIN',
  apiKeyCalls: [] as string[],
  // A row as Prisma returns it, including key_hash and a column not on the allow-list.
  row: {
    id: 7,
    tenant_id: 2,
    user_id: 9,
    name: 'Partner key',
    key_hash: 'SECRET-HASH-VALUE-d25',
    key_prefix: 'ab12cd34',
    scopes: ['products:read'],
    is_active: true,
    environment: 'PRODUCTION',
    rate_limit_per_min: null,
    quota_per_day: null,
    rotated_at: null,
    last_used_at: null,
    created_at: new Date('2026-11-01T00:00:00Z'),
    updated_at: new Date('2026-11-01T00:00:00Z'),
    internal_note: 'INTERNAL-ONLY-d25',
  },
}));

vi.mock('@prisma/client', () => ({ PrismaClient: class {}, Prisma: {} }));
vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));
vi.mock('../src/services/auth.service.js', () => ({ authIdentityContext: () => ({}) }));

// Keep the real AsyncLocalStorage and context helpers; replace only the transaction
// used for the identity lookup inside authenticate.
vi.mock('../src/config/database.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/config/database.js')>();
  return {
    ...actual,
    withTenantContext: async (_context: unknown, run: (db: unknown) => unknown) => run({
      user: {
        findUnique: async () => ({
          id: 1,
          account_status: 'ACTIVE',
          // Mandatory email verification (2026-12-14) rejects accounts whose
          // email_verified is falsy with 403 before any route guard runs.
          email_verified: true,
          tenant_id: 2,
          role_id: 3,
          role: { name: state.role },
        }),
      },
    }),
  };
});

vi.mock('../src/services/apiKey.service.js', () => ({
  createApiKey: async () => { state.apiKeyCalls.push('create'); return { ...state.row }; },
  listApiKeys: async () => { state.apiKeyCalls.push('list'); return [{ ...state.row }]; },
  getApiKey: async () => { state.apiKeyCalls.push('get'); return { ...state.row }; },
  getApiKeyByPrefix: async () => { state.apiKeyCalls.push('prefix'); return { ...state.row }; },
  updateApiKey: async () => { state.apiKeyCalls.push('update'); return { ...state.row }; },
  deleteApiKey: async () => { state.apiKeyCalls.push('delete'); return { ...state.row }; },
}));

import { apiKeyRoutes } from '../src/routes/apiKey.routes.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { signAccessToken } from '../src/utils/token.js';

const FORGED_HEADERS = {
  'x-service-identity': 'realtime.outbox',
  'x-tenant-role': 'SUPER_ADMIN',
};

let server: Server;
let base: string;

async function call(method: string, path: string, opts: { token?: boolean; headers?: Record<string, string>; body?: unknown } = {}) {
  const token = opts.token ? signAccessToken({ userId: 1, email: 'd25@example.test', roleId: 3, roleName: 'ADMIN' }) : undefined;
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(opts.headers ?? {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, text, body: text ? JSON.parse(text) : null };
}

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api-keys', apiKeyRoutes);
  app.use(globalErrorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('D-25 API-key routes require authentication (AUTHZ-17)', () => {
  const unauthenticatedReads = [
    ['GET', '/api-keys'],
    ['GET', '/api-keys?isActive=false'],
    ['GET', '/api-keys/7'],
    ['GET', '/api-keys/prefix/ab12cd34'],
  ] as const;

  for (const [method, path] of unauthenticatedReads) {
    it(`${method} ${path} without a token is rejected and never reaches the service`, async () => {
      state.apiKeyCalls.length = 0;
      const plain = await call(method, path);
      const forged = await call(method, path, { headers: FORGED_HEADERS });
      expect(plain.status).toBe(401);
      expect(forged.status).toBe(401);
      expect(plain.text).not.toContain('SECRET-HASH-VALUE-d25');
      expect(forged.text).not.toContain('SECRET-HASH-VALUE-d25');
      expect(state.apiKeyCalls).toEqual([]);
    });
  }

  it('unauthenticated writes remain rejected', async () => {
    state.apiKeyCalls.length = 0;
    const created = await call('POST', '/api-keys', { body: { userId: 1, name: 'x', keyHash: 'h', keyPrefix: 'abcdefgh' } });
    const updated = await call('PATCH', '/api-keys/7', { body: { name: 'x' } });
    const removed = await call('DELETE', '/api-keys/7');
    expect([created.status, updated.status, removed.status]).toEqual([401, 401, 401]);
    expect(state.apiKeyCalls).toEqual([]);
  });
});

describe('D-25 API-key responses never include key_hash or unlisted fields', () => {
  const authenticatedReads = [
    '/api-keys',
    '/api-keys/7',
    '/api-keys/prefix/ab12cd34',
  ];

  for (const path of authenticatedReads) {
    it(`GET ${path} with a valid token returns only the public projection`, async () => {
      state.apiKeyCalls.length = 0;
      const result = await call('GET', path, { token: true });
      expect(result.status).toBe(200);
      const rows = Array.isArray(result.body.data) ? result.body.data : [result.body.data];
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row).not.toHaveProperty('key_hash');
        expect(row).not.toHaveProperty('internal_note');
        expect(row).toMatchObject({ id: 7, name: 'Partner key', key_prefix: 'ab12cd34', is_active: true });
      }
      expect(result.text).not.toContain('SECRET-HASH-VALUE-d25');
      expect(result.text).not.toContain('INTERNAL-ONLY-d25');
    });
  }

  it('non-administrator roles are denied (F-03 tightening)', async () => {
    state.role = 'CUSTOMER';
    try {
      expect((await call('GET', '/api-keys', { token: true })).status).toBe(403);
      expect((await call('GET', '/api-keys/7', { token: true })).status).toBe(403);
      expect((await call('DELETE', '/api-keys/7', { token: true })).status).toBe(403);
    } finally {
      state.role = 'ADMIN';
    }
  });

  it('POST create response also omits key_hash', async () => {
    const result = await call('POST', '/api-keys', {
      token: true,
      body: { userId: 1, name: 'Partner key', keyHash: 'SECRET-HASH-VALUE-d25', keyPrefix: 'ab12cd34' },
    });
    expect(result.status).toBe(201);
    expect(result.text).not.toContain('SECRET-HASH-VALUE-d25');
    expect(result.body.data).not.toHaveProperty('key_hash');
  });

  it('PATCH and DELETE responses also omit key_hash', async () => {
    const patched = await call('PATCH', '/api-keys/7', { token: true, body: { name: 'Partner key' } });
    const removed = await call('DELETE', '/api-keys/7', { token: true });
    expect(patched.status).toBe(200);
    expect(removed.status).toBe(200);
    expect(patched.text).not.toContain('SECRET-HASH-VALUE-d25');
    expect(removed.text).not.toContain('SECRET-HASH-VALUE-d25');
  });
});
