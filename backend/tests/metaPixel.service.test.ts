import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// ---------------------------------------------------------------------------
// Meta Pixel — settings and server-authoritative conversions.
//
// DB-free: the settings store, the audit helper, the cache and the scoped
// transaction are replaced with in-memory fakes, so every rule below is
// exercised through the real service code.
// ---------------------------------------------------------------------------

type Row = Record<string, any>;

const store = vi.hoisted(() => ({
  setting: null as null | { value: unknown },
  upserts: [] as Array<{ adminId: number; key: string; value: unknown; category: string }>,
  audits: [] as Array<{ actorId: number; action: string; entityType: string; entityId: number | null; metadata: any }>,
  cacheDeletes: [] as string[],
  contexts: [] as Row[],
  user: null as Row | null,
  consent: null as Row | null,
  rfqs: [] as Row[],
  orders: [] as Row[],
  appointments: [] as Row[],
  auditLog: [] as Row[],
  calls: [] as string[],
  orderQueries: [] as Row[],
  consentQueries: [] as Row[],
  otherConsents: [] as Row[],
  /** When true the fake database ignores the order filter (a "leaky" query). */
  leakyOrderQuery: false,
  failOn: null as null | string,
}));

vi.mock('../src/services/platformSetting.service.js', () => ({
  getSetting: vi.fn(async () => store.setting),
  upsertSetting: vi.fn(async (adminId: number, key: string, value: unknown, category: string) => {
    store.upserts.push({ adminId, key, value, category });
    store.setting = { value };
    return { key, value, category };
  }),
}));

vi.mock('../src/services/adminAudit.service.js', () => ({
  recordAdminAudit: vi.fn(async (actorId: number, action: string, entityType: string, entityId: number | null, metadata: any) => {
    store.audits.push({ actorId, action, entityType, entityId, metadata });
  }),
}));

vi.mock('../src/services/cache.service.js', () => ({
  CACHE_NAMESPACE: 'wmpc:cache',
  cacheDelete: vi.fn(async (...keys: string[]) => { store.cacheDeletes.push(...keys); }),
  remember: vi.fn(async (_key: string, _ttl: number, loader: () => Promise<unknown>) => loader()),
}));

// The real helper is two lines; reproducing it here keeps this suite from
// constructing a Prisma client just to import it.
vi.mock('../src/services/consentPrivacy.service.js', () => ({
  consentValid: (record: { status: string; expires_at?: Date | null }, now = new Date()) =>
    record.status === 'GRANTED' && !(record.expires_at && record.expires_at < now),
}));

vi.mock('../src/config/database.js', () => {
  const fail = (step: string) => { if (store.failOn === step) throw new Error(`simulated failure at ${step}`); };
  /** Apply `orderBy: { id }` and `take`, as the database would. */
  const page = <T extends { id: number }>(rows: T[], args: Row): T[] => {
    const direction = args.orderBy?.id === 'desc' ? -1 : 1;
    const sorted = [...rows].sort((a, b) => (a.id - b.id) * direction);
    return typeof args.take === 'number' ? sorted.slice(0, args.take) : sorted;
  };
  const tx = {
    user: { findUnique: async () => { store.calls.push('user.findUnique'); return store.user; } },
    consentRecord: {
      // `store.consent` is the account's advertising-measurement record;
      // `store.otherConsents` are its records of every other type.
      findFirst: async ({ where }: Row) => {
        store.calls.push('consent.findFirst');
        store.consentQueries.push(where);
        if (where.consent_type === 'advertising_measurement') return store.consent;
        return store.otherConsents.find((row) => row.consent_type === where.consent_type) ?? null;
      },
    },
    $executeRaw: async () => { store.calls.push('advisory_lock'); fail('lock'); return 1; },
    marketplaceRfq: {
      findMany: async (args: Row) => {
        const { where } = args;
        store.calls.push('rfq.findMany');
        return page(store.rfqs.filter((r) => r.user_id === where.user_id && r.created_at >= where.created_at.gte), args);
      },
    },
    order: {
      findMany: async (args: Row) => {
        const { where } = args;
        store.calls.push('order.findMany');
        store.orderQueries.push(args);
        if (store.leakyOrderQuery) return store.orders;
        const blocking = (refund: Row) => !where.refunds.none.status.notIn.includes(refund.status);
        return page(store.orders.filter((o) => o.customer_id === where.customer_id
          && o.is_demo === where.is_demo
          && where.status.in.includes(o.status)
          && o.paid_at && o.paid_at >= where.paid_at.gte
          && (o.cancelled_at ?? null) === where.cancelled_at
          && !(o.refunds ?? []).some(blocking)), args);
      },
    },
    appointment: {
      findMany: async (args: Row) => {
        const { where } = args;
        store.calls.push('appointment.findMany');
        return page(store.appointments.filter((a) => a.customer_id === where.customer_id && a.status === where.status && a.created_at >= where.created_at.gte), args);
      },
    },
    auditLog: {
      findMany: async ({ where }: Row) => {
        store.calls.push('audit.findMany');
        return store.auditLog.filter((row) => row.action_type === where.action_type
          && where.OR.some((clause: Row) => clause.entity_type === row.entity_type && clause.entity_id.in.includes(row.entity_id)));
      },
      createMany: async ({ data }: Row) => {
        store.calls.push('audit.createMany');
        fail('audit.createMany');
        store.auditLog.push(...data);
        return { count: data.length };
      },
    },
  };
  let current: Row | null = null;
  return {
    withFreshTenantContext: async (ctx: Row, callback: (client: typeof tx) => Promise<unknown>) => {
      store.contexts.push(ctx);
      const previous = current;
      current = ctx;
      // A real transaction rolls back on error: restore the audit log.
      const snapshot = [...store.auditLog];
      try {
        return await callback(tx);
      } catch (error) {
        store.auditLog = snapshot;
        throw error;
      } finally {
        current = previous;
      }
    },
    withTenantId: (data: Row) => (current?.tenantId != null ? { ...data, tenant_id: current.tenantId } : data),
  };
});

const service = await import('../src/services/metaPixel.service.js');

const PIXEL_ID = '123456789012345';
const NOW = new Date('2026-11-09T12:00:00.000Z');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const USER_ID = 42;

const ALL_ON = { sign_up: true, lead: true, purchase: true, booking: true };
const ALL_OFF = { sign_up: false, lead: false, purchase: false, booking: false };

function activeSettings(overrides: Partial<{ events: Record<string, boolean>; activatedHoursAgo: number; pixelId: string }> = {}) {
  const events = { ...ALL_ON, ...(overrides.events ?? {}) };
  const at = hoursAgo(overrides.activatedHoursAgo ?? 48).toISOString();
  return {
    enabled: true,
    pixelId: overrides.pixelId ?? PIXEL_ID,
    events,
    activatedAt: { sign_up: at, lead: at, purchase: at, booking: at },
  };
}

function paidOrder(overrides: Row = {}): Row {
  return { id: 900, customer_id: USER_ID, status: 'PAID', paid_at: hoursAgo(1), is_demo: false, total_amount: '15000.50', currency: 'NGN', ...overrides };
}

// The default customer of this suite: account created 500 hours ago, allowed
// advertising measurement 400 hours ago, and on this browser an hour after
// that. Consent is prospective only, so everything the suite expects to be
// released dates from after both. The suite `consent is prospective only`
// moves these moments around.
/** The opt-in this browser holds for itself: this account said yes here, under the current notice. */
const DEVICE_CONSENT = { userId: USER_ID, grantedAt: hoursAgo(399).toISOString(), policyVersion: 2 };
/** The account's Consent Center record. */
const ACCOUNT_CONSENT = { id: 55, status: 'GRANTED', expires_at: null, version: 2, granted_at: hoursAgo(400) };

/** `claim()` presents the valid opt-in; `claim(x)` presents exactly `x` — including `undefined`. */
const claim = (...presented: [unknown?]) =>
  service.claimMetaPixelConversions(USER_ID, { pixelId: PIXEL_ID, deviceConsent: presented.length ? presented[0] : DEVICE_CONSENT, now: NOW });

beforeEach(() => {
  store.setting = null;
  store.upserts = [];
  store.audits = [];
  store.cacheDeletes = [];
  store.contexts = [];
  store.user = { id: USER_ID, tenant_id: 1, created_at: hoursAgo(500), account_status: 'ACTIVE', role: { name: 'CUSTOMER' } };
  store.consent = { ...ACCOUNT_CONSENT };
  store.rfqs = [];
  store.orders = [];
  store.appointments = [];
  store.auditLog = [];
  store.calls = [];
  store.orderQueries = [];
  store.consentQueries = [];
  store.otherConsents = [];
  store.leakyOrderQuery = false;
  store.failOn = null;
});

