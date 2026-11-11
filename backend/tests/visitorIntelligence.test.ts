import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';

// ============================================================
// WMPC — Visitor Intelligence (Visitor Analytics & Real-Time
// Online User Monitoring).
//
// Offline suite: pure helpers, the tracking write path against a
// fake Prisma, RBAC/rate-limit wiring grepped from source, and
// the privacy invariants (no raw IP, no coordinates, no
// credential fields in admin payloads) pinned so they cannot
// quietly regress. Database-backed RLS behaviour lives in
// visitorIntelligenceRlsDb.test.ts (WMPC_RUN_DB_TESTS=1).
// ============================================================

const { fakePrisma } = vi.hoisted(() => ({
  fakePrisma: {
    visitorSession: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
      count: vi.fn(),
      groupBy: vi.fn(),
      findMany: vi.fn(),
    },
    visitorLocation: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    visitorPageView: { create: vi.fn(), deleteMany: vi.fn(), count: vi.fn(), groupBy: vi.fn() },
    visitorActivity: { create: vi.fn(), deleteMany: vi.fn(), groupBy: vi.fn() },
    visitorAnalyticsDaily: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    visitorTrackingConfiguration: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    country: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn() },
    product: { findMany: vi.fn().mockResolvedValue([]) },
    vendorProfile: { findMany: vi.fn().mockResolvedValue([]) },
    $queryRaw: vi.fn().mockResolvedValue([{ count: 0n }]),
  },
}));

vi.mock('@prisma/client', () => ({
  PrismaClient: class {
    constructor() {
      return fakePrisma;
    }
  },
  Prisma: {
    sql: (strings: TemplateStringsArray, ...values: unknown[]) => ({ strings, values }),
    join: (values: unknown[]) => ({ values }),
  },
}));

vi.mock('../src/config/prismaAdapter.js', () => ({ prismaClientOptions: () => ({}) }));

let ambientTenant: number | null = null;
vi.mock('../src/config/database.js', () => ({
  getTenantContext: () => (ambientTenant == null ? undefined : { tenantId: ambientTenant, userId: null, platformRole: null, tenantRole: null }),
  withFreshTenantContext: async (_ctx: unknown, cb: (p: unknown) => unknown) => cb(fakePrisma),
  withTenantContext: async (_ctx: unknown, cb: (p: unknown) => unknown) => cb(fakePrisma),
  withTenantId: <T extends Record<string, unknown>>(data: T): T => data,
  runWithTenantContext: (_ctx: unknown, fn: () => unknown) => fn(),
}));

vi.mock('../src/localization/ipGeolocation.service.js', () => ({
  lookupIpCountry: vi.fn().mockResolvedValue({ country: 'NG', provider: 'ipwho', cached: false }),
}));

const { recordAdminAudit } = vi.hoisted(() => ({ recordAdminAudit: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../src/services/adminAudit.service.js', () => ({
  recordAdminAudit: (...args: unknown[]) => recordAdminAudit(...args),
}));

import * as tracking from '../src/services/visitorTracking.service.js';
import * as analytics from '../src/services/visitorAnalytics.service.js';

const SESSION_KEY = 'sess-abcdefgh12345678';
const VISITOR_KEY = 'vis-abcdefgh12345678';

function makeConfig(overrides: Partial<typeof tracking.DEFAULT_TRACKING_CONFIG> = {}) {
  return { ...tracking.DEFAULT_TRACKING_CONFIG, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  ambientTenant = null;
  tracking.invalidateTrackingConfigCache();
  fakePrisma.visitorSession.findUnique.mockResolvedValue(null);
  fakePrisma.visitorSession.findFirst.mockResolvedValue(null);
  fakePrisma.visitorSession.create.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
    id: 1,
    user_id: null,
    visitor_key: args.data.visitor_key,
    session_key: args.data.session_key,
    current_path: args.data.current_path,
    ...args.data,
  }));
  fakePrisma.visitorSession.update.mockImplementation(async (args: { data: Record<string, unknown> }) => ({
    id: 1,
    user_id: null,
    visitor_key: 'hashed',
    session_key: SESSION_KEY,
    ...args.data,
  }));
  fakePrisma.visitorSession.findFirst.mockResolvedValue(null);
  fakePrisma.visitorLocation.findUnique.mockResolvedValue(null);
  fakePrisma.visitorAnalyticsDaily.findUnique.mockResolvedValue(null);
  fakePrisma.visitorAnalyticsDaily.create.mockResolvedValue({ id: 1 });
  fakePrisma.visitorAnalyticsDaily.update.mockResolvedValue({ id: 1 });
  fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue(null);
  fakePrisma.visitorTrackingConfiguration.update.mockResolvedValue({ id: 1 });
  fakePrisma.visitorTrackingConfiguration.create.mockResolvedValue({ id: 1 });
});

// ------------------------------------------------------------------
// Pure helpers
// ------------------------------------------------------------------

describe('visitor key validation', () => {
  it('accepts browser-generated ids and rejects injection shapes', () => {
    expect(tracking.isValidVisitorKey(SESSION_KEY)).toBe(true);
    expect(tracking.isValidVisitorKey('short')).toBe(false);
    expect(tracking.isValidVisitorKey('has spaces in it ok?')).toBe(false);
    expect(tracking.isValidVisitorKey("'; DROP TABLE visitor_sessions; --")).toBe(false);
    expect(tracking.isValidVisitorKey(12345678)).toBe(false);
    expect(tracking.isValidVisitorKey('x'.repeat(65))).toBe(false);
  });
});

