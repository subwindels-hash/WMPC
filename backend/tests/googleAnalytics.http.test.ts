import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';
import { ZodError } from 'zod';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

// ---------------------------------------------------------------------------
// Google Analytics 4 — HTTP surface and authorization boundary.
//
// What must never regress:
//   1. only ADMIN / SUPER_ADMIN can read or change the settings, upload or
//      remove the service-account key, run "Test connection" or read reports;
//   2. the generic settings route cannot be used to bypass the validated
//      endpoint;
//   3. no response carries the service-account key;
//   4. the public endpoint is read-only configuration and nothing else;
//   5. a browser cannot submit a purchase: the only write route open to
//      customers takes the Measurement ID it loaded and its own opt-in;
//   6. the product screen takes ids and returns ids — nothing else.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  getGoogleAnalyticsAdminView: vi.fn(),
  updateGoogleAnalyticsSettings: vi.fn(),
  getPublicGoogleAnalyticsConfig: vi.fn(),
  claimGoogleAnalyticsEvents: vi.fn(),
  screenGoogleAnalyticsProducts: vi.fn(),
  getGoogleAnalyticsCredentialStatus: vi.fn(),
  saveGoogleAnalyticsServiceAccount: vi.fn(),
  removeGoogleAnalyticsServiceAccount: vi.fn(),
  testGoogleAnalyticsConnection: vi.fn(),
  getGoogleAnalyticsReport: vi.fn(),
  getSetting: vi.fn(),
  upsertSetting: vi.fn(),
  getAllSettings: vi.fn(),
  recordAdminAudit: vi.fn(),
}));

vi.mock('../src/services/platformSetting.service.js', () => ({
  getSetting: mocks.getSetting,
  upsertSetting: mocks.upsertSetting,
  getAllSettings: mocks.getAllSettings,
}));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: mocks.recordAdminAudit }));
vi.mock('../src/services/googleAnalytics.service.js', async (importOriginal) => ({
  // Keep the real request schema; replace everything that would touch a database.
  ...(await importOriginal<typeof import('../src/services/googleAnalytics.service.js')>()),
  getGoogleAnalyticsAdminView: mocks.getGoogleAnalyticsAdminView,
  updateGoogleAnalyticsSettings: mocks.updateGoogleAnalyticsSettings,
  getPublicGoogleAnalyticsConfig: mocks.getPublicGoogleAnalyticsConfig,
  claimGoogleAnalyticsEvents: mocks.claimGoogleAnalyticsEvents,
  screenGoogleAnalyticsProducts: mocks.screenGoogleAnalyticsProducts,
}));
vi.mock('../src/services/googleAnalyticsReporting.service.js', () => ({
  getGoogleAnalyticsCredentialStatus: mocks.getGoogleAnalyticsCredentialStatus,
  saveGoogleAnalyticsServiceAccount: mocks.saveGoogleAnalyticsServiceAccount,
  removeGoogleAnalyticsServiceAccount: mocks.removeGoogleAnalyticsServiceAccount,
  testGoogleAnalyticsConnection: mocks.testGoogleAnalyticsConnection,
  getGoogleAnalyticsReport: mocks.getGoogleAnalyticsReport,
}));

const adminController = await import('../src/controllers/admin.controller.js');
const analyticsController = await import('../src/controllers/analytics.controller.js');

const MEASUREMENT_ID = 'G-ABC1234567';
const VALID_BODY = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: '', propertyId: '123456789' };
const KEY_TEXT = JSON.stringify({ type: 'service_account', client_email: 'reports@example.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nSECRET-KEY-MATERIAL\n-----END PRIVATE KEY-----\n' });
const CREDENTIALS = { configured: true, unreadable: false, clientEmail: 'reports@example.iam.gserviceaccount.com', projectId: 'example', keyIdTail: '9f3e', updatedAt: '2026-11-10T12:00:00.000Z' };
const NO_CREDENTIALS = { configured: false, unreadable: false, clientEmail: null, projectId: null, keyIdTail: null, updatedAt: null };
/** The opt-in a browser holds for itself; `as('CUSTOMER')` signs in user 7. */
const DEVICE_CONSENT = { userId: 7, grantedAt: '2026-11-09T10:00:00.000Z', policyVersion: 1 };
const VALID_CLAIM = { measurementId: MEASUREMENT_ID, deviceConsent: DEVICE_CONSENT };

