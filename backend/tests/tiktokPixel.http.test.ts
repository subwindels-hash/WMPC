import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import type { Router } from 'express';
import { ZodError } from 'zod';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

// ---------------------------------------------------------------------------
// TikTok Pixel — HTTP surface and authorization boundary.
//
// Three things must never regress:
//   1. only ADMIN / SUPER_ADMIN can read or change the Pixel settings or read
//      its diagnostics, and the generic settings route cannot be used to
//      bypass the validated endpoint;
//   2. the public endpoint is read-only configuration and nothing else — the
//      diagnostics report accepts counters only, never personal data;
//   3. a browser cannot submit a conversion: the only write route takes the
//      Pixel ID it initialised, carries no event payload, and requires a
//      session; purchase events come only from server-verified records.
// ---------------------------------------------------------------------------

const mocks = vi.hoisted(() => ({
  getTikTokPixelAdminView: vi.fn(),
  updateTikTokPixelSettings: vi.fn(),
  getPublicTikTokPixelConfig: vi.fn(),
  claimTikTokPixelConversions: vi.fn(),
  getTikTokPixelDiagnosticView: vi.fn(),
  reportTikTokPixelDiagnostics: vi.fn(),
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
vi.mock('../src/services/tiktokPixel.service.js', async (importOriginal) => ({
  // Keep the real request schemas; replace everything that would touch a database.
  ...(await importOriginal<typeof import('../src/services/tiktokPixel.service.js')>()),
  getTikTokPixelAdminView: mocks.getTikTokPixelAdminView,
  updateTikTokPixelSettings: mocks.updateTikTokPixelSettings,
  getPublicTikTokPixelConfig: mocks.getPublicTikTokPixelConfig,
  claimTikTokPixelConversions: mocks.claimTikTokPixelConversions,
  getTikTokPixelDiagnosticView: mocks.getTikTokPixelDiagnosticView,
  reportTikTokPixelDiagnostics: mocks.reportTikTokPixelDiagnostics,
}));

const adminController = await import('../src/controllers/admin.controller.js');
const analyticsController = await import('../src/controllers/analytics.controller.js');

const PIXEL_ID = 'C1234567890ABCDEF0';
const ALL_EVENTS = [
  'page_view', 'view_content', 'search', 'add_to_cart', 'remove_from_cart', 'initiate_checkout',
  'add_payment_info', 'place_order', 'complete_payment', 'contact', 'submit_form',
] as const;
const VALID_EVENTS = Object.fromEntries(ALL_EVENTS.map((key) => [key, true]));
const VALID_BODY = { enabled: true, pixelId: PIXEL_ID, testMode: false, events: VALID_EVENTS };
/** The opt-in a browser holds for itself; `as('CUSTOMER')` signs in user 7. */
const DEVICE_CONSENT = { userId: 7, grantedAt: '2026-11-09T10:00:00.000Z', policyVersion: 1 };
const VALID_CLAIM = { pixelId: PIXEL_ID, deviceConsent: DEVICE_CONSENT };
const DIAGNOSTIC_VIEW = {
  health: 'active',
  enabled: true,
  pixelId: PIXEL_ID,
  active: true,
  testMode: false,
  consentRequired: true,
  events: VALID_EVENTS,
  activatedAt: Object.fromEntries(ALL_EVENTS.map((key) => [key, '2026-11-01T00:00:00.000Z'])),
  attempted: Object.fromEntries(ALL_EVENTS.map((key) => [key, 0])),
  failed: 0,
  blockedByConsent: 0,
  duplicatesPrevented: 0,
  lastEventAt: null,
  lastError: null,
  lastErrorAt: null,
  lastReleaseAt: null,
  verifiedReleases: 0,
  verifiedPlaceOrders: 0,
  verifiedCompletePayments: 0,
  tiktokConfirmsReceipt: false,
  deliveryConfirmation: 'TikTok confirms receipt only in TikTok Events Manager.',
  testModeNotice: 'Test Events mode is a marker; it does not change delivery.',
  updatedAt: null,
};

interface FakeResponse {
  statusCode: number;
  body: any;
  headers: Record<string, string>;
  status(code: number): FakeResponse;
  json(body: unknown): FakeResponse;
  set(name: string, value: string): FakeResponse;
  end(): FakeResponse;
}

function fakeResponse(): FakeResponse {
  const res: FakeResponse = {
    statusCode: 200,
    body: undefined,
    headers: {},
    status(code) { res.statusCode = code; return res; },
    json(body) { res.body = body; return res; },
    set(name, value) { res.headers[name] = value; return res; },
    end() { return res; },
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
  mocks.getTikTokPixelAdminView.mockResolvedValue({ enabled: false, pixelId: '', active: false });
  mocks.updateTikTokPixelSettings.mockResolvedValue({ ...VALID_BODY, active: true });
  mocks.getPublicTikTokPixelConfig.mockResolvedValue({ enabled: false });
  mocks.claimTikTokPixelConversions.mockResolvedValue({ status: 'ok', consent: 'granted', events: [] });
  mocks.getTikTokPixelDiagnosticView.mockResolvedValue(DIAGNOSTIC_VIEW);
  mocks.reportTikTokPixelDiagnostics.mockResolvedValue(undefined);
  mocks.getSetting.mockResolvedValue(null);
  mocks.upsertSetting.mockResolvedValue({ key: 'x', value: {} });
});

describe('admin authorization', () => {
  const NON_ADMIN_ROLES = ['CUSTOMER', 'VENDOR', 'DELIVERY', 'CONTROL_ADMIN', 'LOGISTICS_COUNTRY_ADMIN', 'SUPPORT', ''];

  it('refuses to show the settings without a session', async () => {
    const { error } = await run(adminController.getTikTokPixelSettings, {});
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.getTikTokPixelAdminView).not.toHaveBeenCalled();
  });

  it('refuses to change the settings without a session', async () => {
    const { error } = await run(adminController.updateTikTokPixelSettings, { body: VALID_BODY });
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.updateTikTokPixelSettings).not.toHaveBeenCalled();
  });

  it('refuses to show the diagnostics without a session', async () => {
    const { error } = await run(adminController.getTikTokPixelDiagnostics, {});
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.getTikTokPixelDiagnosticView).not.toHaveBeenCalled();
  });

  it.each(NON_ADMIN_ROLES)('refuses role %j for reading and changing the settings and reading the diagnostics', async (roleName) => {
    const readAttempt = await run(adminController.getTikTokPixelSettings, as(roleName));
    expect(readAttempt.error).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const writeAttempt = await run(adminController.updateTikTokPixelSettings, { ...as(roleName), body: VALID_BODY });
    expect(writeAttempt.error).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const diagnosticsAttempt = await run(adminController.getTikTokPixelDiagnostics, as(roleName));
    expect(diagnosticsAttempt.error).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(mocks.getTikTokPixelAdminView).not.toHaveBeenCalled();
    expect(mocks.updateTikTokPixelSettings).not.toHaveBeenCalled();
    expect(mocks.getTikTokPixelDiagnosticView).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'SUPER_ADMIN'])('lets %s read and change the settings and read the diagnostics', async (roleName) => {
    const readAttempt = await run(adminController.getTikTokPixelSettings, as(roleName));
    expect(readAttempt.next).not.toHaveBeenCalled();
    expect(readAttempt.res.body).toMatchObject({ success: true, data: { enabled: false } });

    const writeAttempt = await run(adminController.updateTikTokPixelSettings, { ...as(roleName), body: VALID_BODY });
    expect(writeAttempt.next).not.toHaveBeenCalled();
    expect(mocks.updateTikTokPixelSettings).toHaveBeenCalledWith(7, VALID_BODY);
    expect(writeAttempt.res.body).toMatchObject({ success: true, data: { active: true } });

    const diagnosticsAttempt = await run(adminController.getTikTokPixelDiagnostics, as(roleName));
    expect(diagnosticsAttempt.next).not.toHaveBeenCalled();
    expect(diagnosticsAttempt.res.body).toMatchObject({ success: true, data: { health: 'active' } });
    expect(diagnosticsAttempt.res.headers['Cache-Control']).toBe('no-store');
  });

  it('guards all three routes with authenticate and an ADMIN / SUPER_ADMIN role check ahead of the handler', async () => {
    const { adminRoutes } = await import('../src/routes/admin.routes.js');
    const registered = routes(adminRoutes);
    for (const key of ['GET /tiktok-pixel', 'PUT /tiktok-pixel', 'GET /tiktok-pixel/diagnostics']) {
      const route = registered.find((item) => item.key === key);
      expect(route, `${key} must be registered`).toBeDefined();
      expect(route!.handlers, `${key}: role guard + handler`).toHaveLength(2);
    }
    expect(registered.find((item) => item.key === 'GET /tiktok-pixel')!.handlers[1]).toBe(adminController.getTikTokPixelSettings);
    expect(registered.find((item) => item.key === 'PUT /tiktok-pixel')!.handlers[1]).toBe(adminController.updateTikTokPixelSettings);
    expect(registered.find((item) => item.key === 'GET /tiktok-pixel/diagnostics')!.handlers[1]).toBe(adminController.getTikTokPixelDiagnostics);

    const source = read('src/routes/admin.routes.ts');
    expect(source).toContain("router.get('/tiktok-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getTikTokPixelSettings);");
    expect(source).toContain("router.put('/tiktok-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.updateTikTokPixelSettings);");
    expect(source).toContain("router.get('/tiktok-pixel/diagnostics', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getTikTokPixelDiagnostics);");
    // Every admin route sits behind the router-level session check.
    expect(source.indexOf('router.use(authenticate);')).toBeGreaterThan(-1);
    expect(source.indexOf('router.use(authenticate);')).toBeLessThan(source.indexOf("'/tiktok-pixel'"));
    // Exactly three TikTok routes; no other verb manages the Pixel.
    expect(registered.filter((item) => item.key.endsWith(' /tiktok-pixel') || item.key.includes(' /tiktok-pixel/')).map((item) => item.key).sort())
      .toEqual(['GET /tiktok-pixel', 'GET /tiktok-pixel/diagnostics', 'PUT /tiktok-pixel']);
  });
});