describe('referrer reduction', () => {
  it('keeps only the host — never a URL with a query string', () => {
    expect(tracking.referrerHost('https://www.google.com/search?q=secret+token')).toBe('www.google.com');
    expect(tracking.referrerHost('https://t.me/somechannel')).toBe('t.me');
    expect(tracking.referrerHost('newsletter')).toBe('newsletter');
    expect(tracking.referrerHost('')).toBeNull();
    expect(tracking.referrerHost(null)).toBeNull();
  });

  it('extracts utm_source without keeping the rest of the URL', () => {
    expect(tracking.utmSourceFrom('https://example.com/?utm_source=newsletter&utm_medium=email')).toBe('newsletter');
    expect(tracking.utmSourceFrom('https://example.com/')).toBeNull();
  });
});

describe('user-agent parsing', () => {
  it('classifies desktop, mobile and tablet', () => {
    expect(tracking.parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36')).toMatchObject({
      device: 'DESKTOP',
      browser: 'Chrome',
      os: 'Windows',
    });
    expect(tracking.parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Version/17.0 Mobile/15E148 Safari/604.1')).toMatchObject({
      device: 'MOBILE',
      browser: 'Safari',
      os: 'iOS',
    });
    expect(tracking.parseUserAgent('Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 Version/16.0 Safari/604.1')).toMatchObject({
      device: 'TABLET',
    });
    expect(tracking.parseUserAgent(undefined).device).toBe('DESKTOP');
  });
});

describe('page classification (Who\'s Online breakdown)', () => {
  it('maps marketplace paths to activity buckets', () => {
    expect(tracking.classifyPath('/products/42')).toBe('product');
    expect(tracking.classifyPath('/products?sort=new')).toBe('product');
    expect(tracking.classifyPath('/checkout')).toBe('checkout');
    expect(tracking.classifyPath('/checkout/payment')).toBe('checkout');
    expect(tracking.classifyPath('/stores/7')).toBe('store');
    expect(tracking.classifyPath('/categories/electronics')).toBe('category');
    expect(tracking.classifyPath('/services/plumbing')).toBe('service');
    expect(tracking.classifyPath('/unknown')).toBe('page');
  });
});

describe('path sanitisation (review finding VI-1)', () => {
  it('keeps pathname only — query strings and fragments never survive', () => {
    expect(tracking.sanitizePath('/search?q=Ada+Lovelace')).toBe('/search');
    expect(tracking.sanitizePath('/reset?token=sekrit-123')).toBe('/reset');
    expect(tracking.sanitizePath('/account#access_token=frag-secret')).toBe('/account');
    expect(tracking.sanitizePath('/x?y=1#z=2')).toBe('/x');
    expect(tracking.sanitizePath('/a#frag?not=query')).toBe('/a');
    expect(tracking.sanitizePath('?only=query')).toBe('/');
    expect(tracking.sanitizePath('#only=fragment')).toBe('/');
  });

  it('passes clean paths through unchanged and bounds the length', () => {
    expect(tracking.sanitizePath('/products/42')).toBe('/products/42');
    expect(tracking.sanitizePath('/')).toBe('/');
    expect(tracking.sanitizePath(undefined)).toBe('/');
    expect(tracking.sanitizePath('')).toBe('/');
    expect(tracking.sanitizePath('  /padded  ')).toBe('/padded');
    expect(tracking.sanitizePath(`/${'a'.repeat(600)}`)).toHaveLength(500);
    // Truncation applies after stripping, so a query cannot push the
    // pathname itself past the bound.
    expect(tracking.sanitizePath(`/${'a'.repeat(490)}?q=${'b'.repeat(200)}`)).toBe(`/${'a'.repeat(490)}`);
  });
});

describe('landmark activity labels', () => {
  it('maps track activity names to stored labels', () => {
    expect(tracking.activityLabel('product_view')).toBe('PRODUCT_VIEW');
    expect(tracking.activityLabel('checkout')).toBe('CHECKOUT');
    expect(tracking.activityLabel('pageview')).toBe('PAGE_VIEW');
    expect(tracking.activityLabel('heartbeat')).toBe('PAGE_VIEW'); // heartbeats never reach this path
  });
});

describe('consent resolution', () => {
  const config = makeConfig();
  it('records explicit choices and defaults to not-required', () => {
    expect(tracking.resolveConsent(config, 'granted')).toBe('GRANTED');
    expect(tracking.resolveConsent(config, 'denied')).toBe('DENIED');
    expect(tracking.resolveConsent(config, undefined)).toBe('NOT_REQUIRED');
  });
  it('returns REQUIRED when consent is demanded but not given', () => {
    const consentConfig = makeConfig({ consent_required: true });
    expect(tracking.resolveConsent(consentConfig, undefined)).toBe('REQUIRED');
    expect(tracking.resolveConsent(consentConfig, 'granted')).toBe('GRANTED');
  });
});

// ------------------------------------------------------------------
// Date filters
// ------------------------------------------------------------------