interface FakeResponse {
  statusCode: number;
  body: any;
  headers: Record<string, string>;
  status(code: number): FakeResponse;
  json(body: unknown): FakeResponse;
  set(name: string, value: string): FakeResponse;
}

function fakeResponse(): FakeResponse {
  const res: FakeResponse = {
    statusCode: 200,
    body: undefined,
    headers: {},
    status(code) { res.statusCode = code; return res; },
    json(body) { res.body = body; return res; },
    set(name, value) { res.headers[name] = value; return res; },
  };
  return res;
}

/**
 * Run one handler to completion. Always `await` one call before starting the
 * next: the handlers load their service with a lazy `import()`, and when two
 * of them do that at the same moment Vitest hands the second one the real,
 * unmocked module (seen while writing this file — the second request then
 * tried to open a database connection).
 */
async function run(handler: (...args: any[]) => unknown, req: Record<string, unknown>) {
  const res = fakeResponse();
  const next = vi.fn();
  await handler({ params: {}, body: {}, headers: {}, query: {}, ...req }, res, next);
  return { res, next, error: next.mock.calls[0]?.[0] as (Error & { statusCode?: number; code?: string }) | undefined };
}

const as = (roleName: string) => ({ user: { userId: 7, roleName } });

type Layer = { route?: { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (...args: any[]) => unknown }> } };

function routes(router: Router): Array<{ key: string; handlers: Array<(...args: any[]) => unknown> }> {
  const out: Array<{ key: string; handlers: Array<(...args: any[]) => unknown> }> = [];
  for (const layer of (router as unknown as { stack: Layer[] }).stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) {
      out.push({ key: `${method.toUpperCase()} ${layer.route.path}`, handlers: layer.route.stack.map((item) => item.handle) });
    }
  }
  return out;
}

const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');

/** Every admin handler, with a request that would succeed for an admin. */
const ADMIN_HANDLERS: Array<[string, (...args: any[]) => unknown, Record<string, unknown>, keyof typeof mocks]> = [
  ['read the settings', adminController.getGoogleAnalyticsSettings, {}, 'getGoogleAnalyticsAdminView'],
  ['change the settings', adminController.updateGoogleAnalyticsSettings, { body: VALID_BODY }, 'updateGoogleAnalyticsSettings'],
  ['upload the service-account key', adminController.saveGoogleAnalyticsCredentials, { body: { serviceAccountJson: KEY_TEXT } }, 'saveGoogleAnalyticsServiceAccount'],
  ['remove the service-account key', adminController.removeGoogleAnalyticsCredentials, {}, 'removeGoogleAnalyticsServiceAccount'],
  ['run "Test connection"', adminController.testGoogleAnalyticsConnection, {}, 'testGoogleAnalyticsConnection'],
  ['read the reports', adminController.getGoogleAnalyticsReport, { query: { days: '28' } }, 'getGoogleAnalyticsReport'],
];

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.getGoogleAnalyticsAdminView.mockResolvedValue({ ...VALID_BODY, enabled: false, active: false, trackingStatus: 'disabled' });
  mocks.updateGoogleAnalyticsSettings.mockResolvedValue({ ...VALID_BODY, active: true, trackingStatus: 'enabled_unverified' });
  mocks.getPublicGoogleAnalyticsConfig.mockResolvedValue({ enabled: false });
  mocks.claimGoogleAnalyticsEvents.mockResolvedValue({ status: 'ok', consent: 'granted', events: [] });
  mocks.screenGoogleAnalyticsProducts.mockResolvedValue({ restricted: [] });
  mocks.getGoogleAnalyticsCredentialStatus.mockResolvedValue(NO_CREDENTIALS);
  mocks.saveGoogleAnalyticsServiceAccount.mockResolvedValue(CREDENTIALS);
  mocks.removeGoogleAnalyticsServiceAccount.mockResolvedValue(NO_CREDENTIALS);
  mocks.testGoogleAnalyticsConnection.mockResolvedValue({ outcome: { ok: false, code: 'credentials_missing', message: 'x', apiReached: false, streamMatched: null, deliverySeen: false }, steps: [], standIn: false, settings: { ...VALID_BODY, trackingStatus: 'enabled_unverified' } });
  mocks.getGoogleAnalyticsReport.mockResolvedValue({ available: false, reason: 'credentials_missing', message: 'x' });
  mocks.getSetting.mockResolvedValue(null);
  mocks.upsertSetting.mockResolvedValue({ key: 'x', value: {} });
});

