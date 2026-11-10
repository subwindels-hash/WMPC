import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';
import { ZodError } from 'zod';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

// ---------------------------------------------------------------------------
// Meta Pixel — HTTP surface and authorization boundary.
//
// Three things must never regress:
//   1. only ADMIN / SUPER_ADMIN can read or change the Pixel settings, and the
//      generic settings route cannot be used to bypass the validated endpoint;
//   2. the public endpoint is read-only configuration and nothing else;
//   3. a browser cannot submit a conversion: the only write route takes the
//      Pixel ID it initialised and requires a session.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  getMetaPixelAdminView: vi.fn(),
  updateMetaPixelSettings: vi.fn(),
  getPublicMetaPixelConfig: vi.fn(),
  claimMetaPixelConversions: vi.fn(),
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
vi.mock('../src/services/metaPixel.service.js', async (importOriginal) => ({
  // Keep the real request schema; replace everything that would touch a database.
  ...(await importOriginal<typeof import('../src/services/metaPixel.service.js')>()),
  getMetaPixelAdminView: mocks.getMetaPixelAdminView,
  updateMetaPixelSettings: mocks.updateMetaPixelSettings,
  getPublicMetaPixelConfig: mocks.getPublicMetaPixelConfig,
  claimMetaPixelConversions: mocks.claimMetaPixelConversions,
}));

const adminController = await import('../src/controllers/admin.controller.js');
const analyticsController = await import('../src/controllers/analytics.controller.js');

const PIXEL_ID = '123456789012345';
const VALID_BODY = { enabled: true, pixelId: PIXEL_ID, events: { sign_up: true, lead: false, purchase: true, booking: false } };
/** The opt-in a browser holds for itself; `as('CUSTOMER')` signs in user 7. */
const DEVICE_CONSENT = { userId: 7, grantedAt: '2026-11-09T10:00:00.000Z', policyVersion: 1 };
const VALID_CLAIM = { pixelId: PIXEL_ID, deviceConsent: DEVICE_CONSENT };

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

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.getMetaPixelAdminView.mockResolvedValue({ enabled: false, pixelId: '', active: false });
  mocks.updateMetaPixelSettings.mockResolvedValue({ ...VALID_BODY, active: true });
  mocks.getPublicMetaPixelConfig.mockResolvedValue({ enabled: false });
  mocks.claimMetaPixelConversions.mockResolvedValue({ status: 'ok', consent: 'granted', events: [] });
  mocks.getSetting.mockResolvedValue(null);
  mocks.upsertSetting.mockResolvedValue({ key: 'x', value: {} });
});

describe('admin authorization', () => {
  const NON_ADMIN_ROLES = ['CUSTOMER', 'VENDOR', 'DELIVERY', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'SUPPORT', ''];

  it('refuses to show the settings without a session', async () => {
    const { error } = await run(adminController.getMetaPixelSettings, {});
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.getMetaPixelAdminView).not.toHaveBeenCalled();
  });

  it('refuses to change the settings without a session', async () => {
    const { error } = await run(adminController.updateMetaPixelSettings, { body: VALID_BODY });
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.updateMetaPixelSettings).not.toHaveBeenCalled();
  });

  it.each(NON_ADMIN_ROLES)('refuses role %j for both reading and changing the settings', async (roleName) => {
    const readAttempt = await run(adminController.getMetaPixelSettings, as(roleName));
    expect(readAttempt.error).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const writeAttempt = await run(adminController.updateMetaPixelSettings, { ...as(roleName), body: VALID_BODY });
    expect(writeAttempt.error).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(mocks.getMetaPixelAdminView).not.toHaveBeenCalled();
    expect(mocks.updateMetaPixelSettings).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'SUPER_ADMIN'])('lets %s read and change the settings', async (roleName) => {
    const readAttempt = await run(adminController.getMetaPixelSettings, as(roleName));
    expect(readAttempt.next).not.toHaveBeenCalled();
    expect(readAttempt.res.body).toMatchObject({ success: true, data: { enabled: false } });

    const writeAttempt = await run(adminController.updateMetaPixelSettings, { ...as(roleName), body: VALID_BODY });
    expect(writeAttempt.next).not.toHaveBeenCalled();
    expect(mocks.updateMetaPixelSettings).toHaveBeenCalledWith(7, VALID_BODY);
    expect(writeAttempt.res.body).toMatchObject({ success: true, data: { active: true } });
  });

  it('guards both routes with authenticate and an ADMIN / SUPER_ADMIN role check ahead of the handler', async () => {
    const { adminRoutes } = await import('../src/routes/admin.routes.js');
    const registered = routes(adminRoutes);
    for (const key of ['GET /meta-pixel', 'PUT /meta-pixel']) {
      const route = registered.find((item) => item.key === key);
      expect(route, `${key} must be registered`).toBeDefined();
      expect(route!.handlers, `${key}: role guard + handler`).toHaveLength(2);
    }
    expect(registered.find((item) => item.key === 'GET /meta-pixel')!.handlers[1]).toBe(adminController.getMetaPixelSettings);
    expect(registered.find((item) => item.key === 'PUT /meta-pixel')!.handlers[1]).toBe(adminController.updateMetaPixelSettings);

    const source = read('src/routes/admin.routes.ts');
    expect(source).toContain("router.get('/meta-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getMetaPixelSettings);");
    expect(source).toContain("router.put('/meta-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.updateMetaPixelSettings);");
    // Every admin route sits behind the router-level session check.
    expect(source.indexOf('router.use(authenticate);')).toBeGreaterThan(-1);
    expect(source.indexOf('router.use(authenticate);')).toBeLessThan(source.indexOf("'/meta-pixel'"));
    // No other verb can change the settings.
    expect(registered.filter((item) => item.key.endsWith(' /meta-pixel')).map((item) => item.key).sort()).toEqual(['GET /meta-pixel', 'PUT /meta-pixel']);
  });
});