describe('date filters', () => {
  const day = (d: Date) => d.toISOString().slice(0, 10);

  it('resolves every documented filter', () => {
    const now = new Date();
    expect(day(analytics.resolveRange('today').from)).toBe(day(now));
    expect(analytics.resolveRange('yesterday').to.getTime()).toBeLessThan(analytics.resolveRange('today').from.getTime());
    expect(analytics.resolveRange('last_7').from.getTime()).toBe(analytics.resolveRange('today').from.getTime() - 6 * 86400_000);
    expect(analytics.resolveRange('last_30').from.getTime()).toBe(analytics.resolveRange('today').from.getTime() - 29 * 86400_000);
    expect(analytics.resolveRange('last_90').from.getTime()).toBe(analytics.resolveRange('today').from.getTime() - 89 * 86400_000);
    expect(analytics.resolveRange('this_year').from.getUTCMonth()).toBe(0);
    expect(analytics.resolveRange('this_year').from.getUTCDate()).toBe(1);
  });

  it('parses and bounds a custom range', () => {
    const range = analytics.resolveRange('custom', '2026-01-01', '2026-01-31');
    expect(range.from.toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(range.to.toISOString().slice(0, 10)).toBe('2026-01-31');
  });

  it('rejects a reversed custom range and unknown filters', () => {
    expect(() => analytics.resolveRange('custom', '2026-02-01', '2026-01-01')).toThrow();
    expect(() => analytics.resolveRange('all_time' as never)).toThrow();
  });
});

// ------------------------------------------------------------------
// Tracking write path
// ------------------------------------------------------------------

describe('trackVisitor', () => {
  it('stores a new session with hashed visitor key and hashed IP (never raw values)', async () => {
    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      path: '/products/42',
      referrer: 'https://www.google.com/?q=private',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120',
      ip: '203.0.113.10',
      userId: null,
      roleName: null,
    });

    expect(result.stored).toBe(true);
    expect(fakePrisma.visitorSession.create).toHaveBeenCalledTimes(1);
    const data = fakePrisma.visitorSession.create.mock.calls[0][0].data as Record<string, unknown>;

    // Privacy: hashed identifiers only, no raw IP anywhere in the row.
    expect(data.visitor_key).not.toBe(VISITOR_KEY);
    expect(String(data.visitor_key)).toMatch(/^[a-f0-9]{32}$/);
    expect(data.ip_hash).toMatch(/^[a-f0-9]{32}$/);
    expect(JSON.stringify(data)).not.toContain('203.0.113.10');
    expect(JSON.stringify(data)).not.toContain('google.com/search');
    expect(data.referrer).toBe('www.google.com'); // host only

    // Location + page view + activity recorded for the landmark navigation.
    expect(fakePrisma.visitorLocation.create).toHaveBeenCalledTimes(1);
    expect(fakePrisma.visitorPageView.create).toHaveBeenCalledTimes(1);
    expect(fakePrisma.visitorActivity.create).toHaveBeenCalledTimes(1);
  });

  it('does not create a duplicate row for a duplicate heartbeat', async () => {
    const existing = {
      id: 9,
      user_id: null,
      visitor_key: 'hashed',
      session_key: SESSION_KEY,
      current_path: '/products/42',
      last_seen_at: new Date(),
      status: 'ONLINE',
    };
    fakePrisma.visitorSession.findUnique.mockResolvedValue(existing);

    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      path: '/products/42',
      activity: 'heartbeat',
    });

    expect(result.stored).toBe(true);
    // Complete no-op: no create, no update, no page view, no activity.
    expect(fakePrisma.visitorSession.create).not.toHaveBeenCalled();
    expect(fakePrisma.visitorSession.update).not.toHaveBeenCalled();
    expect(fakePrisma.visitorPageView.create).not.toHaveBeenCalled();
    expect(fakePrisma.visitorActivity.create).not.toHaveBeenCalled();
  });

  // Review finding L-1: the create path must survive a concurrent duplicate
  // (P2002 on session_key) by retrying as an update on the winner's row —
  // no 500, no second row, no double-counted rollup.
  it('recovers from a concurrent duplicate session create and retries as an update', async () => {
    const winner = {
      id: 7,
      user_id: null,
      visitor_key: 'hashed-winner',
      session_key: SESSION_KEY,
      current_path: '/different',
      last_seen_at: new Date(Date.now() - 60_000), // outside the dedupe window
      status: 'ONLINE',
    };
    fakePrisma.visitorSession.findUnique
      .mockResolvedValueOnce(null) // first lookup: the row does not exist yet
      .mockResolvedValueOnce(winner); // refetch after losing the create race
    fakePrisma.visitorSession.create.mockRejectedValueOnce({ code: 'P2002' });

    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      path: '/products/42',
    });

    expect(result.stored).toBe(true);
    expect(fakePrisma.visitorSession.create).toHaveBeenCalledTimes(1);
    // The loser retried as an update against the winner's row instead of
    // surfacing the P2002 as an HTTP 500.
    expect(fakePrisma.visitorSession.update).toHaveBeenCalledTimes(1);
    expect(fakePrisma.visitorSession.update.mock.calls[0][0].where).toEqual({ id: 7 });
  });

  it('records a page view when the heartbeat reports a new path', async () => {
    fakePrisma.visitorSession.findUnique.mockResolvedValue({
      id: 9,
      user_id: null,
      visitor_key: 'hashed',
      session_key: SESSION_KEY,
      current_path: '/products/42',
      last_seen_at: new Date(),
      status: 'ONLINE',
    });

    await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      path: '/checkout',
      activity: 'heartbeat',
    });

    expect(fakePrisma.visitorSession.update).toHaveBeenCalledTimes(1);
    expect(fakePrisma.visitorPageView.create).toHaveBeenCalledTimes(1);
  });

  it('refuses to store when tracking is disabled by Super Admin', async () => {
    fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue({
      tracking_enabled: false,
      live_map_enabled: true,
      online_monitoring_enabled: true,
      session_timeout_seconds: 300,
      heartbeat_interval_seconds: 30,
      retention_days: 180,
      excluded_ip_hashes: [],
      exclude_admin_traffic: false,
      consent_required: false,
      privacy_notice: null,
      export_role: 'SUPER_ADMIN',
    });

    const result = await tracking.trackVisitor({ sessionKey: SESSION_KEY, visitorKey: VISITOR_KEY });
    expect(result.trackingEnabled).toBe(false);
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('disabled');
    expect(fakePrisma.visitorSession.create).not.toHaveBeenCalled();
  });

  it('refuses to store without consent when consent is required', async () => {
    fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue({
      ...makeConfig({ consent_required: true }),
    });

    const result = await tracking.trackVisitor({ sessionKey: SESSION_KEY, visitorKey: VISITOR_KEY });
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('consent_required');
    expect(fakePrisma.visitorSession.create).not.toHaveBeenCalled();
  });

  it('honours an explicit denial even when consent is optional', async () => {
    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      consent: 'denied',
    });
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('consent_denied');
    expect(fakePrisma.visitorSession.create).not.toHaveBeenCalled();
  });

  it('drops excluded IPs (privacy-hashed) before any write', async () => {
    const { ipPrivacyHash } = await import('../src/services/geoIp.service.js');
    const hash = ipPrivacyHash('203.0.113.10');
    fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue({
      ...makeConfig({ excluded_ip_hashes: [hash] }),
    });

    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      ip: '203.0.113.10',
    });
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('excluded_ip');
    expect(fakePrisma.visitorSession.create).not.toHaveBeenCalled();
  });

  it('drops administrator traffic when exclude_admin_traffic is on', async () => {
    fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue({
      ...makeConfig({ exclude_admin_traffic: true }),
    });

    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      userId: 7,
      roleName: 'ADMIN',
    });
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('admin_excluded');
    expect(fakePrisma.visitorSession.create).not.toHaveBeenCalled();
  });

  it('rejects malformed keys before touching the database', async () => {
    const result = await tracking.trackVisitor({ sessionKey: 'bad key!', visitorKey: VISITOR_KEY });
    expect(result.stored).toBe(false);
    expect(result.reason).toBe('invalid_key');
    expect(fakePrisma.visitorTrackingConfiguration.findUnique).not.toHaveBeenCalled();
  });

  it('retries as an increment when two requests race to create the daily row', async () => {
    // Attempt 1 finds no daily row and loses the create race (P2002 aborts
    // the transaction); the bounded whole-write retry runs in a fresh
    // transaction where the winner's row is visible and increments instead.
    fakePrisma.visitorAnalyticsDaily.findUnique
      .mockResolvedValueOnce(null) // attempt 1: row absent
      .mockResolvedValueOnce({ id: 5, day_key: 'platform:2026-11-10' }); // attempt 2: winner's row
    fakePrisma.visitorAnalyticsDaily.create.mockRejectedValueOnce({ code: 'P2002' });

    await tracking.trackVisitor({ sessionKey: SESSION_KEY, visitorKey: VISITOR_KEY, path: '/' });

    expect(fakePrisma.visitorAnalyticsDaily.update).toHaveBeenCalled();
    // The whole write retried fresh — the session create ran again after the
    // first transaction was aborted by the unique violation.
    expect(fakePrisma.visitorSession.create).toHaveBeenCalledTimes(2);
  });
});

