import http from 'node:http';
import express from 'express';
import { expect, vi } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { tenantMiddleware } from '../src/middleware/tenant.middleware.js';
import { databaseContextMiddleware } from '../src/middleware/databaseContext.middleware.js';
import { globalErrorHandler } from '../src/middleware/errorHandler.js';
import { visitorIntelligenceRoutes } from '../src/routes/visitorIntelligence.routes.js';
import { signAccessToken } from '../src/utils/token.js';
import * as tracking from '../src/services/visitorTracking.service.js';
import * as analytics from '../src/services/visitorAnalytics.service.js';

// ============================================================
// Visitor Intelligence — live PostgreSQL RLS + HTTP access.
//
// Proves, against a real migrated database (not a mock):
//   1. tenant isolation on the visitor tables (FORCE RLS);
//   2. the tracking write path stores hashed identifiers only;
//   3. duplicate heartbeats do not create duplicate sessions;
//   4. the admin endpoints are role-gated server-side, including
//      Super Admin-only configuration writes.
//
// Gated by WMPC_RUN_DB_TESTS=1 (tests/dbGate.ts): skipped offline
// rather than faked.
// ============================================================

const db = tenantPrisma();
const tag = `visitor-${uniq()}`;
const SESSION_KEY = `${tag}-session-0001`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
const VISITOR_KEY = `${tag}-visitor-0001`.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

let server: http.Server;
let base: string;
let tenantA = 0;
let tenantB = 0;
const userIds: Record<'ADMIN' | 'CUSTOMER' | 'SUPER_ADMIN', number> = { ADMIN: 0, CUSTOMER: 0, SUPER_ADMIN: 0 };

const tenantContext = (tenantId: number, platformRole: string | null = null): RequestContext => ({
  tenantId,
  userId: null,
  platformRole,
  tenantRole: null,
  serviceIdentity: 'visitor-rls-test',
  requestId: undefined,
});