describe('four-event allowlist', () => {
  it('supports exactly Sign Up, Lead, Purchase and Booking', () => {
    expect([...service.META_PIXEL_EVENT_KEYS]).toEqual(['sign_up', 'lead', 'purchase', 'booking']);
    expect(service.META_PIXEL_STANDARD_EVENTS).toEqual({
      sign_up: 'CompleteRegistration',
      lead: 'Lead',
      purchase: 'Purchase',
      booking: 'Schedule',
    });
  });

  it('does not recognise any excluded event', () => {
    for (const excluded of ['page_view', 'login', 'contact', 'product_view', 'service_view', 'add_to_cart', 'begin_checkout', 'subscription', 'app_download', 'PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Subscribe', 'Contact']) {
      expect(service.isMetaPixelEventKey(excluded), excluded).toBe(false);
    }
    const metaEvents = Object.values(service.META_PIXEL_STANDARD_EVENTS);
    for (const excluded of ['PageView', 'ViewContent', 'AddToCart', 'InitiateCheckout', 'Subscribe', 'Contact']) {
      expect(metaEvents).not.toContain(excluded);
    }
  });

  it('rejects a settings payload that tries to configure a fifth event', () => {
    for (const extra of ['page_view', 'add_to_cart', 'login', 'subscription']) {
      const result = service.metaPixelSettingsInputSchema.safeParse({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_ON, [extra]: true } });
      expect(result.success, extra).toBe(false);
    }
  });

  it('exposes only the four events to the admin form', async () => {
    const view = await service.getMetaPixelAdminView();
    expect(view.supportedEvents.map((item) => item.key)).toEqual(['sign_up', 'lead', 'purchase', 'booking']);
  });

  it('drops unknown event keys found in stored settings', () => {
    const at = hoursAgo(1).toISOString();
    const normalized = service.normalizeMetaPixelSettings({
      enabled: true,
      pixelId: PIXEL_ID,
      events: { ...ALL_ON, page_view: true, add_to_cart: true },
      activatedAt: { sign_up: at, lead: at, purchase: at, booking: at, page_view: at },
    });
    expect(Object.keys(normalized.events).sort()).toEqual(['booking', 'lead', 'purchase', 'sign_up']);
    expect(Object.keys(normalized.activatedAt).sort()).toEqual(['booking', 'lead', 'purchase', 'sign_up']);
  });
});

describe('disabled by default', () => {
  it('is off, with no Pixel ID and every event off, when nothing is stored', async () => {
    const settings = await service.getMetaPixelSettings();
    expect(settings).toEqual({ enabled: false, pixelId: '', events: ALL_OFF, activatedAt: { sign_up: null, lead: null, purchase: null, booking: null } });
    expect(service.isMetaPixelActive(settings)).toBe(false);
  });

  it('publishes only { enabled: false } while off — no Pixel ID leaves the server', async () => {
    expect(await service.getPublicMetaPixelConfig()).toEqual({ enabled: false });
    store.setting = { value: { enabled: false, pixelId: PIXEL_ID, events: ALL_ON } };
    expect(await service.getPublicMetaPixelConfig()).toEqual({ enabled: false });
  });

  it('releases nothing and reads no customer data while off', async () => {
    store.orders = [paidOrder()];
    const result = await claim();
    expect(result).toEqual({ status: 'disabled', consent: 'unknown', events: [] });
    expect(store.calls).toEqual([]);
  });

  it('ships no hardcoded Pixel ID', () => {
    const files = [
      'src/services/metaPixel.service.ts',
      '../frontend/src/lib/metaPixel/events.ts',
      '../frontend/src/lib/metaPixel/pixel.ts',
      '../frontend/src/lib/metaPixel/sync.ts',
      '../frontend/src/components/marketing/MetaPixel.tsx',
      '../frontend/src/components/admin/MetaPixelSettingsCard.tsx',
    ];
    for (const file of files) {
      const source = fs.readFileSync(path.resolve(file), 'utf8');
      expect(source, file).not.toMatch(/['"`]\d{10,20}['"`]/);
    }
  });

  it.each([
    ['not an object', 'on'],
    ['an array', [true]],
    ['enabled without a Pixel ID', { enabled: true, events: ALL_ON }],
    ['an invalid Pixel ID', { enabled: true, pixelId: 'abc', events: ALL_ON }],
    ['a script-like Pixel ID', { enabled: true, pixelId: "1');alert(1)//", events: ALL_ON }],
    ['a truthy but non-boolean switch', { enabled: 'true', pixelId: PIXEL_ID, events: ALL_ON }],
    ['an enabled event with no activation time', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON }],
    ['an unparseable activation time', { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, activatedAt: { sign_up: 'yesterday', lead: 5, purchase: null, booking: {} } }],
  ])('fails closed for %s', (_label, raw) => {
    const settings = service.normalizeMetaPixelSettings(raw);
    expect(service.isMetaPixelActive(settings)).toBe(false);
    expect(service.toPublicMetaPixelConfig(settings)).toEqual({ enabled: false });
  });
});

describe('admin settings validation and behaviour', () => {
  const input = (overrides: Row = {}) => ({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_OFF, purchase: true }, ...overrides });

  it.each(['12345', 'abc123456789012', '1234 5678 9012 345', '123456789012345678901', '<script>', '-123456789012345'])(
    'rejects the Pixel ID %j',
    (pixelId) => {
      expect(service.isValidMetaPixelId(pixelId)).toBe(false);
      expect(() => service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input({ pixelId }), NOW))
        .toThrowError(expect.objectContaining({ statusCode: 400, code: 'INVALID_PIXEL_ID' }));
    },
  );

  it('refuses to enable the Pixel without a Pixel ID', () => {
    expect(() => service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input({ pixelId: '  ' }), NOW))
      .toThrowError(expect.objectContaining({ statusCode: 400, code: 'PIXEL_ID_REQUIRED' }));
  });

  it('rejects malformed payloads before they reach the service', () => {
    const bad = [
      {},
      { enabled: true },
      { enabled: 'yes', pixelId: PIXEL_ID, events: ALL_ON },
      { enabled: true, pixelId: 123456789012345, events: ALL_ON },
      { enabled: true, pixelId: PIXEL_ID, events: { sign_up: true } },
      { enabled: true, pixelId: PIXEL_ID, events: { ...ALL_ON, purchase: 'true' } },
      { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, activatedAt: { purchase: '2000-01-01T00:00:00.000Z' } },
      { enabled: true, pixelId: PIXEL_ID, events: ALL_ON, script: 'https://evil.example/x.js' },
    ];
    for (const body of bad) expect(service.metaPixelSettingsInputSchema.safeParse(body).success, JSON.stringify(body)).toBe(false);
    expect(service.metaPixelSettingsInputSchema.safeParse(input()).success).toBe(true);
  });

  it('accepts a valid configuration, trims the ID and activates only the selected events', () => {
    const next = service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input({ pixelId: ` ${PIXEL_ID} ` }), NOW);
    expect(next).toEqual({
      enabled: true,
      pixelId: PIXEL_ID,
      events: { ...ALL_OFF, purchase: true },
      activatedAt: { sign_up: null, lead: null, purchase: NOW.toISOString(), booking: null },
    });
    expect(service.isMetaPixelActive(next)).toBe(true);
  });

  it('keeps an activation time while an event stays on, and starts a new one when it is switched on later', () => {
    const first = service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input(), hoursAgo(10));
    const second = service.buildNextMetaPixelSettings(first, input({ events: { ...ALL_OFF, purchase: true, lead: true } }), NOW);
    expect(second.activatedAt.purchase).toBe(hoursAgo(10).toISOString());
    expect(second.activatedAt.lead).toBe(NOW.toISOString());
  });

  it('clears activation when switched off, and re-activates from "now" when switched back on', () => {
    const on = service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input(), hoursAgo(10));
    const off = service.buildNextMetaPixelSettings(on, input({ enabled: false }), hoursAgo(5));
    expect(off.enabled).toBe(false);
    expect(off.activatedAt.purchase).toBeNull();
    expect(off.events.purchase).toBe(true); // the admin's selection is remembered
    expect(service.isMetaPixelActive(off)).toBe(false);
    const again = service.buildNextMetaPixelSettings(off, input(), NOW);
    expect(again.activatedAt.purchase).toBe(NOW.toISOString());
  });

  it('re-activates every event when the Pixel ID changes', () => {
    const on = service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input(), hoursAgo(10));
    const moved = service.buildNextMetaPixelSettings(on, input({ pixelId: '999999999999999' }), NOW);
    expect(moved.activatedAt.purchase).toBe(NOW.toISOString());
  });

  it('is inactive when switched on with no event selected', () => {
    const next = service.buildNextMetaPixelSettings(service.defaultMetaPixelSettings(), input({ events: ALL_OFF }), NOW);
    expect(next.enabled).toBe(true);
    expect(service.isMetaPixelActive(next)).toBe(false);
    expect(service.toPublicMetaPixelConfig(next)).toEqual({ enabled: false });
  });

  it('stores under the dedicated key, records a before/after admin audit and drops the cached public config', async () => {
    const view = await service.updateMetaPixelSettings(7, input());
    expect(store.upserts).toHaveLength(1);
    expect(store.upserts[0]).toMatchObject({ adminId: 7, key: 'meta_pixel', category: 'marketing' });
    expect(store.upserts[0].value).toMatchObject({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_OFF, purchase: true } });
    expect(store.audits).toHaveLength(1);
    expect(store.audits[0]).toMatchObject({ actorId: 7, action: 'meta_pixel_settings_update', entityType: 'platform_setting' });
    expect(store.audits[0].metadata.previousValue).toMatchObject({ enabled: false, pixelId: '' });
    expect(store.audits[0].metadata.newValue).toMatchObject({ enabled: true, pixelId: PIXEL_ID });
    expect(store.cacheDeletes).toHaveLength(1);
    expect(view.active).toBe(true);
    expect(await service.getPublicMetaPixelConfig()).toEqual({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_OFF, purchase: true }, consentVersion: 2 });
  });

  it('writes nothing when validation fails', async () => {
    await expect(service.updateMetaPixelSettings(7, input({ pixelId: 'nope' }))).rejects.toMatchObject({ code: 'INVALID_PIXEL_ID' });
    expect(store.upserts).toHaveLength(0);
    expect(store.audits).toHaveLength(0);
  });
});