describe('admin authorization', () => {
  const NON_ADMIN_ROLES = ['CUSTOMER', 'VENDOR', 'DELIVERY', 'CASHIER', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'SUPPORT', ''];

  it.each(ADMIN_HANDLERS)('refuses to %s without a session', async (_label, handler, req, service) => {
    const { error, res } = await run(handler, req);
    expect(error).toMatchObject({ statusCode: 401 });
    expect(res.body).toBeUndefined();
    expect(mocks[service]).not.toHaveBeenCalled();
  });

  it.each(NON_ADMIN_ROLES)('refuses role %j on every admin endpoint', async (roleName) => {
    for (const [label, handler, req, service] of ADMIN_HANDLERS) {
      const { error, res } = await run(handler, { ...as(roleName), ...req });
      expect(error, label).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
      expect(res.body, label).toBeUndefined();
      expect(mocks[service], label).not.toHaveBeenCalled();
    }
  });

  it.each(['ADMIN', 'SUPER_ADMIN'])('lets %s use every admin endpoint', async (roleName) => {
    for (const [label, handler, req, service] of ADMIN_HANDLERS) {
      const { next, res } = await run(handler, { ...as(roleName), ...req });
      expect(next, label).not.toHaveBeenCalled();
      expect(res.body, label).toMatchObject({ success: true });
      expect(mocks[service], label).toHaveBeenCalled();
    }
  });

  it('guards every route with authenticate and an ADMIN / SUPER_ADMIN role check ahead of the handler', async () => {
    const { adminRoutes } = await import('../src/routes/admin.routes.js');
    const registered = routes(adminRoutes);
    const expected: Array<[string, (...args: any[]) => unknown]> = [
      ['GET /google-analytics', adminController.getGoogleAnalyticsSettings],
      ['PUT /google-analytics', adminController.updateGoogleAnalyticsSettings],
      ['PUT /google-analytics/credentials', adminController.saveGoogleAnalyticsCredentials],
      ['DELETE /google-analytics/credentials', adminController.removeGoogleAnalyticsCredentials],
      ['POST /google-analytics/test', adminController.testGoogleAnalyticsConnection],
      ['GET /google-analytics/report', adminController.getGoogleAnalyticsReport],
    ];
    // Nothing else exists under the prefix — in particular, nothing that reads the key back.
    expect(registered.filter((item) => item.key.includes('/google-analytics')).map((item) => item.key).sort()).toEqual(expected.map(([key]) => key).sort());

    const source = read('src/routes/admin.routes.ts');
    for (const [key, handler] of expected) {
      const route = registered.find((item) => item.key === key)!;
      expect(route.handlers, `${key}: role guard + handler`).toHaveLength(2);
      expect(route.handlers[1], key).toBe(handler);
      const [method, routePath] = key.split(' ');
      expect(source, key).toContain(`router.${method.toLowerCase()}('${routePath}', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.`);
    }
    // Every admin route sits behind the router-level session check.
    expect(source.indexOf('router.use(authenticate);')).toBeGreaterThan(-1);
    expect(source.indexOf('router.use(authenticate);')).toBeLessThan(source.indexOf("'/google-analytics'"));
  });
});

