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
    consentRecord: { findFirst: async () => { store.calls.push('consent.findFirst'); return store.consent; } },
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
        if (store.leakyOrderQuery) return store.orders;
        return page(store.orders.filter((o) => o.customer_id === where.customer_id
          && o.is_demo === where.is_demo
          && where.status.in.includes(o.status)
          && o.paid_at && o.paid_at >= where.paid_at.gte), args);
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

const claim = () => service.claimMetaPixelConversions(USER_ID, { pixelId: PIXEL_ID, now: NOW });

beforeEach(() => {
  store.setting = null;
  store.upserts = [];
  store.audits = [];
  store.cacheDeletes = [];
  store.contexts = [];
  store.user = { id: USER_ID, tenant_id: 1, created_at: hoursAgo(500), account_status: 'ACTIVE', role: { name: 'CUSTOMER' } };
  store.consent = { status: 'GRANTED', expires_at: null };
  store.rfqs = [];
  store.orders = [];
  store.appointments = [];
  store.auditLog = [];
  store.calls = [];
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
    expect(await service.getPublicMetaPixelConfig()).toEqual({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_OFF, purchase: true } });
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

  it('releases nothing without a marketing consent record', async () => {
    store.consent = null;
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
    expect(store.auditLog).toHaveLength(0);
    // Stops before any order, RFQ or booking is read.
    expect(store.calls).toEqual(['user.findUnique', 'consent.findFirst']);
  });

  it.each([
    ['revoked', { status: 'REVOKED', expires_at: null }],
    ['expired by status', { status: 'EXPIRED', expires_at: null }],
    ['past its expiry date', { status: 'GRANTED', expires_at: hoursAgo(1) }],
  ])('releases nothing when consent is %s', async (_label, consent) => {
    store.consent = consent;
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'withdrawn', events: [] });
    expect(store.auditLog).toHaveLength(0);
    expect(store.calls).not.toContain('order.findMany');
  });

  it('checks the marketing consent type from the existing Consent Center', () => {
    expect(service.META_PIXEL_CONSENT_TYPE).toBe('marketing');
  });

  it('releases once consent is granted, and withholds again after withdrawal', async () => {
    expect((await claim()).events).toHaveLength(1);
    store.orders.push(paidOrder({ id: 901 }));
    store.consent = { status: 'REVOKED', expires_at: null };
    expect((await claim()).events).toEqual([]);
  });
});

describe('events are released only after the business operation has succeeded', () => {
  beforeEach(() => { store.setting = { value: activeSettings() }; });

  it('Sign Up — once the account exists', async () => {
    store.user = { ...store.user!, created_at: hoursAgo(1) };
    const result = await claim();
    expect(result.status).toBe('ok');
    expect(result.events).toEqual([{ event: 'sign_up', eventId: service.conversionEventId('sign_up', USER_ID) }]);
  });

  it('Sign Up — not for an account that is not active, or a staff account created by an admin', async () => {
    store.user = { ...store.user!, created_at: hoursAgo(1), account_status: 'SUSPENDED' };
    expect((await claim()).events).toEqual([]);
    store.user = { ...store.user!, account_status: 'ACTIVE', role: { name: 'ADMIN' } };
    expect((await claim()).events).toEqual([]);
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

  it('never replays history: records from before activation or outside the window are ignored', async () => {
    store.setting = { value: activeSettings({ activatedHoursAgo: 2 }) };
    store.orders = [paidOrder({ id: 1, paid_at: hoursAgo(3) }), paidOrder({ id: 2, paid_at: hoursAgo(1) })];
    expect((await claim()).events.map((event) => event.eventId)).toEqual([service.conversionEventId('purchase', 2)]);

    store.setting = { value: activeSettings({ activatedHoursAgo: 1000 }) };
    store.auditLog = [];
    store.orders = [paidOrder({ id: 3, paid_at: hoursAgo(service.META_PIXEL_CONVERSION_WINDOW_HOURS + 1) })];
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

  it('releases Purchase when a pending order is later marked paid by the payment layer', async () => {
    store.orders = [paidOrder({ status: 'PENDING', paid_at: null })];
    expect((await claim()).events).toEqual([]);
    store.orders[0].status = 'PAID';
    store.orders[0].paid_at = hoursAgo(0);
    expect((await claim()).events.map((event) => event.event)).toEqual(['purchase']);
  });

  it('accepts no event, value or order reference from the caller', () => {
    // The only caller-supplied input is the Pixel ID the browser initialised.
    expect(service.claimMetaPixelConversions.length).toBe(2);
    const controller = fs.readFileSync(path.resolve('src/controllers/analytics.controller.ts'), 'utf8');
    expect(controller).toContain("const metaPixelClaimSchema = z.object({ pixelId: z.string().regex(/^\\d{10,20}$/) }).strict();");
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
      },
    }]);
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
          importers.push(path.relative(path.resolve('src'), full));
        }
      }
    };
    walk(path.resolve('src'));
    expect(importers.sort()).toEqual(['controllers/admin.controller.ts', 'controllers/analytics.controller.ts']);
  });
});