describe('consent', () => {
  beforeEach(() => {
    store.setting = { value: activeSettings() };
    store.orders = [paidOrder()];
  });

  it('releases nothing without an advertising-measurement consent record on the account', async () => {
    store.consent = null;
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
    expect(store.auditLog).toHaveLength(0);
    // Stops before any order, RFQ or booking is read.
    expect(store.calls).toEqual(['user.findUnique', 'consent.findFirst']);
  });

  it.each([
    ['revoked', { ...ACCOUNT_CONSENT, status: 'REVOKED' }],
    ['expired by status', { ...ACCOUNT_CONSENT, status: 'EXPIRED' }],
    ['past its expiry date', { ...ACCOUNT_CONSENT, expires_at: hoursAgo(1) }],
  ])('releases nothing when consent is %s', async (_label, consent) => {
    store.consent = consent;
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'withdrawn', events: [] });
    expect(store.auditLog).toHaveLength(0);
    expect(store.calls).not.toContain('order.findMany');
  });

  it('uses a consent type of its own — not `marketing`, which permits marketing messages', () => {
    expect(service.META_PIXEL_CONSENT_TYPE).toBe('advertising_measurement');
    // The campaign engine sends on a GRANTED `marketing` record. Reusing that
    // type would turn "allow measurement" into "send me marketing".
    const campaigns = fs.readFileSync(path.resolve('src/services/campaign.service.ts'), 'utf8');
    expect(campaigns).toContain("consent_type: { in: ['marketing', consentType] }");
    expect(campaigns).not.toContain('advertising_measurement');
    const source = fs.readFileSync(path.resolve('src/services/metaPixel.service.ts'), 'utf8');
    expect(source).toContain('where: { user_id: userId, consent_type: META_PIXEL_CONSENT_TYPE }');
    expect(source).not.toMatch(/consent_type:\s*'marketing'/);
  });

  it('a marketing-messages opt-in (email, SMS, push, WhatsApp) is not consent to advertising measurement', async () => {
    store.consent = null;
    store.otherConsents = [
      ...['marketing', 'email', 'sms', 'push', 'whatsapp', 'cookie', 'data_sharing', 'ai_personalization', 'analytics']
        .map((consent_type, index) => ({ id: 60 + index, consent_type, status: 'GRANTED', expires_at: null, version: 1, granted_at: hoursAgo(400) })),
    ];
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
    expect(store.auditLog).toHaveLength(0);
    expect(store.consentQueries).toEqual([{ user_id: USER_ID, consent_type: 'advertising_measurement' }]);
  });

  it('releases once consent is granted, and withholds again after withdrawal', async () => {
    expect((await claim()).events).toHaveLength(1);
    store.orders.push(paidOrder({ id: 901 }));
    store.consent = { ...ACCOUNT_CONSENT, status: 'REVOKED' };
    expect((await claim()).events).toEqual([]);
  });

  describe('consent notice version', () => {
    it('is published to browsers so that a device knows which notice a consent must be under', () => {
      expect(service.META_PIXEL_CONSENT_POLICY_VERSION).toBe(2);
      expect(service.toPublicMetaPixelConfig(service.normalizeMetaPixelSettings(activeSettings())))
        .toMatchObject({ enabled: true, consentVersion: service.META_PIXEL_CONSENT_POLICY_VERSION });
    });

    it.each([
      ['an older notice', 0],
      ['no version at all', null],
      ['a version that is not a number', 'one'],
    ])('releases nothing for an account consent recorded under %s', async (_label, version) => {
      store.consent = { ...ACCOUNT_CONSENT, version };
      expect(await claim()).toEqual({ status: 'consent_required', consent: 'outdated', events: [] });
      expect(store.auditLog).toHaveLength(0);
      expect(store.calls).not.toContain('order.findMany');
    });

    it('accepts an account consent recorded under the current or a later notice', async () => {
      store.consent = { ...ACCOUNT_CONSENT, version: service.META_PIXEL_CONSENT_POLICY_VERSION + 1 };
      expect((await claim()).events).toHaveLength(1);
    });
  });

  describe('account-level consent does not authorise a browser that has not opted in', () => {
    // The account record is GRANTED in every case here. Only the device differs.
    const refusals: Array<[string, unknown]> = [
      ['presents no opt-in', undefined],
      ['presents null', null],
      ['presents just "true"', true],
      ['presents an opt-in given by a different account', { ...DEVICE_CONSENT, userId: USER_ID + 1 }],
      ['presents an opt-in with no account', { grantedAt: DEVICE_CONSENT.grantedAt, policyVersion: 1 }],
      ['presents an opt-in under an older notice', { ...DEVICE_CONSENT, policyVersion: 0 }],
      ['presents an opt-in with no notice version', { userId: USER_ID, grantedAt: DEVICE_CONSENT.grantedAt }],
      ['presents an opt-in with no time', { userId: USER_ID, policyVersion: 1 }],
      ['presents an opt-in with an unparseable time', { ...DEVICE_CONSENT, grantedAt: 'yesterday' }],
      ['presents an opt-in dated in the future', { ...DEVICE_CONSENT, grantedAt: new Date(NOW.getTime() + 3_600_000).toISOString() }],
      ['presents an opt-in carrying extra fields', { ...DEVICE_CONSENT, status: 'granted' }],
      ['presents a string', 'granted'],
    ];

    it.each(refusals)('releases nothing when the browser %s', async (_label, deviceConsent) => {
      expect(await claim(deviceConsent)).toEqual({ status: 'consent_required', consent: 'device_required', events: [] });
      expect(store.auditLog).toHaveLength(0);
      // Refused before the account, its consent or any of its records is read.
      expect(store.calls).toEqual([]);
    });

    it.each(refusals)('judges "%s" the same way in isolation', (_label, deviceConsent) => {
      expect(service.isValidDeviceConsent(deviceConsent, USER_ID, NOW)).toBe(false);
    });

    it('accepts this account\'s own opt-in under the current notice, allowing for a small clock difference', () => {
      expect(service.isValidDeviceConsent(DEVICE_CONSENT, USER_ID, NOW)).toBe(true);
      expect(service.isValidDeviceConsent({ ...DEVICE_CONSENT, grantedAt: new Date(NOW.getTime() + 60_000).toISOString() }, USER_ID, NOW)).toBe(true);
      expect(service.isValidDeviceConsent({ ...DEVICE_CONSENT, policyVersion: 2 }, USER_ID, NOW)).toBe(true);
    });

    it('refuses an opt-in given under an earlier notice once the notice has moved on', () => {
      // Today the required version is 1. When the wording changes it becomes 2,
      // and an opt-in given under version 1 must stop counting.
      const underV1 = { ...DEVICE_CONSENT, policyVersion: 1 };
      expect(service.isValidDeviceConsent(underV1, USER_ID, NOW, 1)).toBe(true);
      expect(service.isValidDeviceConsent(underV1, USER_ID, NOW, 2)).toBe(false);
      expect(service.isValidDeviceConsent({ ...DEVICE_CONSENT, policyVersion: 2 }, USER_ID, NOW, 2)).toBe(true);
      expect(service.isValidDeviceConsent({ ...DEVICE_CONSENT, policyVersion: 3 }, USER_ID, NOW, 2)).toBe(true);
    });

    it('the opt-in has a strict shape of its own', () => {
      const parse = (value: unknown) => service.metaPixelDeviceConsentSchema.safeParse(value).success;
      expect(parse(DEVICE_CONSENT)).toBe(true);
      expect(parse({ ...DEVICE_CONSENT, policyVersion: 0 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, policyVersion: 1.5 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, policyVersion: 100_001 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, userId: 0 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, userId: '7' })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, grantedAt: '2026-11-09' })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, grantedAt: '2026-11-09T10:00:00+01:00' })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, extra: 1 })).toBe(false);
    });

    it('a device opt-in is not enough either: the account must have consented too', async () => {
      store.consent = null;
      expect(await claim(DEVICE_CONSENT)).toMatchObject({ status: 'consent_required', consent: 'none', events: [] });
      store.consent = { ...ACCOUNT_CONSENT, status: 'REVOKED' };
      expect(await claim(DEVICE_CONSENT)).toMatchObject({ status: 'consent_required', consent: 'withdrawn', events: [] });
    });

    it('a second device that has not opted in gets nothing, and the conversion stays available to one that has', async () => {
      // Device B: same account, same GRANTED account consent, no opt-in of its own.
      expect((await claim(undefined)).events).toEqual([]);
      expect(store.auditLog).toHaveLength(0);
      // Device A, which did opt in, still receives it — exactly once.
      expect((await claim(DEVICE_CONSENT)).events.map((event) => event.event)).toEqual(['purchase']);
      expect((await claim(DEVICE_CONSENT)).events).toEqual([]);
    });
  });

  it('records, with each release, the two consents it relied on', async () => {
    await claim();
    expect(store.auditLog).toHaveLength(1);
    expect(store.auditLog[0].metadata.consent).toEqual({
      type: 'advertising_measurement',
      policyVersion: 2,
      account: { recordId: 55, version: 2, grantedAt: ACCOUNT_CONSENT.granted_at.toISOString() },
      device: { grantedAt: DEVICE_CONSENT.grantedAt, policyVersion: 2 },
      // The later of the two: nothing dated before it was reportable.
      effectiveFrom: DEVICE_CONSENT.grantedAt,
    });
  });
});