describe('settings at the HTTP boundary', () => {
  const invalidBodies: Array<[string, unknown]> = [
    ['an empty body', {}],
    ['a missing property ID field', { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: '' }],
    ['a non-boolean switch', { ...VALID_BODY, enabled: 'true' }],
    ['a numeric property ID', { ...VALID_BODY, propertyId: 123456789 }],
    ['an over-long Measurement ID', { ...VALID_BODY, measurementId: `G-${'A'.repeat(60)}` }],
    ['an unknown top-level field', { ...VALID_BODY, scriptUrl: 'https://evil.example/gtag.js' }],
    // The key has its own write-only endpoint; it can never ride along with the settings.
    ['a service-account key', { ...VALID_BODY, serviceAccountJson: KEY_TEXT }],
    ['an API secret', { ...VALID_BODY, apiSecret: 'not-a-real-secret' }],
    ['a client-supplied activation time', { ...VALID_BODY, activatedAt: '2000-01-01T00:00:00.000Z' }],
    ['a client-supplied verification', { ...VALID_BODY, verification: { lastTestOk: true, lastVerifiedAt: '2026-11-10T00:00:00.000Z' } }],
    ['a client-supplied status', { ...VALID_BODY, trackingStatus: 'enabled_receiving' }],
    ['a role', { ...VALID_BODY, actorRole: 'SUPER_ADMIN' }],
    ['a backfill switch', { ...VALID_BODY, backfill: true }],
    ['a debug switch for every visitor', { ...VALID_BODY, debugMode: true }],
  ];

  it.each(invalidBodies)('rejects %s without calling the service', async (_label, body) => {
    const { error } = await run(adminController.updateGoogleAnalyticsSettings, { ...as('SUPER_ADMIN'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.updateGoogleAnalyticsSettings).not.toHaveBeenCalled();
  });

  it('passes a well-formed body through unchanged, with the session user and no role from the token', async () => {
    await run(adminController.updateGoogleAnalyticsSettings, { ...as('ADMIN'), body: VALID_BODY });
    expect(mocks.updateGoogleAnalyticsSettings).toHaveBeenCalledWith(7, VALID_BODY);
    expect(mocks.updateGoogleAnalyticsSettings.mock.calls[0]).toHaveLength(2);
  });

  it('returns the settings together with the state of the key, and forbids caching', async () => {
    mocks.getGoogleAnalyticsCredentialStatus.mockResolvedValue(CREDENTIALS);
    const requests: Array<[(...args: any[]) => unknown, Record<string, unknown>]> = [
      [adminController.getGoogleAnalyticsSettings, as('ADMIN')],
      [adminController.updateGoogleAnalyticsSettings, { ...as('ADMIN'), body: VALID_BODY }],
    ];
    for (const [handler, req] of requests) {
      const { res, error } = await run(handler, req);
      expect(error).toBeUndefined();
      expect(res.body.data).toMatchObject({ measurementId: MEASUREMENT_ID, credentials: CREDENTIALS });
      expect(res.headers['Cache-Control']).toBe('no-store');
    }
  });

  it('answers a change with the settings as stored afterwards, not with what was sent', async () => {
    mocks.getGoogleAnalyticsAdminView.mockResolvedValue({ ...VALID_BODY, measurementId: 'G-STORED00001', active: true, trackingStatus: 'enabled_unverified' });
    const { res } = await run(adminController.updateGoogleAnalyticsSettings, { ...as('ADMIN'), body: VALID_BODY });
    expect(res.body.data.measurementId).toBe('G-STORED00001');
  });

  it('surfaces a service refusal (for example an invalid Measurement ID, or a container change by an Admin)', async () => {
    for (const failure of [
      Object.assign(new Error('bad id'), { statusCode: 400, code: 'INVALID_MEASUREMENT_ID' }),
      Object.assign(new Error('super admin only'), { statusCode: 403, code: 'GTM_REQUIRES_SUPER_ADMIN' }),
    ]) {
      mocks.updateGoogleAnalyticsSettings.mockRejectedValueOnce(failure);
      const { error, res } = await run(adminController.updateGoogleAnalyticsSettings, { ...as('ADMIN'), body: VALID_BODY });
      expect(error).toBe(failure);
      expect(res.body).toBeUndefined();
    }
  });
});

describe('the generic settings route cannot bypass the validated endpoint', () => {
  it.each(['google_analytics', 'GOOGLE_ANALYTICS', ' google_analytics '])('refuses to write the reserved key %j', async (key) => {
    const { error } = await run(adminController.upsertSetting, {
      ...as('SUPER_ADMIN'),
      params: { key },
      body: { value: { enabled: true, measurementId: 'anything', gtmContainerId: 'GTM-EVIL', verification: { lastTestOk: true } } },
    });
    expect(error).toMatchObject({ statusCode: 400, code: 'RESERVED_SETTING_KEY' });
    expect(error!.message).toContain('/api/v1/admin/google-analytics');
    expect(mocks.upsertSetting).not.toHaveBeenCalled();
    expect(mocks.recordAdminAudit).not.toHaveBeenCalled();
  });

  it('still refuses the Meta Pixel key and still writes every other setting', async () => {
    const pixel = await run(adminController.upsertSetting, { ...as('SUPER_ADMIN'), params: { key: 'meta_pixel' }, body: { value: {} } });
    expect(pixel.error).toMatchObject({ code: 'RESERVED_SETTING_KEY' });

    const { next, res } = await run(adminController.upsertSetting, { ...as('ADMIN'), params: { key: 'maintenance_mode' }, body: { value: { enabled: false } } });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.upsertSetting).toHaveBeenCalledWith(7, 'maintenance_mode', { enabled: false }, undefined);
    expect(res.statusCode).toBe(201);
  });

  it.each(['google_analytics_v2', 'google', 'analytics', 'constructor', '__proto__'])('does not mistake the ordinary key %j for the reserved one', async (key) => {
    const { next } = await run(adminController.upsertSetting, { ...as('ADMIN'), params: { key }, body: { value: { enabled: false } } });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.upsertSetting).toHaveBeenCalledWith(7, key, { enabled: false }, undefined);
  });
});