describe('admin settings validation at the HTTP boundary', () => {
  const invalidBodies: Array<[string, unknown]> = [
    ['an empty body', {}],
    ['a missing events object', { enabled: true, pixelId: PIXEL_ID }],
    ['a non-boolean switch', { ...VALID_BODY, enabled: 'true' }],
    ['a numeric Pixel ID', { ...VALID_BODY, pixelId: 123456789012345 }],
    ['an event outside the allowlist', { ...VALID_BODY, events: { ...VALID_BODY.events, add_to_cart: true } }],
    ['a page-view event', { ...VALID_BODY, events: { ...VALID_BODY.events, page_view: true } }],
    ['a missing event', { ...VALID_BODY, events: { sign_up: true, lead: true, purchase: true } }],
    ['an unknown top-level field', { ...VALID_BODY, scriptUrl: 'https://evil.example/pixel.js' }],
    // There is no server-to-Meta channel, so there is nowhere to put a secret.
    ['a Meta access token', { ...VALID_BODY, accessToken: 'EAAB-not-a-real-token' }],
    ['a Conversions API token', { ...VALID_BODY, conversionsApiToken: 'EAAB-not-a-real-token' }],
    ['a test event code', { ...VALID_BODY, testEventCode: 'TEST12345' }],
    ['a client-supplied activation time', { ...VALID_BODY, activatedAt: { purchase: '2000-01-01T00:00:00.000Z' } }],
    // Consent is prospective only: there is no backfill, look-back or reporting window to configure.
    ['a backfill switch', { ...VALID_BODY, backfill: true }],
    ['a historical-backfill switch', { ...VALID_BODY, historicalBackfill: true }],
    ['a look-back period', { ...VALID_BODY, lookbackHours: 72 }],
    ['a reporting window', { ...VALID_BODY, conversionWindowHours: 72 }],
    ['a maximum age', { ...VALID_BODY, conversionMaxAgeHours: 8760 }],
    ['an attempt to switch prospective-only consent off', { ...VALID_BODY, prospectiveConsentOnly: false }],
  ];

  it.each(invalidBodies)('rejects %s without calling the service', async (_label, body) => {
    const { error } = await run(adminController.updateMetaPixelSettings, { ...as('SUPER_ADMIN'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.updateMetaPixelSettings).not.toHaveBeenCalled();
  });

  it('passes a well-formed body through unchanged', async () => {
    await run(adminController.updateMetaPixelSettings, { ...as('ADMIN'), body: VALID_BODY });
    expect(mocks.updateMetaPixelSettings).toHaveBeenCalledWith(7, VALID_BODY);
  });

  it('surfaces a service validation error (for example an invalid Pixel ID)', async () => {
    const failure = Object.assign(new Error('bad id'), { statusCode: 400, code: 'INVALID_PIXEL_ID' });
    mocks.updateMetaPixelSettings.mockRejectedValueOnce(failure);
    const { error, res } = await run(adminController.updateMetaPixelSettings, { ...as('ADMIN'), body: VALID_BODY });
    expect(error).toBe(failure);
    expect(res.body).toBeUndefined();
  });
});

describe('the generic settings route cannot bypass the validated endpoint', () => {
  it.each(['meta_pixel', 'META_PIXEL', ' meta_pixel '])('refuses to write the reserved key %j', async (key) => {
    const { error } = await run(adminController.upsertSetting, {
      ...as('SUPER_ADMIN'),
      params: { key },
      body: { value: { enabled: true, pixelId: 'anything', events: { page_view: true } } },
    });
    expect(error).toMatchObject({ statusCode: 400, code: 'RESERVED_SETTING_KEY' });
    expect(mocks.upsertSetting).not.toHaveBeenCalled();
    expect(mocks.recordAdminAudit).not.toHaveBeenCalled();
  });

  it('still writes every other setting', async () => {
    const { next, res } = await run(adminController.upsertSetting, {
      ...as('ADMIN'),
      params: { key: 'maintenance_mode' },
      body: { value: { enabled: false } },
    });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.upsertSetting).toHaveBeenCalledWith(7, 'maintenance_mode', { enabled: false }, undefined);
    expect(res.statusCode).toBe(201);
  });

  // The reserved-key lookup must be an exact match: names that happen to exist
  // on every JavaScript object are ordinary setting keys, not reserved ones.
  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'meta_pixel_v2', 'meta'])(
    'does not mistake the ordinary key %j for a reserved one',
    async (key) => {
      const { next } = await run(adminController.upsertSetting, {
        ...as('ADMIN'),
        params: { key },
        body: { value: { enabled: false } },
      });
      expect(next).not.toHaveBeenCalled();
      expect(mocks.upsertSetting).toHaveBeenCalledWith(7, key, { enabled: false }, undefined);
    },
  );
});