describe('events are released only after the business operation has succeeded', () => {
  beforeEach(() => { store.setting = { value: activeSettings() }; });

  // Sign Up is derived from the account row like the other three, but under
  // prospective-only consent it is not released through a claim: see the
  // suite `consent is prospective only`. The rule itself is checked here on
  // the pure function, with a floor that precedes the account.
  const signUpFloors = () => service.conversionFloors(service.normalizeMetaPixelSettings(activeSettings()), NOW, hoursAgo(2));
  const newUser = (overrides: Row = {}) => ({ id: USER_ID, created_at: hoursAgo(1), account_status: 'ACTIVE', role: { name: 'CUSTOMER' }, ...overrides });
  const select = (user: Row) => service.selectConversionCandidates({ user: user as never, rfqs: [], orders: [], appointments: [] }, signUpFloors());

  it('Sign Up — the rule: an active, self-registered account dated on or after the floor', () => {
    expect(select(newUser())).toEqual([
      { event: 'sign_up', eventId: service.conversionEventId('sign_up', USER_ID), entityType: 'user', entityId: USER_ID },
    ]);
    // An account that already existed at the floor is not a new sign-up.
    expect(select(newUser({ created_at: hoursAgo(3) }))).toEqual([]);
  });

  it('Sign Up — not for an account that is not active, or a staff account created by an admin', () => {
    expect(select(newUser({ account_status: 'SUSPENDED' }))).toEqual([]);
    expect(select(newUser({ role: { name: 'ADMIN' } }))).toEqual([]);
  });

  it('Lead — once the sourcing request is stored', async () => {
    expect((await claim()).events).toEqual([]);
    store.rfqs = [{ id: 11, user_id: USER_ID, created_at: hoursAgo(1) }];
    expect((await claim()).events).toEqual([{ event: 'lead', eventId: service.conversionEventId('lead', 11) }]);
  });

  it('Lead — never for another customer\'s request', async () => {
    store.rfqs = [{ id: 12, user_id: 9999, created_at: hoursAgo(1) }];
    expect((await claim()).events).toEqual([]);
  });

  it('Booking — once a CONFIRMED appointment is stored', async () => {
    store.appointments = [{ id: 21, customer_id: USER_ID, status: 'CONFIRMED', created_at: hoursAgo(1) }];
    expect((await claim()).events).toEqual([{ event: 'booking', eventId: service.conversionEventId('booking', 21) }]);
  });

  it('Booking — not for a cancelled appointment', async () => {
    store.appointments = [{ id: 22, customer_id: USER_ID, status: 'CANCELLED', created_at: hoursAgo(1) }];
    expect((await claim()).events).toEqual([]);
  });

  it('Purchase — once the order is marked paid, with value and currency only', async () => {
    store.orders = [paidOrder()];
    const { events } = await claim();
    expect(events).toEqual([{ event: 'purchase', eventId: service.conversionEventId('purchase', 900), value: 15000.5, currency: 'NGN' }]);
    expect(Object.keys(events[0]).sort()).toEqual(['currency', 'event', 'eventId', 'value']);
  });

  it('respects the per-event switches', async () => {
    store.setting = { value: activeSettings({ events: { ...ALL_OFF, lead: true } }) };
    store.user = { ...store.user!, created_at: hoursAgo(1) };
    store.rfqs = [{ id: 11, user_id: USER_ID, created_at: hoursAgo(1) }];
    store.orders = [paidOrder()];
    store.appointments = [{ id: 21, customer_id: USER_ID, status: 'CONFIRMED', created_at: hoursAgo(1) }];
    const { events } = await claim();
    expect(events.map((event) => event.event)).toEqual(['lead']);
    // A switched-off event's records are not even read.
    expect(store.calls).not.toContain('order.findMany');
    expect(store.calls).not.toContain('appointment.findMany');
  });

  it('never replays history: records from before activation or past the maximum age are ignored', async () => {
    store.setting = { value: activeSettings({ activatedHoursAgo: 2 }) };
    store.orders = [paidOrder({ id: 1, paid_at: hoursAgo(3) }), paidOrder({ id: 2, paid_at: hoursAgo(1) })];
    expect((await claim()).events.map((event) => event.eventId)).toEqual([service.conversionEventId('purchase', 2)]);

    store.setting = { value: activeSettings({ activatedHoursAgo: 1000 }) };
    store.auditLog = [];
    store.orders = [paidOrder({ id: 3, paid_at: hoursAgo(service.META_PIXEL_CONVERSION_MAX_AGE_HOURS + 1) })];
    expect((await claim()).events).toEqual([]);
  });

  it('refuses to release to a Pixel that is no longer the configured one', async () => {
    store.orders = [paidOrder()];
    const result = await service.claimMetaPixelConversions(USER_ID, { pixelId: '999999999999999', now: NOW });
    expect(result).toEqual({ status: 'pixel_mismatch', consent: 'unknown', events: [] });
    expect(store.auditLog).toHaveLength(0);
  });

  it('reads only the caller\'s own records, under the caller\'s own tenant', async () => {
    store.orders = [paidOrder(), paidOrder({ id: 901, customer_id: 9999 })];
    const { events } = await claim();
    expect(events.map((event) => event.eventId)).toEqual([service.conversionEventId('purchase', 900)]);
    const scoped = store.contexts.at(-1)!;
    expect(scoped).toMatchObject({ tenantId: 1, userId: USER_ID, platformRole: null, serviceIdentity: 'metaPixel.service' });
  });
});

