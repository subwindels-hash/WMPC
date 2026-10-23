import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// ============================================================================
// No demo authentication — verification
//
// 1. Behavioural: the REAL auth routes, RBAC middleware and Super Admin route
//    guard run against an in-memory identity store. Credentials that used to be
//    documented demo logins are rejected; real credentials work; roles are read
//    from the database (never from the token or the URL); Admin cannot reach
//    Super Admin resources; logout / refresh rotation / token expiry hold.
// 2. Static: no demo credential, demo seeder, demo-auth flag, or demo-only
//    endpoint exists in the backend source, seeds, scripts, env templates or
//    npm scripts — and the seed / startup path creates no user accounts.
// ============================================================================

const { db } = vi.hoisted(() => {
  type Row = Record<string, any>;
  const state = {
    users: [] as Row[],
    refreshTokens: [] as Row[],
    nextTokenId: 1,
  };
  const roleByName = (name: string) => ({ name });

  const user = {
    findUnique: async ({ where }: { where: { email?: string; id?: number } }) => {
      const found = state.users.find((u) => (where.email != null ? u.email === where.email : u.id === where.id));
      return found ? { ...found, role: roleByName(found.roleName) } : null;
    },
    update: async () => ({}),
    count: async () => 0,
  };
  const refreshToken = {
    create: async ({ data }: { data: Row }) => {
      const row = { id: state.nextTokenId++, is_revoked: false, ...data };
      state.refreshTokens.push(row);
      return row;
    },
    findMany: async ({ where }: { where: Row }) =>
      state.refreshTokens.filter((t) => t.user_id === where.user_id && (where.is_revoked === undefined || t.is_revoked === where.is_revoked)),
    update: async ({ where, data }: { where: { id: number }; data: Row }) => {
      const row = state.refreshTokens.find((t) => t.id === where.id)!;
      Object.assign(row, data);
      return row;
    },
    updateMany: async ({ where, data }: { where: Row; data: Row }) => {
      state.refreshTokens.filter((t) => t.user_id === where.user_id).forEach((t) => Object.assign(t, data));
      return { count: 0 };
    },
  };
  const models: Record<string, unknown> = { user, refreshToken };
  // Any other model (login_activity, audit_log, …) is a write-only no-op.
  const fake = new Proxy(models, {
    get: (target, prop: string) =>
      prop in target
        ? target[prop]
        : new Proxy({}, { get: () => async () => ({}) }),
  });
  return { db: Object.assign(fake as any, { state }) };
});