describe('the service-account key is write-only', () => {
  it('accepts the key file as text and answers with its status only', async () => {
    const { res, next } = await run(adminController.saveGoogleAnalyticsCredentials, { ...as('ADMIN'), body: { serviceAccountJson: KEY_TEXT } });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.saveGoogleAnalyticsServiceAccount).toHaveBeenCalledWith(7, KEY_TEXT);
    expect(res.body).toEqual({ success: true, data: CREDENTIALS });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(JSON.stringify(res.body)).not.toContain('SECRET-KEY-MATERIAL');
  });

  it.each([
    ['no key', {}],
    ['an empty key', { serviceAccountJson: '' }],
    ['a key sent as an object', { serviceAccountJson: JSON.parse(KEY_TEXT) }],
    ['an over-sized key', { serviceAccountJson: 'x'.repeat(20_001) }],
    ['an extra field', { serviceAccountJson: KEY_TEXT, tokenUri: 'https://evil.example/token' }],
    ['the key under another name', { serviceAccountKey: KEY_TEXT }],
  ])('rejects an upload with %s', async (_label, body) => {
    const { error } = await run(adminController.saveGoogleAnalyticsCredentials, { ...as('ADMIN'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.saveGoogleAnalyticsServiceAccount).not.toHaveBeenCalled();
  });

  it('removes the key for the session user', async () => {
    const { res } = await run(adminController.removeGoogleAnalyticsCredentials, as('SUPER_ADMIN'));
    expect(mocks.removeGoogleAnalyticsServiceAccount).toHaveBeenCalledWith(7);
    expect(res.body).toEqual({ success: true, data: NO_CREDENTIALS });
  });

  it('does not report a removal that failed', async () => {
    mocks.removeGoogleAnalyticsServiceAccount.mockRejectedValueOnce(new Error('database unavailable'));
    const { error, res } = await run(adminController.removeGoogleAnalyticsCredentials, as('ADMIN'));
    expect(error?.message).toBe('database unavailable');
    expect(res.body).toBeUndefined();
  });

  it('no admin handler in the controller reads the key back', () => {
    const source = read('src/controllers/admin.controller.ts');
    const block = source.slice(source.indexOf('// ---- Google Analytics 4 (analytics) ----'), source.indexOf('// ---- Email templates ----'));
    expect(block.length).toBeGreaterThan(500);
    for (const forbidden of ['decryptSecret', 'private_key', 'getAccessToken', 'secretsKeyManagement']) expect(block).not.toContain(forbidden);
  });
});

describe('"Test connection" and reports', () => {
  it('runs the test for the session user and returns each step, the outcome and the refreshed settings', async () => {
    mocks.getGoogleAnalyticsCredentialStatus.mockResolvedValue(CREDENTIALS);
    const { res } = await run(adminController.testGoogleAnalyticsConnection, { ...as('ADMIN'), body: { measurementId: 'G-IGNORED0001' } });
    expect(mocks.testGoogleAnalyticsConnection).toHaveBeenCalledWith(7);
    expect(res.body.data).toMatchObject({ outcome: { code: 'credentials_missing' }, steps: [], standIn: false, settings: { trackingStatus: 'enabled_unverified', credentials: CREDENTIALS } });
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it.each([['7', 7], ['28', 28], ['90', 90]])('reads the report for a %s-day range', async (days, expected) => {
    await run(adminController.getGoogleAnalyticsReport, { ...as('ADMIN'), query: { days } });
    expect(mocks.getGoogleAnalyticsReport).toHaveBeenCalledWith(expected);
  });

  it('defaults to 28 days', async () => {
    const { res } = await run(adminController.getGoogleAnalyticsReport, as('ADMIN'));
    expect(mocks.getGoogleAnalyticsReport).toHaveBeenCalledWith(28);
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it.each([
    ['another range', { days: '365' }],
    ['a number that is not offered', { days: '1' }],
    ['a property of the caller\'s choosing', { days: '28', propertyId: '999999999' }],
    ['a start date', { days: '28', startDate: '2020-01-01' }],
    ['a dimension', { days: '28', dimension: 'userId' }],
  ])('rejects a report request with %s', async (_label, query) => {
    const { error } = await run(adminController.getGoogleAnalyticsReport, { ...as('ADMIN'), query });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.getGoogleAnalyticsReport).not.toHaveBeenCalled();
  });
});

describe('public and customer endpoints', () => {
  it('registers exactly two public reads and one authenticated claim route', async () => {
    const { analyticsRoutes } = await import('../src/routes/analytics.routes.js');
    const gaRoutes = routes(analyticsRoutes).filter((item) => item.key.includes('google-analytics'));
    expect(gaRoutes.map((item) => item.key).sort()).toEqual([
      'GET /google-analytics/config',
      'GET /google-analytics/products/screen',
      'POST /google-analytics/events/claim',
    ]);

    const config = gaRoutes.find((item) => item.key === 'GET /google-analytics/config')!;
    expect(config.handlers).toEqual([analyticsController.googleAnalyticsConfig]);

    const screen = gaRoutes.find((item) => item.key === 'GET /google-analytics/products/screen')!;
    expect(screen.handlers).toEqual([analyticsController.screenGoogleAnalyticsProducts]);

    const claim = gaRoutes.find((item) => item.key === 'POST /google-analytics/events/claim')!;
    expect(claim.handlers).toHaveLength(2);
    expect(claim.handlers[1]).toBe(analyticsController.claimGoogleAnalyticsEvents);
    expect(read('src/routes/analytics.routes.ts')).toContain(
      "router.post('/google-analytics/events/claim', authenticate, analyticsController.claimGoogleAnalyticsEvents);",
    );

    // The session check in front of the claim route rejects a request with no token.
    const { error } = await run(claim.handlers[0], { headers: {} });
    expect(error).toMatchObject({ statusCode: 401 });
  });

  it('leaves the Meta Pixel routes exactly as they were', async () => {
    const { analyticsRoutes } = await import('../src/routes/analytics.routes.js');
    expect(routes(analyticsRoutes).filter((item) => item.key.includes('meta-pixel')).map((item) => item.key).sort())
      .toEqual(['GET /meta-pixel/config', 'POST /meta-pixel/conversions/claim']);
  });

  it('serves the public configuration without a session, briefly cacheable, and with nothing but public identifiers', async () => {
    const config = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: null, consentVersion: 1 };
    mocks.getPublicGoogleAnalyticsConfig.mockResolvedValueOnce(config);
    const { res, next } = await run(analyticsController.googleAnalyticsConfig, {});
    expect(next).not.toHaveBeenCalled();
    expect(res.body).toEqual({ success: true, data: config });
    expect(res.headers['Cache-Control']).toBe('public, max-age=30');
    expect(mocks.getGoogleAnalyticsCredentialStatus).not.toHaveBeenCalled();
  });

  it('answers which product ids must not be reported: ids in, ids out, no session needed', async () => {
    mocks.screenGoogleAnalyticsProducts.mockResolvedValueOnce({ restricted: [77] });
    const { res, next } = await run(analyticsController.screenGoogleAnalyticsProducts, { query: { ids: '55,77,3' } });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.screenGoogleAnalyticsProducts).toHaveBeenCalledWith([55, 77, 3]);
    expect(res.body).toEqual({ success: true, data: { restricted: [77] } });
    expect(res.headers['Cache-Control']).toBe('public, max-age=120');
  });

  it('gives a signed-in caller the same answer: the account is not passed on', async () => {
    await run(analyticsController.screenGoogleAnalyticsProducts, { ...as('CUSTOMER'), query: { ids: '55' } });
    expect(mocks.screenGoogleAnalyticsProducts).toHaveBeenCalledWith([55]);
    expect(mocks.screenGoogleAnalyticsProducts.mock.calls[0]).toHaveLength(1);
  });

  it('accepts up to 100 ids', async () => {
    const ids = Array.from({ length: 100 }, (_, index) => index + 1);
    const { next } = await run(analyticsController.screenGoogleAnalyticsProducts, { query: { ids: ids.join(',') } });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.screenGoogleAnalyticsProducts).toHaveBeenCalledWith(ids);
  });

  it.each([
    ['no ids', {}],
    ['an empty list', { ids: '' }],
    ['101 ids', { ids: Array.from({ length: 101 }, (_, index) => index + 1).join(',') }],
    ['a product name', { ids: 'amoxicillin' }],
    ['a negative id', { ids: '-5' }],
    ['a zero id', { ids: '0' }],
    ['an id with a leading zero', { ids: '007' }],
    ['a decimal', { ids: '5.5' }],
    ['a trailing comma', { ids: '5,' }],
    ['spaces', { ids: '5, 6' }],
    ['an id too long to be one', { ids: '1234567890123' }],
    ['a repeated parameter', { ids: ['5', '6'] }],
    ['anything besides ids', { ids: '5', userId: '7' }],
    ['a search term alongside', { ids: '5', q: 'pain relief' }],
  ])('rejects a product screen carrying %s', async (_label, query) => {
    const { error } = await run(analyticsController.screenGoogleAnalyticsProducts, { query });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.screenGoogleAnalyticsProducts).not.toHaveBeenCalled();
  });

  it('refuses a claim without a session', async () => {
    const { error } = await run(analyticsController.claimGoogleAnalyticsEvents, { body: VALID_CLAIM });
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.claimGoogleAnalyticsEvents).not.toHaveBeenCalled();
  });

  it.each([
    ['no Measurement ID', { deviceConsent: DEVICE_CONSENT }],
    ['a malformed Measurement ID', { ...VALID_CLAIM, measurementId: 'UA-1234-5' }],
    ['a lower-case Measurement ID', { ...VALID_CLAIM, measurementId: 'g-abc1234567' }],
    ['a client-claimed purchase', { ...VALID_CLAIM, event: 'purchase', value: 999999, currency: 'NGN' }],
    ['a client-supplied transaction', { ...VALID_CLAIM, transactionId: 'T-1' }],
    ['a client-supplied order reference', { ...VALID_CLAIM, orderId: 1 }],
    ['a client-supplied event list', { ...VALID_CLAIM, events: [{ event: 'purchase', value: 1, currency: 'NGN' }] }],
    ['a client-supplied refund', { ...VALID_CLAIM, refund: { orderId: 1, value: 10 } }],
    // Nothing in a request can reach back before consent.
    ['a backfill request', { ...VALID_CLAIM, backfill: true }],
    ['a "since" time', { ...VALID_CLAIM, since: '2020-01-01T00:00:00.000Z' }],
    ['a clock of its own', { ...VALID_CLAIM, now: '2020-01-01T00:00:00.000Z' }],
    ['an account of its own', { ...VALID_CLAIM, userId: 999 }],
    // Account-level consent alone is not enough: the browser must present its own opt-in.
    ['no device opt-in', { measurementId: MEASUREMENT_ID }],
    ['a device opt-in that is just "true"', { measurementId: MEASUREMENT_ID, deviceConsent: true }],
    ['a device opt-in with no account', { measurementId: MEASUREMENT_ID, deviceConsent: { grantedAt: DEVICE_CONSENT.grantedAt, policyVersion: 1 } }],
    ['a device opt-in with no time', { measurementId: MEASUREMENT_ID, deviceConsent: { userId: 7, policyVersion: 1 } }],
    ['a device opt-in with an unparseable time', { measurementId: MEASUREMENT_ID, deviceConsent: { ...DEVICE_CONSENT, grantedAt: 'yesterday' } }],
    ['a device opt-in with a notice version of zero', { measurementId: MEASUREMENT_ID, deviceConsent: { ...DEVICE_CONSENT, policyVersion: 0 } }],
    ['a device opt-in carrying extra fields', { measurementId: MEASUREMENT_ID, deviceConsent: { ...DEVICE_CONSENT, status: 'granted', email: 'a@b.c' } }],
  ])('rejects a claim carrying %s', async (_label, body) => {
    const { error } = await run(analyticsController.claimGoogleAnalyticsEvents, { ...as('CUSTOMER'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.claimGoogleAnalyticsEvents).not.toHaveBeenCalled();
  });

  it('derives the claim from the session user only, and forbids caching the answer', async () => {
    const event = { event: 'purchase', eventId: 'wmpc.purchase.abc', transactionId: 'wmpc.abc', value: 10, currency: 'NGN', items: [] };
    mocks.claimGoogleAnalyticsEvents.mockResolvedValueOnce({ status: 'ok', consent: 'granted', events: [event] });
    const { res, next } = await run(analyticsController.claimGoogleAnalyticsEvents, { ...as('CUSTOMER'), body: VALID_CLAIM });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.claimGoogleAnalyticsEvents).toHaveBeenCalledWith(7, { measurementId: MEASUREMENT_ID, deviceConsent: DEVICE_CONSENT });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body.data.events).toEqual([event]);
  });

  it('never takes the account from the request body: a device opt-in naming someone else is judged against the session user', async () => {
    mocks.claimGoogleAnalyticsEvents.mockResolvedValueOnce({ status: 'consent_required', consent: 'device_required', events: [] });
    const foreign = { ...DEVICE_CONSENT, userId: 999 };
    const { res } = await run(analyticsController.claimGoogleAnalyticsEvents, { ...as('CUSTOMER'), body: { measurementId: MEASUREMENT_ID, deviceConsent: foreign } });
    expect(mocks.claimGoogleAnalyticsEvents).toHaveBeenCalledWith(7, { measurementId: MEASUREMENT_ID, deviceConsent: foreign });
    expect(res.body.data).toEqual({ status: 'consent_required', consent: 'device_required', events: [] });
  });

  it('reports a tracking failure as an ordinary error on its own request', async () => {
    mocks.claimGoogleAnalyticsEvents.mockRejectedValueOnce(new Error('database unavailable'));
    const { error, res } = await run(analyticsController.claimGoogleAnalyticsEvents, { ...as('CUSTOMER'), body: VALID_CLAIM });
    expect(error?.message).toBe('database unavailable');
    expect(res.body).toBeUndefined();
  });
});

describe('nothing else in the backend was given a way to send data to Google Analytics', () => {
  it('no server code refers to Google\'s tag or collection endpoints: events reach Google from the visitor\'s browser only', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|js|mjs)$/.test(entry.name) && /google-analytics\.com|googletagmanager\.com|\/mp\/collect|\/g\/collect|measurement_protocol/i.test(fs.readFileSync(full, 'utf8'))) offenders.push(path.relative(path.resolve('src'), full));
      }
    };
    walk(path.resolve('src'));
    expect(offenders).toEqual([]);
  });
});