describe('no Purchase without a server-verified payment', () => {
  beforeEach(() => { store.setting = { value: activeSettings() }; });

  const unpaid: Array<[string, Row]> = [
    ['a PENDING order (checkout submitted, payment not verified)', { status: 'PENDING', paid_at: null }],
    ['a PENDING order that somehow carries a payment time', { status: 'PENDING', paid_at: hoursAgo(1) }],
    ['a paid status with no recorded payment time', { status: 'PAID', paid_at: null }],
    ['a CANCELLED order', { status: 'CANCELLED', paid_at: hoursAgo(1) }],
    ['a REFUNDED order', { status: 'REFUNDED', paid_at: hoursAgo(1) }],
    ['a demo order', { status: 'PAID', is_demo: true }],
    ['an unknown status', { status: 'AWAITING_CONFIRMATION', paid_at: hoursAgo(1) }],
    ['a paid order that carries a cancellation time', { status: 'PAID', cancelled_at: hoursAgo(0.5) }],
    ['a paid order with a refund requested', { status: 'PAID', refunds: [{ status: 'PENDING' }] }],
    ['a paid order with a refund approved', { status: 'PROCESSING', refunds: [{ status: 'APPROVED' }] }],
    ['a paid order with a refund being paid out', { status: 'DELIVERED', refunds: [{ status: 'PROCESSING' }] }],
    ['a paid order with a completed refund', { status: 'COMPLETED', refunds: [{ status: 'COMPLETED' }] }],
    ['a paid order with one rejected and one open refund', { status: 'PAID', refunds: [{ status: 'REJECTED' }, { status: 'PENDING' }] }],
    ['a paid order with a refund in a state this code has never heard of', { status: 'PAID', refunds: [{ status: 'ESCALATED' }] }],
  ];

  it.each(unpaid)('does not release Purchase for %s', async (_label, overrides) => {
    store.orders = [paidOrder(overrides)];
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toHaveLength(0);
  });

  it.each(unpaid)('still refuses %s even if the database query returned it', async (_label, overrides) => {
    store.leakyOrderQuery = true;
    store.orders = [paidOrder(overrides)];
    expect((await claim()).events).toEqual([]);
    expect(service.isVerifiedPaidOrder(paidOrder(overrides) as any)).toBe(false);
  });

  it('asks the database only for paid, non-demo orders', () => {
    const source = fs.readFileSync(path.resolve('src/services/metaPixel.service.ts'), 'utf8');
    expect(source).toContain('status: { in: [...META_PIXEL_PAID_ORDER_STATUSES] }');
    expect(source).toContain('is_demo: false');
    expect([...service.META_PIXEL_PAID_ORDER_STATUSES]).not.toContain('PENDING');
    expect([...service.META_PIXEL_PAID_ORDER_STATUSES]).not.toContain('CANCELLED');
    expect([...service.META_PIXEL_PAID_ORDER_STATUSES]).not.toContain('REFUNDED');
  });

  it('asks the database only for orders that were never cancelled and have no open or completed refund', async () => {
    store.orders = [paidOrder()];
    await claim();
    expect(store.orderQueries).toHaveLength(1);
    const { where, select } = store.orderQueries[0];
    expect(where).toMatchObject({
      customer_id: USER_ID,
      is_demo: false,
      status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] },
      cancelled_at: null,
      refunds: { none: { status: { notIn: ['REJECTED'] } } },
    });
    // …and reads back what the re-check in isVerifiedPaidOrder needs.
    expect(select).toMatchObject({ cancelled_at: true, refunds: { where: { status: { notIn: ['REJECTED'] } }, select: { status: true } } });
  });

  it('still reports a purchase whose only refund request was rejected', async () => {
    store.orders = [paidOrder({ refunds: [{ status: 'REJECTED' }] })];
    expect((await claim()).events.map((event) => event.event)).toEqual(['purchase']);
    expect([...service.META_PIXEL_NON_BLOCKING_REFUND_STATUSES]).toEqual(['REJECTED']);
  });

  describe('every order status the database can hold', () => {
    const schema = fs.readFileSync(path.resolve('prisma/domains/01_identity_orders_escrow_wallet.prisma'), 'utf8');
    const enumValues = (name: string, source: string): string[] => {
      const uncommented = source.replace(/\/\/.*$/gm, '');
      const block = uncommented.match(new RegExp(`^enum ${name} \\{([^}]*)\\}`, 'm'));
      if (!block) throw new Error(`enum ${name} not found`);
      return block[1].split('\n').map((line) => line.replace(/\/\/.*$/, '').trim()).filter(Boolean);
    };
    const statuses = enumValues('OrderStatus', schema);
    const paid = [...service.META_PIXEL_PAID_ORDER_STATUSES] as string[];
    const notPaid = statuses.filter((status) => !paid.includes(status));

    it('is classified: a new status added to the schema must be placed deliberately', () => {
      // If this fails, OrderStatus changed. Decide whether the new status means
      // "paid and still a sale" before touching either list.
      expect(statuses).toEqual(['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED']);
      expect(notPaid).toEqual(['PENDING', 'CANCELLED', 'REFUNDED']);
      for (const status of paid) expect(statuses).toContain(status);
    });

    it.each(notPaid)('never reports a %s order as a purchase — even with a payment time, even if the query returned it', async (status) => {
      const order = paidOrder({ status, paid_at: hoursAgo(1) });
      expect(service.isVerifiedPaidOrder(order as any)).toBe(false);
      store.orders = [order];
      expect((await claim()).events).toEqual([]);
      store.leakyOrderQuery = true;
      expect((await claim()).events).toEqual([]);
      expect(store.auditLog).toHaveLength(0);
    });

    it.each(paid)('reports a %s order that has a recorded payment time', async (status) => {
      store.orders = [paidOrder({ status })];
      expect((await claim()).events.map((event) => event.event)).toEqual(['purchase']);
    });

    it('treats every refund state except REJECTED as blocking', () => {
      const refundSchema = fs.readFileSync(path.resolve('prisma/domains/04_nigerian_services_store_builder_creator.prisma'), 'utf8');
      const refundStatuses = enumValues('RefundStatus', refundSchema);
      expect(refundStatuses).toEqual(['PENDING', 'APPROVED', 'PROCESSING', 'REJECTED', 'COMPLETED']);
      for (const status of refundStatuses) {
        expect(service.isVerifiedPaidOrder(paidOrder({ refunds: [{ status }] }) as any), status).toBe(status === 'REJECTED');
      }
    });
  });

  it('a purchase that is refunded before it was reported is never reported', async () => {
    store.orders = [paidOrder()];
    // The customer has not opened a consenting browser yet. The order is refunded.
    store.orders[0].status = 'REFUNDED';
    expect((await claim()).events).toEqual([]);
    // Or: still marked paid, but a refund has been raised against it.
    store.orders = [paidOrder({ id: 901, refunds: [{ status: 'PENDING' }] })];
    expect((await claim()).events).toEqual([]);
    // If that refund is turned down, the sale stands and is reported once.
    store.orders[0].refunds = [{ status: 'REJECTED' }];
    expect((await claim()).events.map((event) => event.event)).toEqual(['purchase']);
    expect((await claim()).events).toEqual([]);
  });

  describe('value, currency and order reference come from the stored order', () => {
    it('reports the stored total and currency of exactly the order that was paid', async () => {
      store.orders = [
        paidOrder({ id: 910, total_amount: '7500.00', currency: 'NGN' }),
        paidOrder({ id: 911, total_amount: '19.99', currency: 'USD' }),
        paidOrder({ id: 912, status: 'PENDING', paid_at: null, total_amount: '999999.00', currency: 'NGN' }),
      ];
      const { events } = await claim();
      expect(events).toEqual([
        { event: 'purchase', eventId: service.conversionEventId('purchase', 910), value: 7500, currency: 'NGN' },
        { event: 'purchase', eventId: service.conversionEventId('purchase', 911), value: 19.99, currency: 'USD' },
      ]);
      // The release ledger ties each reported amount to its order.
      expect(store.auditLog.map((row) => [row.entity_type, row.entity_id, row.metadata.value, row.metadata.currency, row.metadata.eventId])).toEqual([
        ['order', 910, 7500, 'NGN', service.conversionEventId('purchase', 910)],
        ['order', 911, 19.99, 'USD', service.conversionEventId('purchase', 911)],
      ]);
    });

    it('cannot be influenced by the caller: the only inputs are the Pixel ID and the device opt-in', async () => {
      store.orders = [paidOrder({ id: 920, total_amount: '100.00', currency: 'NGN' })];
      const tampered = await service.claimMetaPixelConversions(USER_ID, {
        pixelId: PIXEL_ID,
        deviceConsent: DEVICE_CONSENT,
        now: NOW,
        // None of these exist on the options type; a caller that passes them anyway changes nothing.
        ...({ value: 999999, currency: 'USD', orderId: 1, events: [{ event: 'purchase', value: 1 }] } as object),
      });
      expect(tampered.events).toEqual([{ event: 'purchase', eventId: service.conversionEventId('purchase', 920), value: 100, currency: 'NGN' }]);
    });

    it('the event id is derived from the order, so the same order always carries the same id', () => {
      expect(service.conversionEventId('purchase', 920)).toBe(service.conversionEventId('purchase', 920));
      expect(service.conversionEventId('purchase', 920)).not.toBe(service.conversionEventId('purchase', 921));
      expect(service.conversionEventId('purchase', 920)).not.toBe(service.conversionEventId('lead', 920));
    });
  });

  it('releases Purchase when a pending order is later marked paid by the payment layer', async () => {
    store.orders = [paidOrder({ status: 'PENDING', paid_at: null })];
    expect((await claim()).events).toEqual([]);
    store.orders[0].status = 'PAID';
    store.orders[0].paid_at = hoursAgo(0);
    expect((await claim()).events.map((event) => event.event)).toEqual(['purchase']);
  });

  it('accepts no event, value or order reference from the caller', () => {
    // The only caller-supplied inputs are the Pixel ID the browser initialised
    // and the opt-in that browser holds for itself.
    expect(service.claimMetaPixelConversions.length).toBe(2);
    const controller = fs.readFileSync(path.resolve('src/controllers/analytics.controller.ts'), 'utf8');
    const schema = controller.slice(controller.indexOf('const metaPixelClaimSchema'), controller.indexOf('export async function claimMetaPixelConversions'));
    expect(schema.replace(/\s+/g, ' ').trim()).toBe(
      'const metaPixelClaimSchema = z.object({ pixelId: z.string().regex(/^\\d{10,20}$/), '
      + 'deviceConsent: z.object({ userId: z.number().int().positive(), grantedAt: z.string().datetime(), policyVersion: z.number().int().min(1).max(100_000), }).strict(), '
      + '}).strict();',
    );
  });

  it.each([
    [{ total_amount: 'not-a-number', currency: 'NGN' }],
    [{ total_amount: -5, currency: 'NGN' }],
    [{ total_amount: 100, currency: 'NAIRA' }],
    [{ total_amount: 100, currency: '' }],
  ])('skips a purchase whose value or currency is not reportable: %j', async (overrides) => {
    expect(service.purchasePayload(overrides as any)).toBeNull();
    store.orders = [paidOrder(overrides)];
    expect((await claim()).events).toEqual([]);
  });

  it('normalises value to two decimals and currency to upper case', () => {
    expect(service.purchasePayload({ total_amount: '1999.999', currency: 'usd' })).toEqual({ value: 2000, currency: 'USD' });
    expect(service.purchasePayload({ total_amount: 0, currency: 'NGN' })).toEqual({ value: 0, currency: 'NGN' });
  });
});