vi.mock('../src/config/database.js', () => ({
  prisma: db,
  withTenantId: (data: unknown) => data,
  withTenantContext: async (_ctx: unknown, cb: (tx: unknown) => unknown) => cb(db),
  getServiceContext: () => ({}),
  runWithTenantContext: async (_ctx: unknown, cb: () => unknown) => cb(),
  tenantContextStorage: { run: (_ctx: unknown, cb: () => unknown) => cb(), getStore: () => undefined },
}));
// Bot protection is an unrelated, default-off control; it reads provider config from the DB.
vi.mock('../src/services/authProviders/botProtection.service.js', () => ({
  requireBotProtection: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import { hashPassword } from '../src/utils/hash.js';
import { signAccessToken } from '../src/utils/token.js';
import { authRoutes } from '../src/routes/auth.routes.js';
import { superAdminConfigurationRoutes } from '../src/routes/superAdminConfiguration.routes.js';
import { authenticate } from '../src/middleware/auth.middleware.js';
import { requireRoles } from '../src/middleware/rbac.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { bootstrapSuperAdminSchema, registerSchema } from '../src/controllers/auth.controller.js';

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

const ROLES = ['VENDOR', 'DELIVERY', 'ADMIN', 'SUPER_ADMIN'] as const;
type Role = (typeof ROLES)[number];

/** Fixture passwords are generated per run — nothing here is a reusable credential. */
const passwords: Record<Role, string> = {
  VENDOR: `v-${Math.random().toString(36).slice(2)}-Aa1!`,
  DELIVERY: `d-${Math.random().toString(36).slice(2)}-Aa1!`,
  ADMIN: `a-${Math.random().toString(36).slice(2)}-Aa1!`,
  SUPER_ADMIN: `s-${Math.random().toString(36).slice(2)}-Aa1!`,
};
const userIds: Record<Role, number> = { VENDOR: 11, DELIVERY: 12, ADMIN: 13, SUPER_ADMIN: 14 };
const emailFor = (role: Role) => `${role.toLowerCase().replace('_', '-')}.fixture@example.test`;

/** The credentials that earlier versions of this repo advertised as demo logins. */
const FORMER_DEMO_LOGINS: Array<[string, string]> = [
  ['superadmin@windels.com', 'SuperAdmin@2024'],
  ['vendor@windels.com', 'Vendor@2024'],
  ['delivery@windels.com', 'Delivery@2024'],
  ['customer@windels.com', 'Customer@2024'],
  ['vendor@windels.test', 'Password123!'],
  ['delivery@windels.test', 'Password123!'],
  ['admin@windels.test', 'Password123!'],
  ['superadmin@windels.test', 'Password123!'],
  ['controladmin@windels.test', 'Password123!'],
  ['admin@wmpc.demo', 'demo1234'],
  ['vendor@wmpc.demo', 'demo1234'],
  ['delivery@wmpc.demo', 'demo1234'],
];

let server: http.Server;
let base = '';

beforeAll(async () => {
  for (const role of ROLES) {
    db.state.users.push({
      id: userIds[role],
      email: emailFor(role),
      password_hash: await hashPassword(passwords[role]),
      first_name: 'Fixture',
      last_name: role,
      avatar_url: null,
      account_status: 'ACTIVE',
      two_factor_enabled: false,
      tenant_id: null,
      role_id: userIds[role],
      roleName: role,
    });
  }
  db.state.users.push({
    id: 99,
    email: 'suspended.vendor@example.test',
    password_hash: await hashPassword('Suspended-Pass-1!'),
    first_name: 'Sus',
    last_name: 'Pended',
    avatar_url: null,
    account_status: 'SUSPENDED',
    two_factor_enabled: false,
    tenant_id: null,
    role_id: 1,
    roleName: 'VENDOR',
  });

  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/super-admin', superAdminConfigurationRoutes);
  // Generic guarded probes, one per portal, built from the real middleware.
  app.get('/api/v1/probe/vendor', authenticate, requireRoles('VENDOR'), (_req, res) => res.json({ ok: true }));
  app.get('/api/v1/probe/delivery', authenticate, requireRoles('DELIVERY'), (_req, res) => res.json({ ok: true }));
  app.get('/api/v1/probe/admin', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), (_req, res) => res.json({ ok: true }));
  app.get('/api/v1/probe/super-admin', authenticate, requireRoles('SUPER_ADMIN'), (_req, res) => res.json({ ok: true }));
  app.use(globalErrorHandler);

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function call(method: string, url: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts.headers ?? {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

const login = (email: string, password: string) => call('POST', '/auth/login', { body: { email, password } });

// ---------------------------------------------------------------------------
// 1. Behaviour
// ---------------------------------------------------------------------------

describe('production login flow rejects every former demo credential', () => {
  it.each(FORMER_DEMO_LOGINS)('%s is not an account that can sign in', async (email, password) => {
    const res = await login(email, password);
    expect(res.status).toBe(401);
    expect(res.json.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.json.data).toBeUndefined();
  });

  it('exposes no demo / quick-login / impersonation endpoint', async () => {
    for (const p of ['/auth/demo', '/auth/demo-login', '/auth/quick-login', '/auth/dev-login', '/auth/impersonate', '/auth/login-as']) {
      for (const method of ['GET', 'POST']) {
        const res = await call(method, p, { body: method === 'POST' ? { role: 'SUPER_ADMIN' } : undefined });
        expect(res.status, `${method} ${p}`).toBe(404);
      }
    }
  });

  it('ignores demo flags in the query string, body, cookie and headers', async () => {
    const res = await call('POST', '/auth/login?demo=1&demoMode=true&role=SUPER_ADMIN&bypass=1', {
      body: { email: 'superadmin@windels.com', password: 'anything', demo: true, demoMode: true, role: 'SUPER_ADMIN', roleName: 'SUPER_ADMIN' },
      headers: { 'x-demo': 'true', 'x-demo-mode': '1', 'x-auth-bypass': '1', cookie: 'demo=1; wmpc_demo=1' },
    });
    expect(res.status).toBe(401);

    const probe = await call('GET', '/super-admin/configuration?demo=1', {
      headers: { 'x-demo': 'true', 'x-role': 'SUPER_ADMIN', cookie: 'demo=1; role=SUPER_ADMIN' },
    });
    expect(probe.status).toBe(401);
  });
});

describe('real credentials authenticate; invalid ones do not', () => {
  it.each(ROLES)('%s signs in with valid credentials and receives that role', async (role) => {
    const res = await login(emailFor(role), passwords[role]);
    expect(res.status).toBe(200);
    expect(res.json.data.user.roleName).toBe(role);
    expect(typeof res.json.data.accessToken).toBe('string');
    expect(typeof res.json.data.refreshToken).toBe('string');
  });

  it.each(ROLES)('%s with a wrong password is rejected with no tokens', async (role) => {
    const res = await login(emailFor(role), `${passwords[role]}-wrong`);
    expect(res.status).toBe(401);
    expect(res.json.error.code).toBe('INVALID_CREDENTIALS');
    expect(JSON.stringify(res.json)).not.toMatch(/accessToken|refreshToken/);
  });

  it('an unknown email and a wrong password are indistinguishable', async () => {
    const unknown = await login('nobody@example.test', 'whatever-123');
    const wrong = await login(emailFor('VENDOR'), 'whatever-123');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.json.error.message).toBe(wrong.json.error.message);
  });

  it('a correct password on a suspended account is refused', async () => {
    const res = await login('suspended.vendor@example.test', 'Suspended-Pass-1!');
    expect(res.status).toBe(403);
    expect(res.json.error.code).toBe('ACCOUNT_INACTIVE');
  });

  it('selecting a role in the request cannot change the role issued', async () => {
    const res = await call('POST', '/auth/login', {
      body: { email: emailFor('VENDOR'), password: passwords.VENDOR, roleName: 'SUPER_ADMIN', role: 'SUPER_ADMIN' },
    });
    expect(res.status).toBe(200);
    expect(res.json.data.user.roleName).toBe('VENDOR');
  });
});

describe('protected APIs reject unauthenticated and malformed credentials', () => {
  const PROTECTED = ['/probe/vendor', '/probe/delivery', '/probe/admin', '/probe/super-admin', '/super-admin/configuration'];

  it.each(PROTECTED)('GET %s without a token → 401', async (url) => {
    expect((await call('GET', url)).status).toBe(401);
  });

  it('POST /auth/logout without a token → 401', async () => {
    expect((await call('POST', '/auth/logout', { body: {} })).status).toBe(401);
  });

  it('garbage, wrongly-signed and "none"-style tokens → 401', async () => {
    const forged = jwt.sign({ userId: userIds.SUPER_ADMIN, email: 'x@y.z', roleId: 1, roleName: 'SUPER_ADMIN' }, 'not-the-server-secret-0000000000');
    expect((await call('GET', '/probe/super-admin', { token: 'not-a-jwt' })).status).toBe(401);
    expect((await call('GET', '/probe/super-admin', { token: forged })).status).toBe(401);
    const unsigned = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ userId: userIds.SUPER_ADMIN, roleName: 'SUPER_ADMIN' }),
    ).toString('base64url')}.`;
    expect((await call('GET', '/probe/super-admin', { token: unsigned })).status).toBe(401);
  });

  it('an expired access token is rejected (session expiration)', async () => {
    const expired = jwt.sign(
      { userId: userIds.ADMIN, email: emailFor('ADMIN'), roleId: userIds.ADMIN, roleName: 'ADMIN' },
      process.env.JWT_ACCESS_SECRET as string,
      { expiresIn: -60 },
    );
    const res = await call('GET', '/probe/admin', { token: expired });
    expect(res.status).toBe(401);
    expect(res.json.error.code).toBe('TOKEN_EXPIRED');
  });

  it('a valid token for a suspended or deleted account is rejected', async () => {
    const suspended = signAccessToken({ userId: 99, email: 'suspended.vendor@example.test', roleId: 1, roleName: 'VENDOR' });
    const deleted = signAccessToken({ userId: 4040, email: 'gone@example.test', roleId: 1, roleName: 'VENDOR' });
    expect((await call('GET', '/probe/vendor', { token: suspended })).status).toBe(401);
    expect((await call('GET', '/probe/vendor', { token: deleted })).status).toBe(401);
  });
});

describe('server-side role-based authorization', () => {
  const MATRIX: Array<[string, Role[]]> = [
    ['/probe/vendor', ['VENDOR']],
    ['/probe/delivery', ['DELIVERY']],
    ['/probe/admin', ['ADMIN', 'SUPER_ADMIN']],
    ['/probe/super-admin', ['SUPER_ADMIN']],
  ];

  const tokens = {} as Record<Role, string>;
  beforeAll(async () => {
    for (const role of ROLES) tokens[role] = (await login(emailFor(role), passwords[role])).json.data.accessToken;
  });

  for (const [url, allowed] of MATRIX) {
    for (const role of ROLES) {
      const expected = allowed.includes(role) ? 200 : 403;
      it(`${role} → GET ${url} → ${expected}`, async () => {
        expect((await call('GET', url, { token: tokens[role] })).status).toBe(expected);
      });
    }
  }

  it('ADMIN cannot obtain Super Admin resources, including the real configuration API', async () => {
    const overview = await call('GET', '/super-admin/configuration', { token: tokens.ADMIN });
    expect(overview.status).toBe(403);
    expect(overview.json.error.code).toBe('FORBIDDEN');
    const write = await call('PUT', '/super-admin/configuration/secrets/some.key', { token: tokens.ADMIN, body: { value: 'x' } });
    expect(write.status).toBe(403);
    for (const role of ['VENDOR', 'DELIVERY'] as const) {
      expect((await call('GET', '/super-admin/configuration', { token: tokens[role] })).status).toBe(403);
    }
  });

  it('role claims in the token are not trusted — the database role decides', async () => {
    // A token whose payload CLAIMS super admin for an account that is an ADMIN.
    const inflated = signAccessToken({ userId: userIds.ADMIN, email: emailFor('ADMIN'), roleId: userIds.SUPER_ADMIN, roleName: 'SUPER_ADMIN' });
    expect((await call('GET', '/probe/super-admin', { token: inflated })).status).toBe(403);
    expect((await call('GET', '/super-admin/configuration', { token: inflated })).status).toBe(403);
  });

  it('role-selecting headers / query strings cannot elevate a normal Admin', async () => {
    const res = await call('GET', '/probe/super-admin?role=SUPER_ADMIN&roleName=SUPER_ADMIN', {
      token: tokens.ADMIN,
      headers: { 'x-role': 'SUPER_ADMIN', 'x-user-role': 'SUPER_ADMIN', 'x-tenant-role': 'SUPER_ADMIN', 'x-service-identity': 'auth.identity' },
    });
    expect(res.status).toBe(403);
  });

  it('self-registration can never create Admin or Super Admin accounts', async () => {
    const base = { email: 'new@example.test', password: 'a-strong-pass-1', firstName: 'A', lastName: 'B' };
    for (const roleName of ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN']) {
      expect(registerSchema.safeParse({ ...base, roleName }).success).toBe(false);
      const res = await call('POST', '/auth/register', { body: { ...base, roleName } });
      expect(res.status).toBe(400);
    }
    // The bootstrap path needs the explicit literal flag, and the service refuses once a Super Admin exists.
    expect(bootstrapSuperAdminSchema.safeParse(base).success).toBe(false);
  });
});

describe('logout and refresh-token rotation remain functional', () => {
  it('logout revokes the refresh token; it cannot be used again', async () => {
    const session = (await login(emailFor('VENDOR'), passwords.VENDOR)).json.data;
    const out = await call('POST', '/auth/logout', { token: session.accessToken, body: { refreshToken: session.refreshToken } });
    expect(out.status).toBe(200);
    const reuse = await call('POST', '/auth/refresh-token', { body: { refreshToken: session.refreshToken } });
    expect(reuse.status).toBe(401);
    expect(reuse.json.error.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('a refresh token is single-use (rotation): the old one dies, the new one works', async () => {
    const session = (await login(emailFor('DELIVERY'), passwords.DELIVERY)).json.data;
    const rotated = await call('POST', '/auth/refresh-token', { body: { refreshToken: session.refreshToken } });
    expect(rotated.status).toBe(200);
    expect(rotated.json.data.refreshToken).not.toBe(session.refreshToken);
    expect((await call('POST', '/auth/refresh-token', { body: { refreshToken: session.refreshToken } })).status).toBe(401);
    expect((await call('POST', '/auth/refresh-token', { body: { refreshToken: rotated.json.data.refreshToken } })).status).toBe(200);
  });

  it('an access token is not accepted as a refresh token', async () => {
    const session = (await login(emailFor('ADMIN'), passwords.ADMIN)).json.data;
    expect((await call('POST', '/auth/refresh-token', { body: { refreshToken: session.accessToken } })).status).toBe(401);
  });
});

// ---------------------------------------------------------------------------
// 2. Static guarantees about the repository
// ---------------------------------------------------------------------------

const backendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendRoot, '..');
const SELF = path.relative(backendRoot, __filename);

function walk(dir: string, filter: (file: string) => boolean, skip = new Set(['node_modules', 'dist', '.git', 'uploads-test'])): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, filter, skip));
    else if (filter(full)) out.push(full);
  }
  return out;
}
const read = (file: string) => fs.readFileSync(file, 'utf8');

/** Shared demo passwords and the specific demo identities that carried them. */
const DEMO_CREDENTIAL_LITERALS = [
  'SuperAdmin@2024',
  'Vendor@2024',
  'Delivery@2024',
  'Customer@2024',
  'Password123!',
  'demo1234',
  ...['superadmin', 'vendor', 'foodvendor', 'delivery', 'customer', 'customer2', 'admin', 'controladmin', 'testcustomer'].flatMap((n) => [
    `${n}@windels.com`,
    `${n}@windels.test`,
    `${n}@wmpc.demo`,
  ]),
];

describe('repository contains no demo credentials, demo seeders or demo-auth switches', () => {
  it('backend source, seeds and scripts embed no known demo credential', () => {
    const files = [
      ...walk(path.join(backendRoot, 'src'), (f) => /\.(ts|js|mjs)$/.test(f)),
      ...walk(path.join(backendRoot, 'prisma'), (f) => /\.(ts|mjs|sql)$/.test(f)),
      ...walk(path.join(backendRoot, 'scripts'), (f) => /\.(ts|mjs|cjs|js|sh)$/.test(f)),
    ];
    const offenders = files
      .filter((f) => DEMO_CREDENTIAL_LITERALS.some((lit) => read(f).includes(lit)))
      .map((f) => path.relative(backendRoot, f));
    expect(offenders).toEqual([]);
  });

  it('the demo-account seeder and its npm scripts are gone', () => {
    expect(fs.existsSync(path.join(backendRoot, 'scripts/seed-demo-accounts.mjs'))).toBe(false);
    const scripts = JSON.parse(read(path.join(backendRoot, 'package.json'))).scripts as Record<string, string>;
    for (const [name, cmd] of Object.entries(scripts)) {
      expect(`${name} ${cmd}`, name).not.toMatch(/demo/i);
    }
    const rootScripts = JSON.parse(read(path.join(repoRoot, 'package.json'))).scripts as Record<string, string>;
    for (const [name, cmd] of Object.entries(rootScripts)) {
      expect(`${name} ${cmd}`, name).not.toMatch(/demo/i);
    }
  });

  it('the main seed (the only seed run on a fresh install) creates no users and sets no passwords', () => {
    const seed = read(path.join(backendRoot, 'prisma/seed.ts'));
    expect(seed).not.toMatch(/\buser\.(create|upsert|createMany)\b/);
    expect(seed).not.toMatch(/password_hash|bcrypt|hashPassword/);
    expect(seed).not.toMatch(/vendorProfile\.(create|upsert)/);
  });

  it('the staging seed and professional-services seed create no usable shared password', () => {
    const staging = read(path.join(backendRoot, 'scripts/seed-staging.mjs'));
    expect(staging).not.toMatch(/password_hash|bcrypt|hashPassword/);
    const services = read(path.join(backendRoot, 'scripts/seed-professional-services.ts'));
    expect(services).toMatch(/randomBytes\(/);
    expect(services).not.toMatch(/const PASSWORD\s*=/);
    expect(services).toMatch(/NODE_ENV === 'production'/);
  });

  it('only the audited code paths can create a user row; none run at application startup', () => {
    const creators = walk(path.join(backendRoot, 'src'), (f) => f.endsWith('.ts'))
      .filter((f) => /\.user\.(create|createMany|upsert)\s*\(/.test(read(f)))
      .map((f) => path.relative(path.join(backendRoot, 'src'), f).split(path.sep).join('/'))
      .sort();
    // register + first-sign-in flows (email, OAuth, Telegram, WhatsApp) and the first-run Super Admin
    // bootstrap / Super-Admin-created staff. A new entry here must be reviewed for default accounts.
    expect(creators).toEqual([
      'services/admin.service.ts',
      'services/auth.service.ts',
      'services/authProviders/oauthFlow.service.ts',
      'services/telegram/telegram.identity.service.ts',
      'services/whatsapp/whatsApp.identity.service.ts',
    ]);
    for (const startup of ['index.ts', 'worker.ts']) {
      expect(read(path.join(backendRoot, 'src', startup)), startup).not.toMatch(
        /\.user\.(create|upsert)|seedDemo|seed-demo|bootstrapFirstSuperAdmin|hashPassword/,
      );
    }
  });

  it('no demo-authentication switch exists in config, env templates, routes or middleware', () => {
    const envNames = /(DEMO|QUICK_?LOGIN|DEV_?LOGIN|AUTO_?LOGIN|AUTH_?BYPASS|BYPASS_?AUTH|SKIP_?AUTH|DISABLE_?AUTH|FAKE_?AUTH)/i;
    for (const rel of ['.env.example', 'backend/.env.example', 'frontend/.env.example', 'mobile/.env.example', 'docker-compose.yml']) {
      const file = path.join(repoRoot, rel);
      if (fs.existsSync(file)) expect(read(file), rel).not.toMatch(envNames);
    }
    const srcFiles = walk(path.join(backendRoot, 'src'), (f) => f.endsWith('.ts'));
    const offenders: string[] = [];
    for (const f of srcFiles) {
      const text = read(f);
      if (/process\.env\.[A-Z_]*(DEMO|QUICK_?LOGIN|DEV_?LOGIN|AUTO_?LOGIN|AUTH_?BYPASS|BYPASS_?AUTH|SKIP_?AUTH|DISABLE_?AUTH)/i.test(text)) offenders.push(`${path.relative(backendRoot, f)} (env switch)`);
      if (/req\.(query|body|cookies|headers)(\.|\[['"])(x-)?demo/i.test(text)) offenders.push(`${path.relative(backendRoot, f)} (request switch)`);
      if (/['"`]\/(demo|quick|dev)[-_]?login/i.test(text)) offenders.push(`${path.relative(backendRoot, f)} (demo route)`);
    }
    expect(offenders).toEqual([]);
  });

  it('this guard itself is the only backend test that names the former demo logins', () => {
    const holders = walk(path.join(backendRoot, 'tests'), (f) => f.endsWith('.ts'))
      .filter((f) => DEMO_CREDENTIAL_LITERALS.some((lit) => read(f).includes(lit)))
      .map((f) => path.relative(backendRoot, f));
    expect(holders.filter((f) => f !== SELF)).toEqual([]);
  });
});