describe('session lifecycle', () => {
  it('marks stale sessions offline with a single guarded update', async () => {
    fakePrisma.visitorSession.updateMany.mockResolvedValue({ count: 3 });
    const expired = await tracking.expireStaleVisitorSessions(300);
    expect(expired).toBe(3);
    const args = fakePrisma.visitorSession.updateMany.mock.calls[0][0];
    expect(args.where.status).toEqual({ not: 'OFFLINE' });
    expect(args.where.last_seen_at.lt).toBeInstanceOf(Date);
    expect(args.data.status).toBe('OFFLINE');
  });

  it('ends a session only when it is online', async () => {
    fakePrisma.visitorSession.findUnique.mockResolvedValue({ id: 4, status: 'ONLINE' });
    expect(await tracking.endVisitorSession(SESSION_KEY)).toEqual({ ended: true });
    expect(fakePrisma.visitorSession.update).toHaveBeenCalledTimes(1);

    fakePrisma.visitorSession.findUnique.mockResolvedValue({ id: 4, status: 'OFFLINE' });
    expect(await tracking.endVisitorSession(SESSION_KEY)).toEqual({ ended: false });
    expect(fakePrisma.visitorSession.update).toHaveBeenCalledTimes(1); // unchanged
  });

  it('ignores a malformed session key on close', async () => {
    expect(await tracking.endVisitorSession('nope')).toEqual({ ended: false });
    expect(fakePrisma.visitorSession.findUnique).not.toHaveBeenCalled();
  });
});

// ------------------------------------------------------------------
// Configuration
// ------------------------------------------------------------------

describe('tracking configuration', () => {
  it('clamps numeric bounds and filters non-hash exclusions', async () => {
    // Existing platform row → the update branch (creation is pinned below).
    fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue({ id: 1, scope_key: 'platform' });
    const result = await analytics.updateTrackingConfig(
      {
        session_timeout_seconds: 99999,
        heartbeat_interval_seconds: 1,
        retention_days: 10_000,
        excluded_ip_hashes: ['not-a-hash', 'a'.repeat(32), 'x'.repeat(64)],
      },
      42,
    );

    const update = fakePrisma.visitorTrackingConfiguration.update.mock.calls[0][0].data as Record<string, unknown>;
    expect(update.session_timeout_seconds).toBe(3600);
    expect(update.heartbeat_interval_seconds).toBe(10);
    expect(update.retention_days).toBe(730);
    expect(update.excluded_ip_hashes).toEqual(['a'.repeat(32)]);
    expect(update.updated_by).toBe(42);
    expect(result.scope).toBe('platform');
    expect(recordAdminAudit).toHaveBeenCalledWith(
      42,
      'visitor_tracking_config.update',
      'visitor_tracking_configurations',
      null,
      expect.objectContaining({ changed: expect.any(Array) }),
    );
  });

  it('rejects an unknown export role and an empty patch', async () => {
    await expect(
      analytics.updateTrackingConfig({ export_role: 'EVERYONE' as never }, 1),
    ).rejects.toThrow();
    await expect(analytics.updateTrackingConfig({}, 1)).rejects.toThrow();
  });

  it('creates the platform row when none exists yet', async () => {
    fakePrisma.visitorTrackingConfiguration.findUnique.mockResolvedValue(null);
    await analytics.updateTrackingConfig({ tracking_enabled: true }, 5);
    expect(fakePrisma.visitorTrackingConfiguration.create).toHaveBeenCalledTimes(1);
    const data = fakePrisma.visitorTrackingConfiguration.create.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.scope_key).toBe('platform');
    expect(data.tenant_id).toBeNull();
  });

  it('blocks CSV export for Admin while export_role is Super Admin', async () => {
    await expect(analytics.assertExportAllowed('ADMIN')).rejects.toThrow();
    await expect(analytics.assertExportAllowed('SUPER_ADMIN')).resolves.toBeUndefined();
  });
});