describe('duplicate-event prevention', () => {
  beforeEach(() => {
    store.setting = { value: activeSettings() };
    store.orders = [paidOrder()];
  });

  it('releases each conversion exactly once', async () => {
    expect((await claim()).events).toHaveLength(1);
    expect((await claim()).events).toEqual([]);
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toHaveLength(1);
  });

  it('is unaffected by payment retries and webhook replays on the same order', async () => {
    expect((await claim()).events).toHaveLength(1);
    // A replayed webhook re-processes the order; a retry stamps a new payment
    // time; fulfilment moves it along. It is still the same order.
    store.orders[0].paid_at = hoursAgo(0);
    expect((await claim()).events).toEqual([]);
    store.orders[0].status = 'PROCESSING';
    expect((await claim()).events).toEqual([]);
    store.orders[0].status = 'DELIVERED';
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toHaveLength(1);
  });

  it('gives a second device or tab nothing once the first has been served', async () => {
    const [first, second] = [await claim(), await claim()];
    expect(first.events).toHaveLength(1);
    expect(second.events).toHaveLength(0);
  });

  it('takes the per-user lock before reading records or the release ledger', async () => {
    await claim();
    const lock = store.calls.indexOf('advisory_lock');
    expect(lock).toBeGreaterThan(-1);
    for (const step of ['rfq.findMany', 'order.findMany', 'appointment.findMany', 'audit.findMany', 'audit.createMany']) {
      expect(store.calls.indexOf(step), step).toBeGreaterThan(lock);
    }
  });

  it('uses a stable, opaque event id that does not expose the record id', () => {
    const id = service.conversionEventId('purchase', 900);
    expect(id).toBe(service.conversionEventId('purchase', 900));
    expect(id).toMatch(/^wmpc\.purchase\.[0-9a-f]{32}$/);
    expect(id).not.toContain('900');
    expect(id).not.toBe(service.conversionEventId('purchase', 901));
    expect(service.conversionEventId('lead', 900)).not.toBe(id);
  });

  it('releases a new order separately while keeping the earlier one released', async () => {
    await claim();
    store.orders.push(paidOrder({ id: 901, total_amount: '250.00', currency: 'USD' }));
    const { events } = await claim();
    expect(events).toEqual([{ event: 'purchase', eventId: service.conversionEventId('purchase', 901), value: 250, currency: 'USD' }]);
  });

  it('records each release in the audit log with only what was disclosed', async () => {
    await claim();
    expect(store.auditLog).toEqual([{
      tenant_id: 1,
      user_id: USER_ID,
      role: 'CUSTOMER',
      action_type: 'meta_pixel_conversion_released',
      entity_type: 'order',
      entity_id: 900,
      metadata: {
        event: 'purchase',
        metaEvent: 'Purchase',
        eventId: service.conversionEventId('purchase', 900),
        pixelId: PIXEL_ID,
        value: 15000.5,
        currency: 'NGN',
        // …and the consents the disclosure relied on.
        consent: {
          type: 'advertising_measurement',
          policyVersion: 2,
          account: { recordId: 55, version: 2, grantedAt: ACCOUNT_CONSENT.granted_at.toISOString() },
          device: { grantedAt: DEVICE_CONSENT.grantedAt, policyVersion: 2 },
          effectiveFrom: DEVICE_CONSENT.grantedAt,
        },
      },
    }]);
    // No personal data: no name, email, phone, address or payment detail.
    expect(JSON.stringify(store.auditLog)).not.toMatch(/email|phone|address|password|card|name"/i);
  });

  it('caps how many events one request can release', async () => {
    store.orders = Array.from({ length: 30 }, (_, index) => paidOrder({ id: 1000 + index }));
    const { events } = await claim();
    expect(events).toHaveLength(service.META_PIXEL_MAX_EVENTS_PER_CLAIM);
  });

  it('hands the rest to the next request: 30 paid orders are each released once, oldest first', async () => {
    store.orders = Array.from({ length: 30 }, (_, index) => paidOrder({ id: 1000 + index }));
    const first = (await claim()).events.map((event) => event.eventId);
    const second = (await claim()).events.map((event) => event.eventId);
    const third = (await claim()).events;

    const expected = store.orders.map((order) => service.conversionEventId('purchase', order.id));
    expect(first).toEqual(expected.slice(0, 20));
    expect(second).toEqual(expected.slice(20));
    expect(third).toEqual([]);
    expect(new Set([...first, ...second]).size).toBe(30);
    expect(store.auditLog).toHaveLength(30);
  });

  it('still reaches the newest conversion of a very busy account', async () => {
    // More records in the window than one request looks at, all but the newest
    // already released: the newest must not be hidden behind the older ones.
    const total = service.META_PIXEL_SCAN_LIMIT + 50;
    store.orders = [];
    store.rfqs = Array.from({ length: total }, (_, index) => ({ id: 5000 + index, user_id: USER_ID, created_at: new Date(NOW.getTime() - 60_000) }));
    store.auditLog = store.rfqs.slice(0, total - 1).map((rfq) => ({
      action_type: service.META_PIXEL_RELEASE_AUDIT_ACTION,
      entity_type: service.META_PIXEL_EVENT_ENTITY.lead,
      entity_id: rfq.id,
    }));
    const { events } = await claim();
    expect(events).toEqual([{ event: 'lead', eventId: service.conversionEventId('lead', 5000 + total - 1) }]);
  });
});

describe('a tracking failure cannot affect core operations', () => {
  beforeEach(() => {
    store.setting = { value: activeSettings() };
    store.orders = [paidOrder()];
  });

  it('releases nothing and records nothing when the release cannot be recorded', async () => {
    store.failOn = 'audit.createMany';
    await expect(claim()).rejects.toThrow('simulated failure');
    expect(store.auditLog).toHaveLength(0);
    // The order itself is untouched, and the conversion is still available.
    expect(store.orders[0]).toMatchObject({ status: 'PAID' });
    store.failOn = null;
    expect((await claim()).events).toHaveLength(1);
  });

  it('never writes to a business record', () => {
    const source = fs.readFileSync(path.resolve('src/services/metaPixel.service.ts'), 'utf8');
    for (const model of ['order', 'user', 'marketplaceRfq', 'appointment', 'consentRecord']) {
      expect(source, model).not.toMatch(new RegExp(`tx\\.${model}\\.(create|update|upsert|delete)`));
    }
    // The only write is the append-only release record.
    expect(source.match(/tx\.\w+\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/g)).toEqual(['tx.auditLog.createMany(']);
  });

  it('is not imported by any sign-up, lead, payment, booking or fulfilment code', () => {
    const businessFiles = [
      'src/services/auth.service.ts',
      'src/services/authProviders/oauthFlow.service.ts',
      'src/services/marketplaceRfq.service.ts',
      'src/services/order.service.ts',
      'src/services/paymentGateway.service.ts',
      'src/services/giftCardCheckout.service.ts',
      'src/services/auction.service.ts',
      'src/services/escrow.service.ts',
      'src/services/wallet.service.ts',
      'src/services/appointment.service.ts',
      'src/services/professionalService.service.ts',
      'src/services/healthcare/healthcareServiceOffering.service.ts',
      'src/controllers/auth.controller.ts',
      'src/controllers/order.controller.ts',
      'src/controllers/marketplaceRfq.controller.ts',
    ];
    for (const file of businessFiles) {
      const full = path.resolve(file);
      expect(fs.existsSync(full), `${file} should exist`).toBe(true);
      expect(fs.readFileSync(full, 'utf8'), file).not.toMatch(/metaPixel/i);
    }
  });

  it('is imported only by its two controllers', () => {
    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') && /(from\s+|import\()\s*['"][^'"]*metaPixel\.service/.test(fs.readFileSync(full, 'utf8'))) {
          importers.push(path.relative(path.resolve('src'), full).split(path.sep).join('/'));
        }
      }
    };
    walk(path.resolve('src'));
    expect(importers.sort()).toEqual(['controllers/admin.controller.ts', 'controllers/analytics.controller.ts']);
  });
});