describe('admin settings validation at the HTTP boundary', () => {
  const invalidBodies: Array<[string, unknown]> = [
    ['an empty body', {}],
    ['a missing events object', { enabled: true, pixelId: PIXEL_ID, testMode: false }],
    ['a non-boolean switch', { ...VALID_BODY, enabled: 'true' }],
    ['a non-boolean test mode', { ...VALID_BODY, testMode: 'yes' }],
    ['a numeric Pixel ID', { ...VALID_BODY, pixelId: 123456789012345 }],
    ['an over-long Pixel ID', { ...VALID_BODY, pixelId: 'C'.repeat(33) }],
    ['an event outside the allowlist', { ...VALID_BODY, events: { ...VALID_EVENTS, lead: true } }],
    ['a signup event (excluded from this integration)', { ...VALID_BODY, events: { ...VALID_EVENTS, complete_registration: true } }],
    ['a missing event', { ...VALID_BODY, events: Object.fromEntries(ALL_EVENTS.slice(1).map((key) => [key, true])) }],
    ['an unknown top-level field', { ...VALID_BODY, scriptUrl: 'https://evil.example/pixel.js' }],
    // There is no server-to-TikTok channel in this phase, so there is nowhere to put a secret.
    ['a TikTok access token', { ...VALID_BODY, accessToken: 'not-a-real-token' }],
    ['an Events API token', { ...VALID_BODY, eventsApiToken: 'not-a-real-token' }],
    ['an Events API access token', { ...VALID_BODY, eventsApiAccessToken: 'not-a-real-token' }],
    ['a test event code (browser pixels use the Events Manager, not a code)', { ...VALID_BODY, testEventCode: 'TEST12345' }],
    ['a client-supplied activation time', { ...VALID_BODY, activatedAt: { complete_payment: '2000-01-01T00:00:00.000Z' } }],
    // Consent is part of the design and is always required; it is not a switch.
    ['an attempt to switch consent off', { ...VALID_BODY, consentRequired: false }],
    // Consent is prospective only: there is no backfill, look-back or reporting window to configure.
    ['a backfill switch', { ...VALID_BODY, backfill: true }],
    ['a historical-backfill switch', { ...VALID_BODY, historicalBackfill: true }],
    ['a look-back period', { ...VALID_BODY, lookbackHours: 72 }],
    ['a reporting window', { ...VALID_BODY, conversionWindowHours: 72 }],
    ['a maximum age', { ...VALID_BODY, conversionMaxAgeHours: 8760 }],
    ['an attempt to switch prospective-only consent off', { ...VALID_BODY, prospectiveConsentOnly: false }],
  ];

  it.each(invalidBodies)('rejects %s without calling the service', async (_label, body) => {
    const { error } = await run(adminController.updateTikTokPixelSettings, { ...as('SUPER_ADMIN'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.updateTikTokPixelSettings).not.toHaveBeenCalled();
  });

  it('passes a well-formed body through unchanged, including test mode', async () => {
    const body = { ...VALID_BODY, testMode: true };
    await run(adminController.updateTikTokPixelSettings, { ...as('ADMIN'), body });
    expect(mocks.updateTikTokPixelSettings).toHaveBeenCalledWith(7, body);
  });

  it('surfaces a service validation error (for example an invalid Pixel ID)', async () => {
    const failure = Object.assign(new Error('bad id'), { statusCode: 400, code: 'INVALID_PIXEL_ID' });
    mocks.updateTikTokPixelSettings.mockRejectedValueOnce(failure);
    const { error, res } = await run(adminController.updateTikTokPixelSettings, { ...as('ADMIN'), body: VALID_BODY });
    expect(error).toBe(failure);
    expect(res.body).toBeUndefined();
  });
});

describe('the generic settings route cannot bypass the validated endpoint', () => {
  it.each(['tiktok_pixel', 'TIKTOK_PIXEL', ' TikTok_Pixel '.trim().toLowerCase()])('refuses to write the reserved key %j', async (key) => {
    const { error } = await run(adminController.upsertSetting, {
      ...as('SUPER_ADMIN'),
      params: { key },
      body: { value: { enabled: true, pixelId: 'anything', events: { page_view: true } } },
    });
    expect(error).toMatchObject({ statusCode: 400, code: 'RESERVED_SETTING_KEY' });
    expect(mocks.upsertSetting).not.toHaveBeenCalled();
    expect(mocks.recordAdminAudit).not.toHaveBeenCalled();
  });

  it.each(['tiktok_pixel ', ' tiktok_pixel'])('refuses to write the padded reserved key %j', async (key) => {
    const { error } = await run(adminController.upsertSetting, {
      ...as('SUPER_ADMIN'),
      params: { key },
      body: { value: { enabled: true } },
    });
    expect(error).toMatchObject({ statusCode: 400, code: 'RESERVED_SETTING_KEY' });
    expect(mocks.upsertSetting).not.toHaveBeenCalled();
  });

  it('refuses to write the platform-owned diagnostics blob through the generic route', async () => {
    // The blob feeds the admin health view; it is merged server-side under a lock and
    // must not be writable by hand, or the diagnostics would be forgeable.
    const { error } = await run(adminController.upsertSetting, {
      ...as('SUPER_ADMIN'),
      params: { key: 'tiktok_pixel_diagnostics' },
      body: { value: { failed: 999 } },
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
  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', 'tiktok_pixel_v2', 'tiktok'])(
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
  it('registers exactly the read-only config, the authenticated claim and the counters-only diagnostics report', async () => {
    const { analyticsRoutes } = await import('../src/routes/analytics.routes.js');
    const pixelRoutes = routes(analyticsRoutes).filter((item) => item.key.includes('tiktok-pixel'));
    expect(pixelRoutes.map((item) => item.key).sort()).toEqual([
      'GET /tiktok-pixel/config',
      'POST /tiktok-pixel/conversions/claim',
      'POST /tiktok-pixel/diagnostics',
    ]);

    const config = pixelRoutes.find((item) => item.key === 'GET /tiktok-pixel/config')!;
    expect(config.handlers).toEqual([analyticsController.tiktokPixelConfig]);

    const claim = pixelRoutes.find((item) => item.key === 'POST /tiktok-pixel/conversions/claim')!;
    expect(claim.handlers).toHaveLength(2);
    expect(claim.handlers[1]).toBe(analyticsController.claimTikTokPixelConversions);
    expect(read('src/routes/analytics.routes.ts')).toContain(
      "router.post('/tiktok-pixel/conversions/claim', authenticate, analyticsController.claimTikTokPixelConversions);",
    );

    const diagnostics = pixelRoutes.find((item) => item.key === 'POST /tiktok-pixel/diagnostics')!;
    expect(diagnostics.handlers).toEqual([analyticsController.reportTikTokPixelDiagnostics]);

    // The session check in front of the claim route rejects a request with no token.
    const { error } = await run(claim.handlers[0], { headers: {} });
    expect(error).toMatchObject({ statusCode: 401 });
  });

  it('serves the public configuration without a session and without secrets', async () => {
    mocks.getPublicTikTokPixelConfig.mockResolvedValueOnce({ enabled: true, pixelId: PIXEL_ID, events: VALID_EVENTS, consentVersion: 1 });
    const { res, next } = await run(analyticsController.tiktokPixelConfig, {});
    expect(next).not.toHaveBeenCalled();
    expect(res.headers['Cache-Control']).toBe('public, max-age=30');
    expect(res.body).toEqual({ success: true, data: { enabled: true, pixelId: PIXEL_ID, events: VALID_EVENTS, consentVersion: 1 } });
    // Nothing in the public payload can be a credential: only configuration.
    expect(JSON.stringify(res.body)).not.toMatch(/token|secret|password|access_?key/i);
  });

  it('refuses a claim without a session', async () => {
    const { error } = await run(analyticsController.claimTikTokPixelConversions, { body: VALID_CLAIM });
    expect(error).toMatchObject({ statusCode: 401 });
    expect(mocks.claimTikTokPixelConversions).not.toHaveBeenCalled();
  });

  it.each([
    ['no Pixel ID', { deviceConsent: DEVICE_CONSENT }],
    ['a malformed Pixel ID', { ...VALID_CLAIM, pixelId: 'abc' }],
    ['an over-long Pixel ID', { ...VALID_CLAIM, pixelId: 'C'.repeat(33) }],
    ['a client-claimed purchase', { ...VALID_CLAIM, event: 'CompletePayment', value: 999999, currency: 'NGN' }],
    ['a client-claimed place_order', { ...VALID_CLAIM, event: 'PlaceAnOrder', value: 1 }],
    ['a client-supplied order reference', { ...VALID_CLAIM, orderId: 1 }],
    ['a client-supplied event list', { ...VALID_CLAIM, events: [{ event: 'complete_payment', value: 1, currency: 'NGN' }] }],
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
    const { error } = await run(analyticsController.claimTikTokPixelConversions, { ...as('CUSTOMER'), body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.claimTikTokPixelConversions).not.toHaveBeenCalled();
  });

  it('derives the claim from the session user only, and forbids caching the answer', async () => {
    mocks.claimTikTokPixelConversions.mockResolvedValueOnce({ status: 'ok', consent: 'granted', events: [{ event: 'place_order', eventId: 'wmpc.place_order.abc' }] });
    const { res, next } = await run(analyticsController.claimTikTokPixelConversions, { ...as('CUSTOMER'), body: VALID_CLAIM });
    expect(next).not.toHaveBeenCalled();
    expect(mocks.claimTikTokPixelConversions).toHaveBeenCalledWith(7, { pixelId: PIXEL_ID, deviceConsent: DEVICE_CONSENT });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body.data.events).toEqual([{ event: 'place_order', eventId: 'wmpc.place_order.abc' }]);
  });

  it('never takes the account from the request body: a device opt-in naming someone else is judged against the session user', async () => {
    mocks.claimTikTokPixelConversions.mockResolvedValueOnce({ status: 'consent_required', consent: 'device_required', events: [] });
    const foreign = { ...DEVICE_CONSENT, userId: 999 };
    const { res } = await run(analyticsController.claimTikTokPixelConversions, { ...as('CUSTOMER'), body: { pixelId: PIXEL_ID, deviceConsent: foreign } });
    expect(mocks.claimTikTokPixelConversions).toHaveBeenCalledWith(7, { pixelId: PIXEL_ID, deviceConsent: foreign });
    expect(res.body.data).toEqual({ status: 'consent_required', consent: 'device_required', events: [] });
  });

  it('reports a tracking failure as an ordinary error on its own request', async () => {
    mocks.claimTikTokPixelConversions.mockRejectedValueOnce(new Error('database unavailable'));
    const { error, res } = await run(analyticsController.claimTikTokPixelConversions, { ...as('CUSTOMER'), body: VALID_CLAIM });
    expect(error?.message).toBe('database unavailable');
    expect(res.body).toBeUndefined();
  });
});

describe('the diagnostics report endpoint', () => {
  const validReport = { attempted: { page_view: 4, search: 1 }, failed: 1, blockedByConsent: 2, duplicatesPrevented: 1, lastError: 'script blocked' };

  it('accepts a well-formed, counters-only report anonymously and answers 204', async () => {
    const { res, next } = await run(analyticsController.reportTikTokPixelDiagnostics, { body: validReport });
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(204);
    expect(res.body).toBeUndefined();
    expect(mocks.reportTikTokPixelDiagnostics).toHaveBeenCalledWith(validReport);
  });

  it('accepts an empty report and does nothing with it', async () => {
    const { res, next } = await run(analyticsController.reportTikTokPixelDiagnostics, { body: {} });
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(204);
    expect(mocks.reportTikTokPixelDiagnostics).toHaveBeenCalledWith({});
  });

  it.each([
    ['a server-only event key in the browser report', { attempted: { complete_payment: 1 } }],
    ['place_order in the browser report', { attempted: { place_order: 1 } }],
    ['an unknown event key', { attempted: { login: 1 } }],
    ['a negative counter', { attempted: { page_view: -1 } }],
    ['an absurdly large counter', { attempted: { page_view: 10001 } }],
    ['a non-integer counter', { attempted: { page_view: 1.5 } }],
    ['a nested attempt object with personal data', { attempted: { page_view: { userId: 7 } } }],
    ['an oversized error string', { lastError: 'x'.repeat(201) }],
    ['a client-supplied identity', { userId: 7, attempted: { page_view: 1 } }],
    ['a client-supplied pixel id', { pixelId: PIXEL_ID }],
    ['a client-supplied delivery flag', { delivered: true }],
    ['a client-supplied timestamp', { lastEventAt: '2026-11-10T00:00:00.000Z' }],
  ])('rejects %s with a validation error and records nothing', async (_label, body) => {
    const { error } = await run(analyticsController.reportTikTokPixelDiagnostics, { body });
    expect(error).toBeInstanceOf(ZodError);
    expect(mocks.reportTikTokPixelDiagnostics).not.toHaveBeenCalled();
  });

  it('never lets a report failure reach the caller as a broken page', async () => {
    mocks.reportTikTokPixelDiagnostics.mockRejectedValueOnce(new Error('database unavailable'));
    const { error, res } = await run(analyticsController.reportTikTokPixelDiagnostics, { body: validReport });
    // The controller reports the error to the error middleware; the browser ignores the response either way.
    expect(error?.message).toBe('database unavailable');
    expect(res.statusCode).toBe(200);
  });
});