// ------------------------------------------------------------------
// Reports
// ------------------------------------------------------------------

describe('visitor report CSV', () => {
  it('renders rows, a total line and RFC-4180 escaping', () => {
    const csv = analytics.reportRowsToCsv({
      range: { label: 'last_7', from: new Date(), to: new Date() },
      rows: [
        { day: '2026-11-08', sessions: 10, visitors: 8, newVisitors: 5, returningVisitors: 3, guests: 6, registered: 2, pageViews: 42, checkoutSessions: 1 },
        { day: '2026-11-09', sessions: 1, visitors: 1, newVisitors: 1, returningVisitors: 0, guests: 1, registered: 0, pageViews: 2, checkoutSessions: 0 },
      ],
      totals: { sessions: 11, visitors: 9, newVisitors: 6, returningVisitors: 3, guests: 7, registered: 2, pageViews: 44, checkoutSessions: 1 },
    });
    const lines = csv.trim().split('\n');
    expect(lines[0]).toContain('day,sessions,visitors');
    expect(lines[1]).toBe('2026-11-08,10,8,5,3,6,2,42,1');
    expect(lines.at(-1)).toBe('TOTAL,11,9,6,3,7,2,44,1');
  });
});

// ------------------------------------------------------------------
// Route + middleware wiring (source-grepped — these are security
// properties, so they are pinned against the route file itself).
// ------------------------------------------------------------------

const root = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');
const routeSource = read('src/routes/visitorIntelligence.routes.ts');
const rateLimitSource = read('src/middleware/rateLimit.middleware.ts');
const indexSource = read('src/routes/index.ts');