describe('consent is prospective only (owner decision of 2026-11-10)', () => {
  // The Pixel has been on for a year, so activation never decides here.
  const longActive = () => activeSettings({ activatedHoursAgo: 24 * 365 });
  /** Account consent given `account` hours ago; this browser's opt-in `device` hours ago. */
  const consentedHoursAgo = (account: number, device: number = account) => {
    store.consent = { ...ACCOUNT_CONSENT, granted_at: hoursAgo(account) };
    return { ...DEVICE_CONSENT, grantedAt: hoursAgo(device).toISOString() };
  };
  const ids = (events: Array<{ eventId: string }>) => events.map((event) => event.eventId);

  beforeEach(() => { store.setting = { value: longActive() }; });

  it('what the customer is told matches: only what happens after "Allow" is shared, and nothing says "3 days"', () => {
    const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8').replace(/\s+/g, ' ');
    const prompt = read('frontend/src/components/marketing/MetaPixel.tsx');
    const policy = read('frontend/src/app/privacy/page.tsx');
    const preference = read('frontend/src/components/marketing/MarketingMeasurementPreference.tsx');
    expect(prompt).toContain('Only what you do after you choose Allow is shared; nothing you did before is.');
    expect(policy).toContain('Only actions you take after you allow it are shared. Nothing you did before is reported, and if you withdraw and later allow it again, nothing from before the new permission is reported.');
    expect(preference).toContain('Only what you do after allowing it is shared; nothing from before is.');
    for (const text of [prompt, policy, preference]) {
      expect(text).not.toMatch(/last 3 days|three days|72 hours|days before you allowed/i);
    }
  });

  it('a purchase paid before consent is never released; one paid after is', async () => {
    const device = consentedHoursAgo(2);
    store.orders = [paidOrder({ id: 940, paid_at: hoursAgo(3) }), paidOrder({ id: 941, paid_at: hoursAgo(1) })];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('purchase', 941)]);
    // Not on a later request either: the earlier order stays unreported for good.
    expect((await claim(device)).events).toEqual([]);
    expect(store.auditLog.map((row) => row.entity_id)).toEqual([941]);
  });

  it('holds to the minute: one minute before consent is withheld, one minute after is released', async () => {
    const device = consentedHoursAgo(2);
    const minute = 1 / 60;
    store.orders = [paidOrder({ id: 942, paid_at: hoursAgo(2 + minute) }), paidOrder({ id: 943, paid_at: hoursAgo(2 - minute) })];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('purchase', 943)]);
  });

  it('the boundary is inclusive: a record stamped at the very moment of consent counts, a millisecond earlier does not', async () => {
    const device = consentedHoursAgo(2);
    const justBefore = new Date(hoursAgo(2).getTime() - 1);
    store.orders = [paidOrder({ id: 958, paid_at: justBefore }), paidOrder({ id: 959, paid_at: hoursAgo(2) })];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('purchase', 959)]);
    // The pure re-check agrees with the query.
    const floors = service.conversionFloors(service.normalizeMetaPixelSettings(longActive()), NOW, hoursAgo(2));
    const select = (paid_at: Date) => service.selectConversionCandidates(
      { user: null, rfqs: [], orders: [paidOrder({ paid_at }) as never], appointments: [] }, floors,
    );
    expect(select(hoursAgo(2))).toHaveLength(1);
    expect(select(justBefore)).toHaveLength(0);
  });

  it('applies to every event: lead, purchase and booking from before consent are all withheld', async () => {
    const device = consentedHoursAgo(2);
    store.rfqs = [{ id: 11, user_id: USER_ID, created_at: hoursAgo(5) }, { id: 12, user_id: USER_ID, created_at: hoursAgo(1) }];
    store.orders = [paidOrder({ id: 944, paid_at: hoursAgo(5) }), paidOrder({ id: 945, paid_at: hoursAgo(1) })];
    store.appointments = [
      { id: 21, customer_id: USER_ID, status: 'CONFIRMED', created_at: hoursAgo(5) },
      { id: 22, customer_id: USER_ID, status: 'CONFIRMED', created_at: hoursAgo(1) },
    ];
    expect(ids((await claim(device)).events)).toEqual([
      service.conversionEventId('lead', 12),
      service.conversionEventId('purchase', 945),
      service.conversionEventId('booking', 22),
    ]);
    expect(store.auditLog.map((row) => `${row.entity_type}:${row.entity_id}`)).toEqual(['marketplace_rfq:12', 'order:945', 'appointment:22']);
  });

  it('does not even read records from before consent: the query itself starts at the consent moment', async () => {
    const device = consentedHoursAgo(2);
    store.orders = [paidOrder({ id: 946, paid_at: hoursAgo(1) })];
    await claim(device);
    expect(store.orderQueries.at(-1)!.where.paid_at).toEqual({ gte: hoursAgo(2) });
  });

  it('still withholds an earlier record when the query that fetched it is leaky', async () => {
    const device = consentedHoursAgo(2);
    store.leakyOrderQuery = true;
    store.orders = [paidOrder({ id: 947, paid_at: hoursAgo(3) })];
    expect((await claim(device)).events).toEqual([]);
    expect(store.auditLog).toHaveLength(0);
  });

  it('Sign Up is not released: an account can only consent after it exists, so its creation always precedes consent', async () => {
    // Registered four hours ago, allowed advertising measurement two hours ago.
    store.user = { ...store.user!, created_at: hoursAgo(4) };
    const device = consentedHoursAgo(2);
    expect(await claim(device)).toEqual({ status: 'ok', consent: 'granted', events: [] });
    // Even a consent given in the same minute as registration comes after it.
    store.user = { ...store.user!, created_at: hoursAgo(2 + 1 / 60) };
    expect((await claim(device)).events).toEqual([]);
    expect(store.auditLog).toHaveLength(0);
  });

  it('this browser\'s own opt-in counts too: an account consent given earlier elsewhere does not reach back for it', async () => {
    // Account allowed (on another device) ten hours ago; THIS browser was asked two hours ago.
    const device = consentedHoursAgo(10, 2);
    store.orders = [paidOrder({ id: 948, paid_at: hoursAgo(5) }), paidOrder({ id: 949, paid_at: hoursAgo(1) })];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('purchase', 949)]);
    // The browser that was asked ten hours ago may still collect the earlier one.
    const firstDevice = { ...DEVICE_CONSENT, grantedAt: hoursAgo(10).toISOString() };
    expect(ids((await claim(firstDevice)).events)).toEqual([service.conversionEventId('purchase', 948)]);
  });

  it('a browser cannot reach back by stating an earlier time: the account record is the limit', async () => {
    // The account record says two hours ago. The browser claims sixty.
    const device = consentedHoursAgo(2, 60);
    store.orders = [paidOrder({ id: 950, paid_at: hoursAgo(30) }), paidOrder({ id: 951, paid_at: hoursAgo(1) })];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('purchase', 951)]);
    expect(store.auditLog[0].metadata.consent.effectiveFrom).toBe(hoursAgo(2).toISOString());
  });

  it('consent withdrawn and given again starts over: nothing from before the new grant, including the gap', async () => {
    // Allowed 40 h ago, withdrew 20 h ago, allowed again 2 h ago. The Consent
    // Center moves `granted_at` to the new grant.
    const device = consentedHoursAgo(2);
    store.orders = [
      paidOrder({ id: 952, paid_at: hoursAgo(30) }), // while the first consent stood, never collected
      paidOrder({ id: 953, paid_at: hoursAgo(10) }), // while withdrawn
      paidOrder({ id: 954, paid_at: hoursAgo(1) }),  // after the new grant
    ];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('purchase', 954)]);
  });

  it('the Consent Center records a new time on every grant, and none can be supplied by the caller', () => {
    const source = fs.readFileSync(path.resolve('src/services/consentPrivacy.service.ts'), 'utf8');
    // A re-grant stamps the server's clock; a revoke leaves the grant time alone.
    expect(source).toContain("granted_at: status === 'GRANTED' ? new Date() : existing.granted_at");
    // A first record takes the column default (the database clock): no granted_at is passed in.
    expect(source).toContain('prisma.consentRecord.create({ data: withTenantId({ user_id: userId, consent_type: consentType, status, source, version }) })');
    // Granting what is already granted is refused, so the time cannot be refreshed or moved while consent stands.
    expect(source).toContain("if (status === 'GRANTED' && !canGrant(existing.status)) throw createError(400, 'CONSENT_STATE'");
    const controller = fs.readFileSync(path.resolve('src/controllers/consentPrivacy.controller.ts'), 'utf8');
    expect(controller).not.toMatch(/granted_at|grantedAt/);
  });

  it('the maximum age still applies after consent: an old conversion is dropped, not reported late', async () => {
    expect(service.META_PIXEL_CONVERSION_MAX_AGE_HOURS).toBe(72);
    // Default customer: consent 400 hours ago, so only the age limit decides.
    store.orders = [paidOrder({ id: 930, paid_at: hoursAgo(72.01) }), paidOrder({ id: 931, paid_at: hoursAgo(71.99) })];
    expect(ids((await claim()).events)).toEqual([service.conversionEventId('purchase', 931)]);
  });

  it('the maximum age is not a look-back: consent given now releases nothing from the last 72 hours', async () => {
    const device = consentedHoursAgo(0);
    store.rfqs = [{ id: 13, user_id: USER_ID, created_at: hoursAgo(1) }];
    store.orders = [paidOrder({ id: 955, paid_at: hoursAgo(0.1) }), paidOrder({ id: 956, paid_at: hoursAgo(60) })];
    store.appointments = [{ id: 23, customer_id: USER_ID, status: 'CONFIRMED', created_at: hoursAgo(71) }];
    expect(await claim(device)).toEqual({ status: 'ok', consent: 'granted', events: [] });
    expect(store.auditLog).toHaveLength(0);
  });

  describe('consentEffectiveFrom', () => {
    it('is the later of the account record and the device opt-in', () => {
      expect(service.consentEffectiveFrom(hoursAgo(10), hoursAgo(2).toISOString())).toEqual(hoursAgo(2));
      expect(service.consentEffectiveFrom(hoursAgo(2), hoursAgo(10).toISOString())).toEqual(hoursAgo(2));
      expect(service.consentEffectiveFrom(hoursAgo(2), hoursAgo(2).toISOString())).toEqual(hoursAgo(2));
    });

    it.each([
      ['no account time', null, hoursAgo(2).toISOString()],
      ['an unreadable account time', new Date('nope'), hoursAgo(2).toISOString()],
      ['an account time that is not a Date', hoursAgo(2).toISOString() as unknown as Date, hoursAgo(2).toISOString()],
      ['no device time', hoursAgo(2), undefined],
      ['an unreadable device time', hoursAgo(2), 'yesterday'],
    ])('is null — which releases nothing — with %s', (_label, account, device) => {
      expect(service.consentEffectiveFrom(account, device)).toBeNull();
    });

    it('a claim with an unreadable account consent time releases nothing', async () => {
      store.consent = { ...ACCOUNT_CONSENT, granted_at: null };
      store.orders = [paidOrder()];
      expect(await claim()).toEqual({ status: 'ok', consent: 'granted', events: [] });
      expect(store.auditLog).toHaveLength(0);
      expect(store.calls).not.toContain('order.findMany');
    });
  });

  describe('conversionFloors', () => {
    const settings = () => service.normalizeMetaPixelSettings(longActive());

    it('releases nothing when there is no consent moment to count from', () => {
      expect(service.conversionFloors(settings(), NOW, null)).toEqual({ sign_up: null, lead: null, purchase: null, booking: null });
      expect(service.conversionFloors(settings(), NOW, new Date('nope'))).toEqual({ sign_up: null, lead: null, purchase: null, booking: null });
    });

    it('requires the consent moment: it has no default', () => {
      expect(service.conversionFloors.length).toBe(3);
    });

    it('is never earlier than consent, activation or the maximum age — for any combination', () => {
      // Deterministic sweep over the three moments, in hours before now.
      const hours = [0, 0.5, 1, 5, 24, 71.9, 72, 72.1, 100, 500, 24 * 400];
      for (const activated of hours) for (const consented of hours) {
        const floors = service.conversionFloors(
          service.normalizeMetaPixelSettings(activeSettings({ activatedHoursAgo: activated })), NOW, hoursAgo(consented),
        );
        for (const key of service.META_PIXEL_EVENT_KEYS) {
          const floor = floors[key]!.getTime();
          expect(floor, `${key} activated=${activated} consented=${consented}`).toBeGreaterThanOrEqual(hoursAgo(consented).getTime());
          expect(floor).toBeGreaterThanOrEqual(hoursAgo(activated).getTime());
          expect(floor).toBeGreaterThanOrEqual(hoursAgo(72).getTime());
          // …and it is exactly the latest of the three, not later.
          expect(floor).toBe(Math.max(hoursAgo(consented).getTime(), hoursAgo(activated).getTime(), hoursAgo(72).getTime()));
        }
      }
    });
  });

  describe('there is no backfill to switch on', () => {
    const BACKFILL_KEYS = ['backfill', 'backfillEnabled', 'historicalBackfill', 'lookbackHours', 'lookBackHours', 'conversionWindowHours', 'conversionMaxAgeHours', 'reportSince', 'since', 'includeHistory', 'prospectiveConsentOnly'];

    it('the settings form rejects every such field', () => {
      for (const key of BACKFILL_KEYS) {
        for (const value of [true, 72, 24 * 365, '2020-01-01T00:00:00.000Z', false]) {
          const result = service.metaPixelSettingsInputSchema.safeParse({ enabled: true, pixelId: PIXEL_ID, events: ALL_ON, [key]: value });
          expect(result.success, `${key}=${String(value)}`).toBe(false);
        }
      }
    });

    it('a value written straight into the settings row is dropped on read and changes nothing', async () => {
      const tampered = Object.fromEntries(BACKFILL_KEYS.map((key) => [key, true]));
      store.setting = { value: { ...longActive(), ...tampered, lookbackHours: 24 * 365, prospectiveConsentOnly: false } };
      expect(Object.keys(await service.getMetaPixelSettings()).sort()).toEqual(['activatedAt', 'enabled', 'events', 'pixelId']);
      const device = consentedHoursAgo(2);
      store.orders = [paidOrder({ id: 957, paid_at: hoursAgo(3) })];
      expect((await claim(device)).events).toEqual([]);
    });

    it('the admin view states the rule and offers nothing to change it', async () => {
      store.setting = { value: { ...longActive(), prospectiveConsentOnly: false } };
      const view = await service.getMetaPixelAdminView();
      expect(view.prospectiveConsentOnly).toBe(true);
      expect(view.conversionMaxAgeHours).toBe(72);
      expect(Object.keys(view).sort()).toEqual(['activatedAt', 'active', 'conversionMaxAgeHours', 'enabled', 'events', 'pixelId', 'prospectiveConsentOnly', 'supportedEvents']);
    });

    it('the claim takes nothing but the Pixel ID, the device opt-in and (for tests) the clock', () => {
      const source = fs.readFileSync(path.resolve('src/services/metaPixel.service.ts'), 'utf8');
      expect(source).toContain('options: { pixelId: string; deviceConsent?: unknown; now?: Date },');
      // The floor is built in one place, from the consent moment.
      expect(source.match(/conversionFloors\(/g)).toHaveLength(2); // the definition and its single call
      expect(source).toContain('const floors = conversionFloors(settings, now, consentFrom);');
      // Outside comments, the words do not occur at all.
      const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      expect(code).not.toMatch(/backfill|look-?back|replay/i);
    });
  });
});