describe('public and customer endpoints', () => {
  it('registers exactly one public read and one authenticated claim route', async () => {
    const { analyticsRoutes } = await import('../src/routes/analytics.routes.js');
    const pixelRoutes = routes(analyticsRoutes).filter((item) => item.key.includes('meta-pixel'));
    expect(pixelRoutes.map((item) => item.key).sort()).toEqual(['GET /meta-pixel/config', 'POST /meta-pixel/conversions/claim']);

    const config = pixelRoutes.find((item) => item.key === 'GET /meta-pixel/config')!;
    expect(config.handlers).toEqual([analyticsController.metaPixelConfig]);

    const claim = pixelRoutes.find((item) => item.key === 'POST /meta-pixel/conversions/claim')!;
    expect(claim.handlers).toHaveLength(2);
    expect(claim.handlers[1]).toBe(analyticsController.claimMetaPixelConversions);
    expect(read('src/routes/analytics.routes.ts')).toContain(
      "router.post('/meta-pixel/conversions/claim', authenticate, analyticsController.claimMetaPixelConversions);",
    );

    // The session check in front of the claim route rejects a request with no token.
    const { error } = await run(claim.handlers[0], { headers: {} });
    expect(error).toMatchObject({ statusCode: 401 });
  });

  it('serves the public configuration without a session and without secrets', async () => {
    mocks.getPublicMetaPixelConfig.mockResolvedValueOnce({ enabled: true, pixelId: PIXEL_ID, events: VALID_BODY.events, consentVersion: 1 });
    const { res, next } = await run(analyticsController.metaPixelConfig, {});
    expect(next).not.toHaveBeenCalled();
    expect(res.body).toEqual({ success: true, data: { enabled: true, pixelId: PIXEL_ID, events: VALID_BODY.events, consentVersion: 1 } });
  });

  it('refuses a claim without a session', async () => {
    const { error } = await run(analyticsController.claimMetaPixelConversions, { body: VALID_CLAIM });
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.claimMetaPixelConversions).not.toHaveBeenCalled();
  });

  it.each([
    ['no Pixel ID', { deviceConsent: DEVICE_CONSENT }],
    ['a malformed Pixel ID', { ...VALID_CLAIM, pixelId: 'abc' }],
    ['a client-claimed purchase', { ...VALID_CLAIM, event: 'purchase', value: 999999, currency: 'NGN' }],
    ['a client-supplied order reference', { ...VALID_CLAIM, orderId: 1 }],
    ['a client-supplied event list', { ...VALID_CLAIM, events: [{ event: 'purchase', value: 1, currency: 'NGN' }] }],
    // Nothing in a request can reach back before consent.
    ['a backfill request', { ...VALID_CLAIM, backfill: true }],
    ['a "since" time', { ...VALID_CLAIM, since: '2020-01-01T00:00:00.000Z' }],
    ['a look-back period', { ...VALID_CLAIM, lookbackHours: 72 }],
    ['a clock of its own', { ...VALID_CLAIM, now: '2020-01-01T00:00:00.000Z' }],
    ['a consent time outside the device opt-in', { ...VALID_CLAIM, consentGrantedAt: '2020-01-01T00:00:00.000Z' }],
    ['an account consent time inside the device opt-in', { pixelId: PIXEL_ID, deviceConsent: { ...DEVICE_CONSENT, accountGrantedAt: '2020-01-01T00:00:00.000Z' } }],
    // Account-level consent alone is not enough: the browser must present its own opt-in.
    ['no device opt-in', { pixelId: PIXEL_ID }],
    ['a device opt-in that is just "true"', { pixelId: PIXEL_ID, deviceConsent: true }],
    ['a device opt-in with no account', { pixelId: PIXEL_ID, deviceConsent: { grantedAt: DEVICE_CONSENT.grantedAt, policyVersion: 1 } }],
    ['a device opt-in with no time', { pixelId: PIXEL_ID, deviceConsent: { userId: 7, policyVersion: 1 } }],
    ['a device opt-in with an unparseable time', { pixelId: PIXEL_ID, deviceConsent: { ...DEVICE_CONSENT, grantedAt: 'yesterday' } }],
    ['a device opt-in with no notice version', { pixelId: PIXEL_ID, deviceConsent: { userId: 7, grantedAt: DEVICE_CONSENT.grantedAt } }],
    ['a device opt-in with a notice version of zero', { pixelId: PIXEL_ID, deviceConsent: { ...DEVICE_CONSENT, policyVersion: 0 } }],
    ['a device opt-in carrying extra fields', { pixelId: PIXEL_ID, deviceConsent: { ...DEVICE_CONSENT, status: 'granted', email: 'a@b.c' } }],
  ])('rejects a claim carrying %s', async (_label, body) => {
    const { error } = await run(analyticsController.claimMetaPixelConversions, { ...as('CUSTOMER'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.claimMetaPixelConversions).not.toHaveBeenCalled();
  });

  it('derives the claim from the session user only, and forbids caching the answer', async () => {
    mocks.claimMetaPixelConversions.mockResolvedValueOnce({ status: 'ok', consent: 'granted', events: [{ event: 'lead', eventId: 'wmpc.lead.abc' }] });
    const { res, next } = await run(analyticsController.claimMetaPixelConversions, { ...as('CUSTOMER'), body: VALID_CLAIM });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.claimMetaPixelConversions).toHaveBeenCalledWith(7, { pixelId: PIXEL_ID, deviceConsent: DEVICE_CONSENT });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body.data.events).toEqual([{ event: 'lead', eventId: 'wmpc.lead.abc' }]);
  });

  it('never takes the account from the request body: a device opt-in naming someone else is judged against the session user', async () => {
    mocks.claimMetaPixelConversions.mockResolvedValueOnce({ status: 'consent_required', consent: 'device_required', events: [] });
    const foreign = { ...DEVICE_CONSENT, userId: 999 };
    const { res } = await run(analyticsController.claimMetaPixelConversions, { ...as('CUSTOMER'), body: { pixelId: PIXEL_ID, deviceConsent: foreign } });
    expect(mocks.claimMetaPixelConversions).toHaveBeenCalledWith(7, { pixelId: PIXEL_ID, deviceConsent: foreign });
    expect(res.body.data).toEqual({ status: 'consent_required', consent: 'device_required', events: [] });
  });

  it('reports a tracking failure as an ordinary error on its own request', async () => {
    mocks.claimMetaPixelConversions.mockRejectedValueOnce(new Error('database unavailable'));
    const { error, res } = await run(analyticsController.claimMetaPixelConversions, { ...as('CUSTOMER'), body: VALID_CLAIM });
    expect(error?.message).toBe('database unavailable');
    expect(res.body).toBeUndefined();
  });
});