async function call(method: string, path: string, roleName?: keyof typeof userIds, body?: unknown) {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (roleName) {
    const token = signAccessToken({
      tokenVersion: 0,
      userId: userIds[roleName],
      email: `${tag}-${roleName}@example.test`,
      roleId: 0,
      roleName,
    });
    headers.authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return response.status;
}

describeDb('visitor intelligence RLS + access control', () => {
  beforeAllDb(async () => {
    // Two tenants so isolation has something to isolate between.
    tenantA = (await db.tenant.create({ data: { name: `${tag}-a`, slug: `${tag}-a` } })).id;
    tenantB = (await db.tenant.create({ data: { name: `${tag}-b`, slug: `${tag}-b` } })).id;

    for (const roleName of ['ADMIN', 'CUSTOMER', 'SUPER_ADMIN'] as const) {
      const role = await db.role.findUniqueOrThrow({ where: { name: roleName } });
      const user = await db.user.create({
        data: {
          tenant_id: roleName === 'SUPER_ADMIN' ? null : tenantA,
          email: `${tag}-${roleName}@example.test`,
          password_hash: 'not-a-login-hash',
          first_name: 'Visitor',
          last_name: roleName,
          role_id: role.id,
          account_status: 'ACTIVE',
          email_verified: true,
        },
        select: { id: true },
      });
      userIds[roleName] = user.id;
    }

    const app = express();
    app.use(express.json());
    app.use(tenantMiddleware);
    app.use(databaseContextMiddleware);
    app.use('/visitor-intelligence', visitorIntelligenceRoutes);
    app.use(globalErrorHandler);
    server = app.listen(0, '127.0.0.1');
    await new Promise<void>((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });

  afterAllDb(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await db.visitorActivity.deleteMany({ where: { visitor_key: { contains: tag } } });
    await db.visitorPageView.deleteMany({ where: { visitor_key: { contains: tag } } });
    await db.visitorLocation.deleteMany({ where: { visitor_key: { contains: tag } } });
    await db.visitorSession.deleteMany({ where: { session_key: { contains: tag } } });
    await db.user.deleteMany({ where: { id: { in: Object.values(userIds) } } });
    await db.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
  });

  itDb('registers a guest session with hashed identifiers under platform scope', async () => {
    const result = await runWithTenantContext(tenantContext(null, 'SUPER_ADMIN'), () =>
      tracking.trackVisitor({
        sessionKey: SESSION_KEY,
        visitorKey: VISITOR_KEY,
        path: '/products/1',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120',
      }),
    );
    expect(result.stored).toBe(true);

    const row = await db.visitorSession.findUniqueOrThrow({ where: { session_key: SESSION_KEY }, select: { visitor_key: true, ip_hash: true, country_iso2: true, role: true, status: true } });
    expect(row.visitor_key).not.toBe(VISITOR_KEY);
    expect(row.visitor_key).toMatch(/^[a-f0-9]{32}$/);
    expect(row.status).toBe('ONLINE');
    expect(row.role).toBe('GUEST');
  });

  itDb('does not create a second session row for a duplicate heartbeat', async () => {
    const before = await db.visitorSession.count({ where: { session_key: SESSION_KEY } });
    await runWithTenantContext(tenantContext(null, 'SUPER_ADMIN'), () =>
      tracking.trackVisitor({ sessionKey: SESSION_KEY, visitorKey: VISITOR_KEY, path: '/products/1', activity: 'heartbeat' }),
    );
    const after = await db.visitorSession.count({ where: { session_key: SESSION_KEY } });
    expect(after).toBe(before);
    expect(after).toBe(1);
  });

  itDb('keeps tenant A sessions invisible to tenant B under FORCE RLS', async () => {
    // A tenant-scoped session (as produced when X-Tenant-ID is present).
    await withTenantContext(tenantContext(tenantA), async () => {
      await db.visitorSession.create({
        data: {
          tenant_id: tenantA,
          visitor_key: `${tag}-tenant-a-hash`,
          session_key: `${tag}-tenant-a-session`,
          role: 'CUSTOMER',
          status: 'ONLINE',
        },
      });
    });

    const seenByB = await withTenantContext(tenantContext(tenantB), () =>
      db.visitorSession.findMany({ where: { session_key: `${tag}-tenant-a-session` } }),
    );
    expect(seenByB).toHaveLength(0);

    const seenByA = await withTenantContext(tenantContext(tenantA), () =>
      db.visitorSession.findMany({ where: { session_key: `${tag}-tenant-a-session` } }),
    );
    expect(seenByA).toHaveLength(1);

    const seenByPlatform = await withTenantContext(tenantContext(null, 'SUPER_ADMIN'), () =>
      db.visitorSession.count({ where: { session_key: { contains: tag } } }),
    );
    expect(seenByPlatform).toBeGreaterThanOrEqual(2);
  });

  itDb('rejects a tenant-B write onto a tenant-A row (WITH CHECK)', async () => {
    await expect(
      withTenantContext(tenantContext(tenantB), () =>
        db.visitorSession.updateMany({
          where: { session_key: `${tag}-tenant-a-session` },
          data: { status: 'OFFLINE' },
        }),
      ),
    ).resolves.toMatchObject({ count: 0 });
  });

  itDb('expires stale sessions through the guarded sweep', async () => {
    await withTenantContext(tenantContext(null, 'SUPER_ADMIN'), async () => {
      await db.visitorSession.updateMany({
        where: { session_key: { contains: tag } },
        data: { last_seen_at: new Date(Date.now() - 3600_000) },
      });
    });
    const expired = await tracking.expireStaleVisitorSessions(300);
    expect(expired).toBeGreaterThanOrEqual(1);
    const row = await db.visitorSession.findUniqueOrThrow({ where: { session_key: SESSION_KEY }, select: { status: true } });
    expect(row.status).toBe('OFFLINE');
  });

  itDb('ships the platform configuration row from the migration', async () => {
    const config = await db.visitorTrackingConfiguration.findUnique({ where: { scope_key: 'platform' } });
    expect(config).not.toBeNull();
    expect(config?.tracking_enabled).toBe(true);
    expect(config?.session_timeout_seconds).toBeGreaterThanOrEqual(30);
    expect(config?.heartbeat_interval_seconds).toBeGreaterThanOrEqual(10);
  });

  itDb('reads back a Super Admin configuration update', async () => {
    tracking.invalidateTrackingConfigCache();
    await analytics.updateTrackingConfig({ session_timeout_seconds: 600 }, userIds.SUPER_ADMIN);
    const adminView = await analytics.getTrackingConfigForAdmin();
    expect(adminView.session_timeout_seconds).toBe(600);
    // Restore the default for other runs.
    await analytics.updateTrackingConfig({ session_timeout_seconds: 300 }, userIds.SUPER_ADMIN);
    tracking.invalidateTrackingConfigCache();
  });

  // ---- HTTP access matrix ----

  itDb('rejects anonymous monitoring reads with 401', async () => {
    expect(await call('GET', '/visitor-intelligence/online')).toBe(401);
    expect(await call('GET', '/visitor-intelligence/map')).toBe(401);
    expect(await call('GET', '/visitor-intelligence/analytics')).toBe(401);
    expect(await call('GET', '/visitor-intelligence/config')).toBe(401);
  });

  itDb('rejects customers with 403 on every monitoring endpoint', async () => {
    expect(await call('GET', '/visitor-intelligence/online', 'CUSTOMER')).toBe(403);
    expect(await call('GET', '/visitor-intelligence/map', 'CUSTOMER')).toBe(403);
    expect(await call('GET', '/visitor-intelligence/analytics', 'CUSTOMER')).toBe(403);
    expect(await call('GET', '/visitor-intelligence/reports', 'CUSTOMER')).toBe(403);
  });

  itDb('allows ADMIN to read monitoring data but not configuration', async () => {
    expect(await call('GET', '/visitor-intelligence/online', 'ADMIN')).toBe(200);
    expect(await call('GET', '/visitor-intelligence/map', 'ADMIN')).toBe(200);
    expect(await call('GET', '/visitor-intelligence/analytics', 'ADMIN')).toBe(200);
    expect(await call('GET', '/visitor-intelligence/traffic-sources', 'ADMIN')).toBe(200);
    expect(await call('GET', '/visitor-intelligence/reports', 'ADMIN')).toBe(200);
    // Configuration is Super Admin only — reading included.
    expect(await call('GET', '/visitor-intelligence/config', 'ADMIN')).toBe(403);
    expect(await call('PUT', '/visitor-intelligence/config', 'ADMIN', { session_timeout_seconds: 120 })).toBe(403);
  });

  itDb('allows SUPER_ADMIN to read and write configuration', async () => {
    expect(await call('GET', '/visitor-intelligence/config', 'SUPER_ADMIN')).toBe(200);
    expect(await call('PUT', '/visitor-intelligence/config', 'SUPER_ADMIN', { session_timeout_seconds: 240 })).toBe(200);
    // Restore.
    await call('PUT', '/visitor-intelligence/config', 'SUPER_ADMIN', { session_timeout_seconds: 300 });
    tracking.invalidateTrackingConfigCache();
  });

  itDb('accepts an anonymous tracking heartbeat and reports the live config', async () => {
    const response = await fetch(`${base}/visitor-intelligence/track`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionKey: `${SESSION_KEY}-http`, visitorKey: VISITOR_KEY, path: '/', activity: 'heartbeat' }),
    });
    expect(response.status).toBe(201);
    const payload = (await response.json()) as { data: { stored: boolean; heartbeatIntervalSeconds: number } };
    expect(payload.data.stored).toBe(true);
    expect(payload.data.heartbeatIntervalSeconds).toBeGreaterThanOrEqual(10);
  });

  // Review finding M-2: Who's Online must label signed-in sessions
  // "Signed-in user" + account id and never return first/last names.
  itDb('hides signed-in personal names from the Who\u2019s Online projection', async () => {
    const namedKey = `${SESSION_KEY}-named`;
    const customerToken = signAccessToken({
      tokenVersion: 0,
      userId: userIds.CUSTOMER,
      email: `${tag}-CUSTOMER@example.test`,
      roleId: 0,
      roleName: 'CUSTOMER',
    });
    const track = await fetch(`${base}/visitor-intelligence/track`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${customerToken}` },
      body: JSON.stringify({ sessionKey: namedKey, visitorKey: VISITOR_KEY, path: '/', activity: 'heartbeat' }),
    });
    expect(track.status).toBe(201);

    const adminToken = signAccessToken({
      tokenVersion: 0,
      userId: userIds.ADMIN,
      email: `${tag}-ADMIN@example.test`,
      roleId: 0,
      roleName: 'ADMIN',
    });
    const online = await fetch(`${base}/visitor-intelligence/online`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(online.status).toBe(200);
    const raw = await online.text();
    // The seeded first name ("Visitor") must not appear anywhere in the payload.
    expect(raw).not.toContain('Visitor');
    const payload = JSON.parse(raw) as { data: { sessions: Array<{ user: string; accountId: number | null }> } };
    const named = payload.data.sessions.find((s) => s.accountId === userIds.CUSTOMER);
    expect(named).toBeDefined();
    expect(named!.user).toBe('Signed-in user');
  });

  // Review finding M-1: a CDN country header only lands when the ISO code
  // exists in the country table — forged values never reach the map.
  itDb('validates CDN country headers against the country table', async () => {
    // The `countries` table is platform reference data (seeded in real
    // deployments; empty on a fresh test database) — ensure the row the
    // header validation looks up exists.
    await db.country.upsert({
      where: { iso2: 'NG' },
      create: { iso2: 'NG', iso3: 'NGN', name: 'Nigeria' },
      update: {},
    });

    const post = (sessionKey: string, country: string) =>
      fetch(`${base}/visitor-intelligence/track`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-ipcountry': country },
        body: JSON.stringify({ sessionKey, visitorKey: VISITOR_KEY, path: '/', activity: 'heartbeat' }),
      });

    const ngKey = `${SESSION_KEY}-geo-ng`;
    const zzKey = `${SESSION_KEY}-geo-zz`;
    expect((await post(ngKey, 'NG')).status).toBe(201);
    expect((await post(zzKey, 'ZZ')).status).toBe(201);

    const ngRow = await db.visitorSession.findUnique({
      where: { session_key: ngKey },
      select: { country_iso2: true, geo_source: true },
    });
    expect(ngRow?.country_iso2).toBe('NG');
    expect(ngRow?.geo_source).toBe('header');

    const zzRow = await db.visitorSession.findUnique({
      where: { session_key: zzKey },
      select: { country_iso2: true, geo_source: true },
    });
    expect(zzRow?.country_iso2).not.toBe('ZZ');
    expect(zzRow?.geo_source).not.toBe('header');
  });

  // Review finding M-1 (re-review): with GEOIP_TRUST_HEADERS=false — the
  // required setting when the origin is directly reachable — a direct-origin
  // request must not be able to spoof its country through CDN headers. The
  // gate is a global switch (not a per-IP allow-list): it is evaluated when
  // the geo module loads, so the request goes through a freshly imported
  // module graph built with the env in place.
  itDb('cannot spoof country headers when GEOIP_TRUST_HEADERS=false', async () => {
    // `BR` exists in the country table so only the trust gate — not table
    // validation — can explain the header being ignored.
    await db.country.upsert({
      where: { iso2: 'BR' },
      create: { iso2: 'BR', iso3: 'BRA', name: 'Brazil' },
      update: {},
    });

    vi.resetModules();
    vi.stubEnv('GEOIP_TRUST_HEADERS', 'false');
    let spoofServer: http.Server | undefined;
    try {
      const { visitorIntelligenceRoutes: freshRoutes } = await import(
        '../src/routes/visitorIntelligence.routes.js'
      );
      const app = express();
      app.use(express.json());
      app.use(tenantMiddleware);
      app.use(databaseContextMiddleware);
      app.use('/visitor-intelligence', freshRoutes);
      app.use(globalErrorHandler);
      spoofServer = app.listen(0, '127.0.0.1');
      await new Promise<void>((resolve) => spoofServer!.once('listening', resolve));
      const spoofBase = `http://127.0.0.1:${(spoofServer.address() as { port: number }).port}`;

      const spoofKey = `${SESSION_KEY}-geo-spoof`;
      const response = await fetch(`${spoofBase}/visitor-intelligence/track`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-ipcountry': 'BR' },
        body: JSON.stringify({ sessionKey: spoofKey, visitorKey: VISITOR_KEY, path: '/', activity: 'heartbeat' }),
      });
      expect(response.status).toBe(201);

      const row = await db.visitorSession.findUnique({
        where: { session_key: spoofKey },
        select: { country_iso2: true, geo_source: true },
      });
      expect(row?.country_iso2).not.toBe('BR');
      expect(row?.geo_source).not.toBe('header');
    } finally {
      if (spoofServer) await new Promise<void>((resolve, reject) => spoofServer.close((e) => (e ? reject(e) : resolve())));
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  // Review finding VI-1: whatever a client submits, the persisted session,
  // page-view and activity rows hold pathname only — query strings and
  // fragments (search terms, emails, identifiers, tokens) never land.
  itDb('strips query strings and fragments from persisted paths (VI-1)', async () => {
    const key = `${SESSION_KEY}-vi1`;
    const response = await fetch(`${base}/visitor-intelligence/track`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        sessionKey: key,
        visitorKey: VISITOR_KEY,
        path: '/search?q=Ada+Lovelace&token=sekrit-123#access_token=frag-secret',
        pageUrl: 'https://shop.example/landing?utm_source=newsletter&q=private@example.com',
        activity: 'pageview',
      }),
    });
    expect(response.status).toBe(201);

    const session = await db.visitorSession.findUnique({
      where: { session_key: key },
      select: { id: true, current_path: true, utm_source: true },
    });
    expect(session?.current_path).toBe('/search');
    expect(session?.utm_source).toBe('newsletter');

    const pageViews = await db.visitorPageView.findMany({
      where: { session_id: session!.id },
      select: { path: true },
    });
    const activities = await db.visitorActivity.findMany({
      where: { session_id: session!.id },
      select: { path: true },
    });
    expect(pageViews.length).toBeGreaterThan(0);
    expect(activities.length).toBeGreaterThan(0);

    const persisted = JSON.stringify({ session, pageViews, activities });
    for (const row of [...pageViews, ...activities]) {
      expect(row.path).toMatch(/^\/[^?#]*$/);
    }
    expect(persisted).not.toContain('sekrit-123');
    expect(persisted).not.toContain('frag-secret');
    expect(persisted).not.toContain('Ada+Lovelace');
    expect(persisted).not.toContain('private@example.com');
    expect(persisted).not.toContain('?');
    expect(persisted).not.toContain('#');
  });

  // Review finding L-1: two concurrent first-tracks with the same key must
  // both succeed (recovered via P2002 → update) and leave exactly one row.
  itDb('handles concurrent duplicate heartbeats without a 500 or a second row', async () => {
    const raceKey = `${SESSION_KEY}-race`;
    const track = () =>
      fetch(`${base}/visitor-intelligence/track`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionKey: raceKey, visitorKey: VISITOR_KEY, path: '/', activity: 'heartbeat' }),
      });
    const [a, b] = await Promise.all([track(), track()]);
    expect([200, 201]).toContain(a.status);
    expect([200, 201]).toContain(b.status);
    const rows = await db.visitorSession.count({ where: { session_key: raceKey } });
    expect(rows).toBe(1);
  });

  itDb('closes a session over the public end endpoint', async () => {
    const response = await fetch(`${base}/visitor-intelligence/session/end`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionKey: `${SESSION_KEY}-http` }),
    });
    expect(response.status).toBe(200);
    const row = await db.visitorSession.findUnique({ where: { session_key: `${SESSION_KEY}-http` }, select: { status: true } });
    expect(row?.status).toBe('OFFLINE');
  });
});