describe('server-side forwarding cannot bypass consent, because there is none', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');
  const backendSources = (): Array<[string, string]> => {
    const files: Array<[string, string]> = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|js|json)$/.test(entry.name)) files.push([path.relative(path.resolve('.'), full).split(path.sep).join('/'), fs.readFileSync(full, 'utf8')]);
      }
    };
    walk(path.resolve('src'));
    return files;
  };

  it('no backend code can send an event to Meta', () => {
    const sources = backendSources();
    // The browser Pixel's hosts appear nowhere on the server.
    expect(sources.filter(([, text]) => /connect\.facebook\.net|facebook\.com\/tr\b/i.test(text)).map(([file]) => file)).toEqual([]);
    // A Conversions API integration would have to call the Graph API. Exactly
    // one file does: the WhatsApp Business messaging gateway, which predates
    // this integration and is unrelated to advertising.
    const graph = sources.filter(([, text]) => /graph\.facebook\.com/i.test(text));
    expect(graph.map(([file]) => file)).toEqual(['src/services/whatsapp/whatsApp.gateway.service.ts']);
    const [, gateway] = graph[0];
    // It addresses a WhatsApp phone number or a media object — never a Pixel's
    // `/<pixel id>/events` collection — and knows nothing about this integration.
    expect(gateway.match(/\$\{GRAPH_BASE\}\/\$\{[^}]+\}/g)).toEqual(['${GRAPH_BASE}/${cfg.phoneNumberId}', '${GRAPH_BASE}/${mediaId}']);
    expect(gateway).not.toMatch(/\/events\b|pixel|conversion/i);
    // And nothing outside the two Meta Pixel controllers reaches the Pixel settings or the release function.
    const users = sources.filter(([file, text]) => /meta[-_]?pixel/i.test(text) && !file.endsWith('.json')).map(([file]) => file).sort();
    expect(users).toEqual([
      'src/controllers/admin.controller.ts',
      'src/controllers/analytics.controller.ts',
      'src/routes/admin.routes.ts',
      'src/routes/analytics.routes.ts',
      'src/services/metaPixel.service.ts',
    ]);
  });

  it('the Meta Pixel service makes no network call of any kind', () => {
    const source = read('src/services/metaPixel.service.ts');
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const pattern of [/\bfetch\s*\(/, /\baxios\b/, /\bhttps?\.request\b/, /node:https?/, /undici/, /\bgot\s*\(/, /https?:\/\//]) {
      expect(code, String(pattern)).not.toMatch(pattern);
    }
    // Its imports are the database, settings, cache, audit and consent helpers — nothing that reaches out.
    const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map((match) => match[1]).sort();
    expect(imports).toEqual([
      '../config/database.js',
      '../config/database.js',
      '../middleware/errorHandler.js',
      './adminAudit.service.js',
      './advertisingMeasurement.shared.js',
      './authContext.js',
      './cache.service.js',
      './consentPrivacy.service.js',
      './platformSetting.service.js',
      '@prisma/client',
      'node:crypto',
      'zod',
    ]);
  });

  it('there is no access token: not in the settings shape, not in the stored value, not in the environment template', () => {
    for (const key of ['accessToken', 'access_token', 'conversionsApiToken', 'capiToken', 'systemUserToken', 'appSecret', 'testEventCode']) {
      const result = service.metaPixelSettingsInputSchema.safeParse({
        enabled: true, pixelId: PIXEL_ID, events: { sign_up: true, lead: true, purchase: true, booking: true }, [key]: 'x',
      });
      expect(result.success, key).toBe(false);
    }
    // Even a value written straight into the settings row is dropped on read.
    const normalized = service.normalizeMetaPixelSettings({ ...activeSettings(), accessToken: 'EAAB-not-a-real-token' });
    expect(Object.keys(normalized).sort()).toEqual(['activatedAt', 'enabled', 'events', 'pixelId']);
    expect(JSON.stringify(service.toPublicMetaPixelConfig(normalized))).not.toContain('EAAB');

    const source = read('src/services/metaPixel.service.ts');
    expect(source).not.toMatch(/process\.env/);
    expect(source).not.toMatch(/access[_-]?token|app[_-]?secret|bearer/i);
    expect(read('.env.example')).not.toMatch(/META_(PIXEL|CAPI|CONVERSIONS)|FACEBOOK_(PIXEL|ACCESS|CONVERSIONS)|FB_PIXEL/i);
  });

  it('the only way an event leaves the server is as the answer to a consented claim', async () => {
    store.setting = { value: activeSettings() };
    store.orders = [paidOrder()];
    // No consent → the answer carries no event.
    store.consent = null;
    expect((await claim()).events).toEqual([]);
    store.consent = { ...ACCOUNT_CONSENT };
    expect((await claim(undefined)).events).toEqual([]);
    // Nothing was recorded as released, so nothing was sent anywhere.
    expect(store.auditLog).toHaveLength(0);
    // The service exports no "send", "forward" or "dispatch" function.
    expect(Object.keys(service).filter((name) => /send|forward|dispatch|upload|post/i.test(name))).toEqual([]);
  });
});