describe('route wiring', () => {
  it('mounts the router under /visitor-intelligence', () => {
    expect(indexSource).toContain("router.use('/visitor-intelligence', visitorIntelligenceRoutes)");
  });

  it('rate-limits and optionally-authenticates the public tracking endpoint', () => {
    expect(routeSource).toMatch(/post\('\/track',\s*visitorTrackLimiter,\s*optionalAuthenticate,\s*c\.track\)/);
    // Never fully authenticated: guests must be able to register a session.
    expect(routeSource).not.toMatch(/post\('\/track',\s*authenticate/);
  });

  it('puts every monitoring endpoint behind authenticate + role checks', () => {
    // Endpoints are wired through a shared `monitor` chain; assert both the
    // chain composition AND that every route applies it.
    const monitorLine = routeSource.split('\n').find((l) => l.includes('const monitor'));
    expect(monitorLine).toBeDefined();
    expect(monitorLine).toContain('authenticate');
    expect(monitorLine).toContain("requireRoles('ADMIN', 'SUPER_ADMIN')");
    for (const endpoint of ['/online', '/map', '/analytics', '/traffic-sources', '/reports', '/realtime/stream']) {
      const line = routeSource.split('\n').find((l) => l.includes(`'${endpoint}'`) && l.includes('router.get'));
      expect(line, endpoint).toBeDefined();
      expect(line, endpoint).toContain('...monitor');
    }
  });

  it('restricts configuration reads and writes to Super Admin', () => {
    const getLine = routeSource.split('\n').find((l) => l.includes("'/config'") && l.includes('get('));
    const putLine = routeSource.split('\n').find((l) => l.includes("'/config'") && l.includes('put('));
    expect(getLine).toContain("requireRoles('SUPER_ADMIN')");
    expect(putLine).toContain("requireRoles('SUPER_ADMIN')");
  });

  it('excludes tracking heartbeats from the blanket page-traffic limiter', () => {
    expect(rateLimitSource).toContain('VISITOR_TRACK_PATHS');
    expect(rateLimitSource).toMatch(/skip:[\s\S]*?VISITOR_TRACK_PATHS\.test\(req\.path\)/);
    expect(rateLimitSource).toMatch(/visitorTrackLimiter[\s\S]*?max: Number\(process\.env\.VISITOR_TRACK_RATE_LIMIT_MAX\)/);
  });
});

// ------------------------------------------------------------------
// Privacy invariants (schema + payload shape)
// ------------------------------------------------------------------

describe('privacy invariants', () => {
  const schema = read('prisma/domains/17_visitor_intelligence.prisma');

  it('stores no raw IP and no coordinates in any visitor table', () => {
    expect(schema).not.toMatch(/\bip_address\b/);
    expect(schema).not.toMatch(/\blat(itude)?\b/i);
    expect(schema).not.toMatch(/\blng|longitude\b/i);
    expect(schema).toContain('ip_hash'); // hashed, by design
    expect(schema).toContain('country_iso2'); // country-level only
  });

  it('keeps the admin online payload free of identifiers, credentials and names', () => {
    const analyticsSource = read('src/services/visitorAnalytics.service.ts');
    const selectBlock = analyticsSource.slice(
      analyticsSource.indexOf('const ONLINE_SELECT'),
      analyticsSource.indexOf('function displayName'),
    );
    for (const forbidden of [
      'ip_hash',
      'session_key',
      'visitor_key',
      'password',
      'email',
      'token',
      'first_name',
      'last_name',
    ]) {
      expect(selectBlock, forbidden).not.toContain(forbidden);
    }
    // Signed-in sessions are labelled, never named (review finding M-2).
    expect(analyticsSource).toContain("'Signed-in user'");
  });

  it('never writes a raw IP column from the tracking service', () => {
    const trackingSource = read('src/services/visitorTracking.service.ts');
    expect(trackingSource).not.toMatch(/ip_address:/);
    expect(trackingSource).toContain('ipPrivacyHash');
  });

  it('ships tenant RLS for every visitor table in the migration', () => {
    const migration = read('prisma/migrations/20261109120000_visitor_intelligence/migration.sql');
    for (const table of [
      'visitor_sessions',
      'visitor_activities',
      'visitor_locations',
      'visitor_page_views',
      'visitor_analytics_daily',
      'visitor_tracking_configurations',
    ]) {
      expect(migration, table).toContain(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
      expect(migration, table).toContain(`ALTER TABLE "${table}" FORCE ROW LEVEL SECURITY`);
      expect(migration, table).toContain(`CREATE POLICY tenant_isolation ON "${table}"`);
    }
    // No raw IP column is ever created, either.
    expect(migration).not.toMatch(/"ip_address"/);
  });

  // Review finding VI-1: the privacy contract promises that query strings,
  // tokens and personal identifiers are discarded before storage — assert it
  // against the values that are actually persisted (session, page view and
  // activity rows), not only the clean /products/42 example.
  it('persists pathname only — query strings and tokens never reach any visitor row', async () => {
    const result = await tracking.trackVisitor({
      sessionKey: SESSION_KEY,
      visitorKey: VISITOR_KEY,
      path: '/search?q=Ada+Lovelace&token=sekrit-123#access_token=frag-secret',
      pageUrl: 'https://shop.example/landing?utm_source=newsletter&q=private@example.com',
      referrer: 'https://www.google.com/?q=private',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120',
      ip: '203.0.113.10',
      userId: null,
      roleName: null,
    });
    expect(result.stored).toBe(true);

    const sessionData = fakePrisma.visitorSession.create.mock.calls[0][0].data as Record<string, unknown>;
    const pageViewData = fakePrisma.visitorPageView.create.mock.calls[0][0].data as Record<string, unknown>;
    const activityData = fakePrisma.visitorActivity.create.mock.calls[0][0].data as Record<string, unknown>;

    // Persisted path columns are pathname-only.
    expect(sessionData.current_path).toBe('/search');
    expect(pageViewData.path).toBe('/search');
    expect(activityData.path).toBe('/search');
    for (const value of [sessionData.current_path, pageViewData.path, activityData.path]) {
      expect(String(value)).toMatch(/^\/[^?#]*$/);
    }

    // No query-string material — including token-like values — exists in
    // any payload that would be written.
    for (const payload of [sessionData, pageViewData, activityData]) {
      const serialized = JSON.stringify(payload);
      expect(serialized).not.toContain('sekrit-123');
      expect(serialized).not.toContain('frag-secret');
      expect(serialized).not.toContain('Ada+Lovelace');
      expect(serialized).not.toContain('private@example.com');
    }

    // Campaign attribution survives as the single approved value, even
    // though the landing URL carried other query parameters.
    expect(sessionData.utm_source).toBe('newsletter');
    expect(JSON.stringify(sessionData)).not.toContain('private@example.com');
  });
});

// ------------------------------------------------------------------
// Real-time subscription bookkeeping
// ------------------------------------------------------------------

describe('realtime subscription', () => {
  it('tracks subscribers and tears the loop down when the last one leaves', async () => {
    const sub = analytics.subscribeRealtime('ADMIN', () => undefined);
    expect(analytics.realtimeSubscriberCount()).toBe(1);

    const second = analytics.subscribeRealtime('SUPER_ADMIN', () => undefined);
    expect(analytics.realtimeSubscriberCount()).toBe(2);

    sub.unsubscribe();
    expect(analytics.realtimeSubscriberCount()).toBe(1);
    second.unsubscribe();
    expect(analytics.realtimeSubscriberCount()).toBe(0);
  });
});

// ------------------------------------------------------------------
// The 15 acceptance criteria (Visitor Analytics & Real-Time User
// Monitoring) — one pinned assertion set each, so the suite fails if a
// criterion's deliverable disappears. Deeper behaviour lives in the
// dedicated describes above; this block is the traceability index
// requested by the specification (criterion 14).
// ------------------------------------------------------------------

describe('acceptance criteria (15/15)', () => {
  const schema = read('prisma/domains/17_visitor_intelligence.prisma');
  const migration = read('prisma/migrations/20261109120000_visitor_intelligence/migration.sql');
  const sidebar = read('../frontend/src/components/layout/Sidebar.tsx');
  const providers = read('../frontend/src/app/Providers.tsx');
  const privacyDoc = read('../docs/security/visitor-intelligence-privacy-security.md');
  const deployDoc = read('../docs/ops/visitor-intelligence-deployment.md');
  const sweeps = read('src/jobs/sweeps.job.ts');
  const dsr = read('src/services/dataSubjectRights.service.ts');

  it('1. native feature integrated into BOTH dashboards (pages + workspace)', () => {
    for (const role of ['admin', 'super-admin'] as const) {
      for (const page of ['visitor-analytics', 'visitor-map', 'who-online', 'traffic-sources', 'visitor-reports']) {
        const file = `../frontend/src/app/dashboard/${role}/${page}/page.tsx`;
        expect(fs.existsSync(path.join(root, file)), file).toBe(true);
        expect(read(file)).toContain('VisitorIntelligenceWorkspace');
      }
    }
    const configPage = read('../frontend/src/app/dashboard/super-admin/analytics-configuration/page.tsx');
    expect(configPage).toContain("view={'configuration' as VisitorView}");
    expect(configPage).toContain("allowedRoles={['SUPER_ADMIN']}");
    // The tracker itself is mounted app-wide for the storefront layer.
    expect(providers).toContain('VisitorTracker');
    expect(providers).toContain('VisitorConsentNotice');
  });

  it('2. live map uses approximate country centroids only — no coordinates in data', () => {
    const map = read('../frontend/src/components/visitorIntelligence/WorldVisitorMap.tsx');
    expect(map).toContain('countryGeo');
    expect(map).toContain('Approximate country-level locations');
    expect(map).not.toMatch(/navigator\.geolocation/);
  });

  it("3. Who's Online exposes role/device/browser/page/referrer/last-activity", () => {
    const panel = read('../frontend/src/components/visitorIntelligence/WhosOnlinePanel.tsx');
    for (const field of ['session.role', 'session.device', 'session.browser', 'session.currentPage', 'session.referrer', 'session.lastActivity']) {
      expect(panel, field).toContain(field);
    }
  });

  it('4. analytics dashboard reports today/week/month/year plus the core metrics', () => {
    const dash = read('../frontend/src/components/visitorIntelligence/VisitorAnalyticsDashboard.tsx');
    for (const label of ['Visitors today', 'Last 7 days', 'Last 30 days', 'This year', 'Page views', 'New visitors', 'Returning visitors', 'Avg session', 'Bounce rate']) {
      expect(dash, label).toContain(label);
    }
    expect(dash).toContain('Top products');
    expect(dash).toContain('Country distribution');
    expect(dash).toContain('Mobile vs desktop');
  });

  it('5. date filters drive every range-scoped surface', () => {
    expect(read('../frontend/src/components/visitorIntelligence/VisitorAnalyticsDashboard.tsx')).toContain('RangeFilter');
    for (const label of ['Today', 'Yesterday', 'Last 7 days', 'Last 30 days', 'This year', 'Custom']) {
      expect(read('../frontend/src/components/visitorIntelligence/VisitorAnalyticsDashboard.tsx'), label).toContain(label);
    }
    // Service side: the custom filter resolves real bounds (see 'date filters'
    // above for the full matrix).
    expect(analytics.resolveRange('custom', '2026-01-01', '2026-01-31').from.toISOString().slice(0, 10)).toBe('2026-01-01');
  });

  it('6. real-time SSE with heartbeats + configurable inactivity timeout', () => {
    const controller = read('src/controllers/visitorIntelligence.controller.ts');
    expect(controller).toContain("text/event-stream");
    expect(controller).toContain(': ping');
    expect(controller).toContain('subscribeRealtime');
    expect(sweeps).toMatch(/expireStaleVisitorSessions|visitor.*expire/i);
    expect(routeSource).toContain('realtime/stream');
  });

  it('7. six nav items per dashboard; Configuration is Super Admin only', () => {
    expect(sidebar).toContain("label: 'Visitor Analytics', href: '/dashboard/super-admin/visitor-analytics'");
    expect(sidebar).toContain("label: 'Live Visitor Map', href: '/dashboard/super-admin/visitor-map'");
    expect(sidebar).toContain(`label: "Who's Online", href: '/dashboard/super-admin/who-online'`);
    expect(sidebar).toContain("label: 'Traffic Sources', href: '/dashboard/super-admin/traffic-sources'");
    expect(sidebar).toContain("label: 'Visitor Reports', href: '/dashboard/super-admin/visitor-reports'");
    expect(sidebar).toContain("label: 'Analytics Configuration', href: '/dashboard/super-admin/analytics-configuration'");
    expect(sidebar).toContain("href: '/dashboard/admin/visitor-analytics'");
    expect(sidebar).not.toContain("href: '/dashboard/admin/analytics-configuration'");
  });

  it('8. Super Admin configuration covers every specified control', () => {
    const config = read('../frontend/src/components/visitorIntelligence/AnalyticsConfigPanel.tsx');
    for (const control of ['tracking_enabled', 'live_map_enabled', 'online_monitoring_enabled', 'session_timeout_seconds', 'heartbeat_interval_seconds', 'retention_days', 'excluded_ip_hashes', 'exclude_admin_traffic', 'privacy_notice', 'export_role']) {
      expect(config, control).toContain(control);
    }
  });

  it('9. six models with tenant isolation + RLS + indexes', () => {
    for (const model of ['VisitorSession', 'VisitorActivity', 'VisitorLocation', 'VisitorPageView', 'VisitorAnalyticsDaily', 'VisitorTrackingConfiguration']) {
      expect(schema, model).toContain(`model ${model} {`);
      expect(schema, model).toMatch(new RegExp(`model ${model} \\{[\\s\\S]*?tenant_id`));
      expect(schema, model).toMatch(new RegExp(`model ${model} \\{[\\s\\S]*?@@index`));
    }
    expect(migration).toContain('ENABLE ROW LEVEL SECURITY');
    expect(migration).toContain('CREATE POLICY tenant_isolation');
  });

  it('10. server-side RBAC on every admin endpoint (re-asserted)', () => {
    for (const endpoint of ['/online', '/map', '/analytics', '/traffic-sources', '/reports', '/realtime/stream']) {
      expect(routeSource, endpoint).toContain(endpoint);
    }
    expect(routeSource).toContain("requireRoles('SUPER_ADMIN')");
    expect(routeSource).toContain("requireRoles('ADMIN', 'SUPER_ADMIN')");
  });

  it('11. session-key manipulation protection + dedicated rate limiting', () => {
    expect(routeSource).toMatch(/post\('\/track',\s*visitorTrackLimiter/);
    expect(rateLimitSource).toContain('VISITOR_TRACK_PATHS');
    // Malformed keys are rejected before any write (also behaviour-tested above).
    expect(tracking.isValidVisitorKey('short')).toBe(false);
    expect(tracking.isValidVisitorKey("bad'; DROP TABLE users; --")).toBe(false);
    expect(tracking.isValidVisitorKey('sess-abcdefgh12345678')).toBe(true);
  });

  it('12. audit logging of admin access to detailed sessions and exports', () => {
    const controller = read('src/controllers/visitorIntelligence.controller.ts');
    expect(controller).toContain('visitor_online.view');
    expect(controller).toContain('visitor_realtime.stream_open');
    expect(controller).toContain('visitor_report.export');
    expect(read('src/services/visitorAnalytics.service.ts')).toContain('visitor_tracking_config.update');
  });

  it('13. retention sweeps + data-subject erasure registrations', () => {
    expect(sweeps).toContain('retention');
    expect(sweeps).toContain('rollup');
    expect(dsr).toContain('visitor_sessions');
    expect(dsr).toContain('visitor_activities');
    expect(dsr).toContain('visitor_page_views');
    expect(dsr).toContain('visitor_sessions'); // sensitive export columns as well
    expect(dsr).toContain('ip_hash');
  });

  it('14. this suite + the live RLS suite exist and are discoverable', () => {
    expect(fs.existsSync(path.join(root, 'tests/visitorIntelligence.test.ts'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'tests/visitorIntelligenceRlsDb.test.ts'))).toBe(true);
  });

  it('15. privacy/security + deployment/rollback documentation shipped', () => {
    expect(privacyDoc).toContain('RBAC');
    expect(privacyDoc).toContain('Retention');
    expect(privacyDoc).toContain('never');
    expect(deployDoc).toContain('Rollback');
    expect(deployDoc).toContain('db:migrate:deploy');
    expect(deployDoc).toContain('tracking_enabled');
  });
});

// ------------------------------------------------------------------
// Generated auth contract (re-review #3): the checked-in OpenAPI and
// the generated SDKs must declare the TRUE auth requirement for every
// visitor-intelligence operation — admin endpoints behind the shared
// `monitor` chain as bearer-protected (with their roles), while the
// tracking endpoints stay explicitly public and /config Super
// Admin-only. Guards the generate-openapi spread-middleware fix: a
// regression there re-documents protected routes as public.
// ------------------------------------------------------------------

const openapiDoc = parseYaml(read('docs/windels-platform.openapi.yaml')) as {
  paths: Record<string, Record<string, { security?: unknown[]; 'x-required-roles'?: string[] } | undefined>>;
  components: { securitySchemes?: Record<string, unknown> };
};

const viOp = (p: string, verb = 'get') =>
  openapiDoc.paths[`/api/v1/visitor-intelligence${p}`]?.[verb];

describe('generated auth contract (OpenAPI + SDKs)', () => {
  it('declares bearerAuth globally and uses it for every admin monitoring operation', () => {
    expect(openapiDoc.components.securitySchemes).toHaveProperty('bearerAuth');
    for (const p of ['/online', '/map', '/analytics', '/traffic-sources', '/reports', '/realtime/stream']) {
      const op = viOp(p);
      expect(op, `missing op for ${p}`).toBeDefined();
      // No per-operation `security: []` → the operation inherits the
      // global bearerAuth requirement (i.e. authentication IS required).
      expect(op!.security, `${p} must not be marked public`).toBeUndefined();
      expect(op!['x-required-roles'], p).toEqual(['ADMIN', 'SUPER_ADMIN']);
    }
  });

  it('keeps the tracking endpoints explicitly public', () => {
    expect(viOp('/track', 'post')?.security, 'track must stay public').toEqual([]);
    expect(viOp('/session/end', 'post')?.security, 'session end must stay public').toEqual([]);
    expect(viOp('/session/end', 'post')?.['x-required-roles']).toBeUndefined();
    expect(viOp('/track', 'post')?.['x-required-roles']).toBeUndefined();
  });

  it('keeps /config Super Admin-only', () => {
    expect(viOp('/config')?.security).toBeUndefined();
    expect(viOp('/config')?.['x-required-roles']).toEqual(['SUPER_ADMIN']);
    expect(viOp('/config', 'put')?.['x-required-roles']).toEqual(['SUPER_ADMIN']);
  });

  it('generated SDKs document the same contract', () => {
    const sdkTs = read('../sdk/typescript/src/operations.ts');
    const docLine = (operationId: string) =>
      sdkTs.split('\n').find((l) => l.includes(`operationId: ${operationId}`));
    for (const id of [
      'visitorIntelligence_online',
      'visitorIntelligence_liveMap',
      'visitorIntelligence_analyticsSummary',
      'visitorIntelligence_trafficSources',
      'visitorIntelligence_reports',
      'visitorIntelligence_realtimeStream',
      'visitorIntelligence_getConfig',
      'visitorIntelligence_updateConfig',
    ]) {
      const line = docLine(id);
      expect(line, `missing SDK doc for ${id}`).toBeDefined();
      expect(line, id).toContain('requires bearer JWT');
      expect(line, id).not.toContain('public endpoint');
    }
    for (const id of ['visitorIntelligence_track', 'visitorIntelligence_endSession']) {
      const line = docLine(id);
      expect(line, `missing SDK doc for ${id}`).toBeDefined();
      expect(line, id).toContain('public endpoint (no bearer token required)');
    }
  });
});
