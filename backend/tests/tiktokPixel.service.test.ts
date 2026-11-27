import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// ---------------------------------------------------------------------------
// TikTok Pixel — settings, server-authoritative conversions, diagnostics.
//
// DB-free: the settings store, the audit helper, the cache, the scoped
// transaction and the diagnostics blob are replaced with in-memory fakes, so
// every rule below is exercised through the real service code.
// ---------------------------------------------------------------------------

type Row = Record<string, any>;

const store = vi.hoisted(() => ({
  /** Platform settings rows keyed by setting key. */
  settings: {} as Record<string, { value: unknown } | null>,
  upserts: [] as Array<{ adminId: number; key: string; value: unknown; category: string }>,
  audits: [] as Array<{ actorId: number; action: string; entityType: string; entityId: number | null; metadata: any }>,
  cacheDeletes: [] as string[],
  contexts: [] as Row[],
  user: null as Row | null,
  consent: null as Row | null,
  orders: [] as Row[],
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
  getSetting: vi.fn(async (key: string) => store.settings[key] ?? null),
  upsertSetting: vi.fn(async (adminId: number, key: string, value: unknown, category: string) => {
    store.upserts.push({ adminId, key, value, category });
    store.settings[key] = { value };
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
  const eventOf = (metadata: unknown): string | null =>
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? ((metadata as Row).event ?? null)
      : null;
  const tx = {
    user: { findUnique: async () => { store.calls.push('user.findUnique'); return store.user; } },
    consentRecord: {
      // `store.consent` is the account's tiktok-measurement record;
      // `store.otherConsents` are its records of every other type.
      findFirst: async ({ where }: Row) => {
        store.calls.push('consent.findFirst');
        store.consentQueries.push(where);
        if (where.consent_type === 'tiktok_measurement') return store.consent;
        return store.otherConsents.find((row) => row.consent_type === where.consent_type) ?? null;
      },
    },
    $executeRaw: async () => { store.calls.push('advisory_lock'); fail('lock'); return 1; },
    order: {
      findMany: async (args: Row) => {
        const { where } = args;
        store.calls.push('order.findMany');
        store.orderQueries.push(args);
        if (store.leakyOrderQuery) return page(store.orders, args);
        const matches = store.orders.filter((o) => {
          if (o.customer_id !== where.customer_id) return false;
          if (o.is_demo !== where.is_demo) return false;
          if ((o.cancelled_at ?? null) !== where.cancelled_at) return false;
          return where.OR.some((clause: Row) => {
            if (clause.created_at?.gte) return o.created_at >= clause.created_at.gte;
            if (clause.paid_at?.gte) return o.paid_at && o.paid_at >= clause.paid_at.gte && clause.status.in.includes(o.status);
            return false;
          });
        });
        return page(matches, args);
      },
    },
    platformSetting: {
      findUnique: async ({ where }: Row) => {
        store.calls.push('diag.findUnique');
        return store.settings[where.key] ? { key: where.key, value: store.settings[where.key]!.value } : null;
      },
      update: async ({ where, data }: Row) => {
        store.calls.push('diag.update');
        fail('diag.update');
        store.settings[where.key] = { value: data.value };
        return store.settings[where.key];
      },
      create: async ({ data }: Row) => {
        store.calls.push('diag.create');
        fail('diag.create');
        store.settings[data.key] = { value: data.value };
        return store.settings[data.key];
      },
    },
    auditLog: {
      findMany: async ({ where }: Row) => {
        store.calls.push('audit.findMany');
        return store.auditLog.filter((row) => row.action_type === where.action_type
          && (where.entity_type === undefined || row.entity_type === where.entity_type)
          && where.entity_id.in.includes(row.entity_id))
          .map((row) => ({ entity_type: row.entity_type, entity_id: row.entity_id, metadata: row.metadata }));
      },
      createMany: async ({ data }: Row) => {
        store.calls.push('audit.createMany');
        fail('audit.createMany');
        store.auditLog.push(...data);
        return { count: data.length };
      },
      count: async ({ where }: Row) => {
        store.calls.push('audit.count');
        return store.auditLog.filter((row) => {
          if (row.action_type !== where.action_type) return false;
          const wanted = where.metadata?.path?.[0] === 'event' ? where.metadata.equals : undefined;
          return wanted === undefined || eventOf(row.metadata) === wanted;
        }).length;
      },
      findFirst: async ({ where, orderBy }: Row) => {
        store.calls.push('audit.findFirst');
        const rows = store.auditLog.filter((row) => row.action_type === where.action_type);
        if (rows.length === 0) return null;
        return { created_at: rows[rows.length - 1].created_at ?? new Date() };
      },
    },
  };
  let current: Row | null = null;
  return {
    withFreshTenantContext: async (ctx: Row, callback: (client: typeof tx) => Promise<unknown>) => {
      store.contexts.push(ctx);
      const previous = current;
      current = ctx;
      // A real transaction rolls back on error: restore the audit log and settings.
      const auditSnapshot = [...store.auditLog];
      const settingsSnapshot = { ...store.settings };
      try {
        return await callback(tx);
      } catch (error) {
        store.auditLog = auditSnapshot;
        store.settings = settingsSnapshot;
        throw error;
      } finally {
        current = previous;
      }
    },
    withTenantContext: async (ctx: Row, callback: (client: typeof tx) => Promise<unknown>) => {
      store.contexts.push(ctx);
      return callback(tx);
    },
    getServiceContext: (serviceIdentity?: string) => ({ tenantId: null, userId: null, platformRole: null, tenantRole: null, serviceIdentity, requestId: undefined }),
    withTenantId: (data: Row) => (current?.tenantId != null ? { ...data, tenant_id: current.tenantId } : data),
  };
});

const service = await import('../src/services/tiktokPixel.service.js');

const PIXEL_ID = 'C1234567890ABCDEF0';
const NOW = new Date('2026-11-10T12:00:00.000Z');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);
const USER_ID = 42;

const ALL_ON = Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((key) => [key, true])) as Record<string, boolean>;
const ALL_OFF = Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((key) => [key, false])) as Record<string, boolean>;

function activeSettings(overrides: Partial<{ events: Record<string, boolean>; activatedHoursAgo: number; pixelId: string; testMode: boolean }> = {}) {
  const events = { ...ALL_ON, ...(overrides.events ?? {}) };
  const at = hoursAgo(overrides.activatedHoursAgo ?? 48).toISOString();
  const activatedAt = Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((key) => [key, events[key] ? at : null]));
  return {
    enabled: true,
    pixelId: overrides.pixelId ?? PIXEL_ID,
    testMode: overrides.testMode ?? false,
    consentRequired: true,
    events,
    activatedAt,
  };
}

function createdOrder(overrides: Row = {}): Row {
  return {
    id: 900, customer_id: USER_ID, status: 'PENDING', created_at: hoursAgo(1), paid_at: null,
    is_demo: false, cancelled_at: null, total_amount: '15000.50', currency: 'NGN', refunds: [], ...overrides,
  };
}
function paidOrder(overrides: Row = {}): Row {
  return createdOrder({ status: 'PAID', paid_at: hoursAgo(1), ...overrides });
}

// The default customer of this suite: account created 500 hours ago, allowed
// TikTok measurement 400 hours ago, and on this browser an hour after that.
/** The opt-in this browser holds for itself: this account said yes here, under the current notice. */
const DEVICE_CONSENT = { userId: USER_ID, grantedAt: hoursAgo(399).toISOString(), policyVersion: 1 };
/** The account's Consent Center record. */
const ACCOUNT_CONSENT = { id: 55, status: 'GRANTED', expires_at: null, version: 1, granted_at: hoursAgo(400) };

/** `claim()` presents the valid opt-in; `claim(x)` presents exactly `x` — including `undefined`. */
const claim = (...presented: [unknown?]) =>
  service.claimTikTokPixelConversions(USER_ID, { pixelId: PIXEL_ID, deviceConsent: presented.length ? presented[0] : DEVICE_CONSENT, now: NOW });

const setSettings = (value: unknown, key: string = service.TIKTOK_PIXEL_SETTING_KEY) => { store.settings[key] = { value }; };
const settingsRow = (key: string = service.TIKTOK_PIXEL_SETTING_KEY) => store.settings[key];

beforeEach(() => {
  store.settings = {};
  store.upserts = [];
  store.audits = [];
  store.cacheDeletes = [];
  store.contexts = [];
  store.user = { id: USER_ID, tenant_id: 1, created_at: hoursAgo(500), account_status: 'ACTIVE', role: { name: 'CUSTOMER' } };
  store.consent = { ...ACCOUNT_CONSENT };
  store.orders = [];
  store.auditLog = [];
  store.calls = [];
  store.orderQueries = [];
  store.consentQueries = [];
  store.otherConsents = [];
  store.leakyOrderQuery = false;
  store.failOn = null;
});

describe('eleven-event allowlist', () => {
  it('supports exactly the eleven documented events', () => {
    expect([...service.TIKTOK_PIXEL_EVENT_KEYS]).toEqual([
      'page_view', 'view_content', 'search', 'add_to_cart', 'remove_from_cart', 'initiate_checkout',
      'add_payment_info', 'place_order', 'complete_payment', 'contact', 'submit_form',
    ]);
    expect(service.TIKTOK_PIXEL_STANDARD_EVENTS).toEqual({
      page_view: 'PageView',
      view_content: 'ViewContent',
      search: 'Search',
      add_to_cart: 'AddToCart',
      remove_from_cart: 'RemoveFromCart',
      initiate_checkout: 'InitiateCheckout',
      add_payment_info: 'AddPaymentInfo',
      place_order: 'PlaceAnOrder',
      complete_payment: 'CompletePayment',
      contact: 'Contact',
      submit_form: 'SubmitForm',
    });
  });

  it('classifies events by who may release them', () => {
    expect([...service.TIKTOK_PIXEL_BROWSER_EVENT_KEYS].sort()).toEqual([
      'add_to_cart', 'add_payment_info', 'contact', 'initiate_checkout', 'page_view',
      'remove_from_cart', 'search', 'submit_form', 'view_content',
    ].sort());
    expect([...service.TIKTOK_PIXEL_SERVER_EVENT_KEYS].sort()).toEqual(['complete_payment', 'place_order']);
    for (const key of service.TIKTOK_PIXEL_EVENT_KEYS) {
      expect(service.TIKTOK_PIXEL_EVENT_SOURCE[key]).toBe(
        service.TIKTOK_PIXEL_SERVER_EVENT_KEYS.includes(key as never) ? 'server' : 'browser',
      );
    }
  });

  it('rejects a settings payload that tries to configure a twelfth event', () => {
    for (const extra of ['login', 'purchase', 'lead', 'booking', 'subscribe', 'subscription']) {
      const result = service.tiktokPixelSettingsInputSchema.safeParse({ enabled: true, pixelId: PIXEL_ID, testMode: false, events: { ...ALL_ON, [extra]: true } });
      expect(result.success, extra).toBe(false);
    }
  });

  it('drops unknown event keys found in stored settings', () => {
    const at = hoursAgo(1).toISOString();
    const normalized = service.normalizeTikTokPixelSettings({
      enabled: true,
      pixelId: PIXEL_ID,
      testMode: true,
      events: { ...ALL_ON, login: true, purchase: true },
      activatedAt: { ...Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((key) => [key, at])), login: at, purchase: at },
    });
    expect(Object.keys(normalized.events).sort()).toEqual([...service.TIKTOK_PIXEL_EVENT_KEYS].sort());
    expect(normalized.events).not.toHaveProperty('login');
    expect(normalized.events).not.toHaveProperty('purchase');
    expect(normalized.testMode).toBe(true);
  });

  it('locks consentRequired on: it can be neither unset nor switched off', () => {
    const normalized = service.normalizeTikTokPixelSettings({ enabled: true, pixelId: PIXEL_ID, consentRequired: false, events: ALL_ON, activatedAt: Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((k) => [k, hoursAgo(1).toISOString()])) });
    expect(normalized.consentRequired).toBe(true);
    const next = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_OFF }, NOW);
    expect(next.consentRequired).toBe(true);
    expect(service.tiktokPixelSettingsInputSchema.safeParse({ enabled: true, pixelId: PIXEL_ID, testMode: false, consentRequired: false, events: ALL_OFF }).success).toBe(false);
  });
});

describe('disabled by default', () => {
  it('is off, with no Pixel ID and every event off, when nothing is stored', async () => {
    const settings = await service.getTikTokPixelSettings();
    expect(settings).toEqual({
      enabled: false,
      pixelId: '',
      testMode: false,
      consentRequired: true,
      events: ALL_OFF,
      activatedAt: Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((key) => [key, null])),
    });
    expect(service.isTikTokPixelActive(settings)).toBe(false);
  });

  it('publishes only { enabled: false } while off — no Pixel ID leaves the server', async () => {
    expect(await service.getPublicTikTokPixelConfig()).toEqual({ enabled: false });
    setSettings({ enabled: false, pixelId: PIXEL_ID, testMode: false, events: ALL_ON, activatedAt: Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((k) => [k, hoursAgo(1).toISOString()])) });
    expect(await service.getPublicTikTokPixelConfig()).toEqual({ enabled: false });
  });

  it('releases nothing and reads no customer data while off', async () => {
    store.orders = [paidOrder()];
    const result = await claim();
    expect(result).toEqual({ status: 'disabled', consent: 'unknown', events: [] });
    expect(store.calls).toEqual([]);
  });

  it('ships no hardcoded Pixel ID in the integration surface', () => {
    const files = [
      'src/services/tiktokPixel.service.ts',
      '../frontend/src/lib/tiktokPixel/events.ts',
      '../frontend/src/lib/tiktokPixel/pixel.ts',
      '../frontend/src/lib/tiktokPixel/sync.ts',
      '../frontend/src/lib/tiktokPixel/consent.ts',
      '../frontend/src/components/marketing/TikTokPixel.tsx',
      '../frontend/src/components/admin/TikTokPixelAdminPanel.tsx',
    ];
    for (const file of files) {
      const source = fs.readFileSync(path.resolve(file), 'utf8');
      // Real Pixel IDs look like 'C1234567890ABCDEF0': a 'C'-led token containing digits.
      // Quoted verbatim, none may appear (event keys like 'CompletePayment' carry no digit).
      expect(source, file).not.toMatch(/['"`]C[A-Za-z0-9]*[0-9][A-Za-z0-9]*['"`]/);
    }
  });

  it.each([
    ['not an object', 'on'],
    ['an array', [true]],
    ['enabled without a Pixel ID', { enabled: true, testMode: false, events: ALL_ON }],
    ['an invalid Pixel ID', { enabled: true, pixelId: 'not a pixel', events: ALL_ON }],
    ['a script-like Pixel ID', { enabled: true, pixelId: "x');alert(1)//", events: ALL_ON }],
    ['a truthy but non-boolean switch', { enabled: 'true', pixelId: PIXEL_ID, events: ALL_ON }],
    ['an enabled event with no activation time', { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_ON }],
    ['an unparseable activation time', { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_ON, activatedAt: Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((k) => [k, 'yesterday'])) }],
  ])('fails closed for %s', (_label, raw) => {
    const settings = service.normalizeTikTokPixelSettings(raw);
    expect(service.isTikTokPixelActive(settings)).toBe(false);
    expect(service.toPublicTikTokPixelConfig(settings)).toEqual({ enabled: false });
  });
});

describe('admin settings validation and behaviour', () => {
  const input = (overrides: Row = {}) => ({ enabled: true, pixelId: PIXEL_ID, testMode: false, events: { ...ALL_OFF, complete_payment: true }, ...overrides });

  it.each(['', 'short', 'has spaces in it', 'x'.repeat(33), '<script>alert(1)</script>', '../../etc/passwd', "' OR '1'='1"])(
    'rejects the Pixel ID %j',
    (pixelId) => {
      expect(service.isValidTikTokPixelId(pixelId)).toBe(false);
      expect(() => service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input({ pixelId }), NOW))
        .toThrowError(expect.objectContaining({ statusCode: 400, code: pixelId.trim() === '' ? 'PIXEL_ID_REQUIRED' : 'INVALID_PIXEL_ID' }));
    },
  );

  it('refuses to enable the Pixel without a Pixel ID', () => {
    expect(() => service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input({ pixelId: '   ' }), NOW))
      .toThrowError(expect.objectContaining({ statusCode: 400, code: 'PIXEL_ID_REQUIRED' }));
  });

  it('rejects malformed payloads before they reach the service', () => {
    const bad = [
      {},
      { enabled: true },
      { enabled: 'yes', pixelId: PIXEL_ID, testMode: false, events: ALL_ON },
      { enabled: true, pixelId: 123456789012345, testMode: false, events: ALL_ON },
      { enabled: true, pixelId: PIXEL_ID, testMode: 'yes', events: ALL_ON },
      { enabled: true, pixelId: PIXEL_ID, testMode: false, events: { page_view: true } },
      { enabled: true, pixelId: PIXEL_ID, testMode: false, events: { ...ALL_ON, complete_payment: 'true' } },
      { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_ON, testEvents: true },
      { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_ON, consentRequired: false },
      { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_ON, activatedAt: { page_view: '2000-01-01T00:00:00.000Z' } },
      { enabled: true, pixelId: PIXEL_ID, testMode: false, events: ALL_ON, script: 'https://evil.example/x.js' },
    ];
    for (const body of bad) expect(service.tiktokPixelSettingsInputSchema.safeParse(body).success, JSON.stringify(body)).toBe(false);
    expect(service.tiktokPixelSettingsInputSchema.safeParse(input()).success).toBe(true);
    // testMode defaults to false when omitted.
    const parsed = service.tiktokPixelSettingsInputSchema.parse({ enabled: true, pixelId: PIXEL_ID, events: { ...ALL_OFF } });
    expect(parsed.testMode).toBe(false);
  });

  it('accepts a valid configuration, trims the ID and activates only the selected events', () => {
    const next = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input({ pixelId: ` ${PIXEL_ID} ` }), NOW);
    expect(next.enabled).toBe(true);
    expect(next.pixelId).toBe(PIXEL_ID);
    expect(next.events).toEqual({ ...ALL_OFF, complete_payment: true });
    expect(next.activatedAt.complete_payment).toBe(NOW.toISOString());
    expect(next.activatedAt.page_view).toBeNull();
    expect(service.isTikTokPixelActive(next)).toBe(true);
  });

  it('keeps an activation time while an event stays on, and starts a new one when it is switched on later', () => {
    const first = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input(), hoursAgo(10));
    const second = service.buildNextTikTokPixelSettings(first, input({ events: { ...ALL_OFF, complete_payment: true, page_view: true } }), NOW);
    expect(second.activatedAt.complete_payment).toBe(hoursAgo(10).toISOString());
    expect(second.activatedAt.page_view).toBe(NOW.toISOString());
  });

  it('clears activation when switched off, and re-activates from "now" when switched back on', () => {
    const on = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input(), hoursAgo(10));
    const off = service.buildNextTikTokPixelSettings(on, input({ enabled: false }), hoursAgo(5));
    expect(off.enabled).toBe(false);
    expect(off.activatedAt.complete_payment).toBeNull();
    expect(off.events.complete_payment).toBe(true); // the admin's selection is remembered
    expect(service.isTikTokPixelActive(off)).toBe(false);
    const again = service.buildNextTikTokPixelSettings(off, input(), NOW);
    expect(again.activatedAt.complete_payment).toBe(NOW.toISOString());
  });

  it('re-activates every event when the Pixel ID changes', () => {
    const on = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input(), hoursAgo(10));
    const moved = service.buildNextTikTokPixelSettings(on, input({ pixelId: 'D9876543210FEDCBA' }), NOW);
    expect(moved.activatedAt.complete_payment).toBe(NOW.toISOString());
  });

  it('is inactive when switched on with no event selected', () => {
    const next = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input({ events: ALL_OFF }), NOW);
    expect(next.enabled).toBe(true);
    expect(service.isTikTokPixelActive(next)).toBe(false);
    expect(service.toPublicTikTokPixelConfig(next)).toEqual({ enabled: false });
  });

  it('test mode survives a round trip and is published to browsers only while active', async () => {
    const next = service.buildNextTikTokPixelSettings(service.defaultTikTokPixelSettings(), input({ testMode: true }), NOW);
    expect(next.testMode).toBe(true);
    setSettings(next);
    expect(await service.getPublicTikTokPixelConfig()).toMatchObject({ enabled: true, testMode: true });
    const off = service.buildNextTikTokPixelSettings(next, input({ enabled: false, testMode: true }), NOW);
    setSettings(off);
    expect(await service.getPublicTikTokPixelConfig()).toEqual({ enabled: false });
  });

  it('stores under the dedicated key, records a before/after admin audit and drops the cached public config', async () => {
    const view = await service.updateTikTokPixelSettings(7, input());
    expect(store.upserts).toHaveLength(1);
    expect(store.upserts[0]).toMatchObject({ adminId: 7, key: 'tiktok_pixel', category: 'marketing' });
    expect(store.audits).toHaveLength(1);
    expect(store.audits[0]).toMatchObject({ actorId: 7, action: 'tiktok_pixel_settings_update', entityType: 'platform_setting' });
    expect(store.audits[0].metadata.newValue).toMatchObject({ enabled: true, pixelId: PIXEL_ID });
    expect(store.cacheDeletes).toHaveLength(1);
    expect(view.active).toBe(true);
    expect(await service.getPublicTikTokPixelConfig()).toEqual(
      { enabled: true, pixelId: PIXEL_ID, events: { ...ALL_OFF, complete_payment: true }, testMode: false, consentVersion: 1 },
    );
  });

  it('writes nothing when validation fails', async () => {
    await expect(service.updateTikTokPixelSettings(7, input({ pixelId: 'nope' }))).rejects.toMatchObject({ code: 'INVALID_PIXEL_ID' });
    expect(store.upserts).toHaveLength(0);
    expect(store.audits).toHaveLength(0);
  });
});

describe('consent', () => {
  beforeEach(() => { setSettings(activeSettings()); });

  it('releases nothing without a tiktok-measurement consent record on the account', async () => {
    store.consent = null;
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
    expect(store.auditLog).toHaveLength(0);
    // Stops before any order is read.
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

  it('uses a consent type of its own — not marketing, not advertising_measurement', () => {
    expect(service.TIKTOK_PIXEL_CONSENT_TYPE).toBe('tiktok_measurement');
    const source = fs.readFileSync(path.resolve('src/services/tiktokPixel.service.ts'), 'utf8');
    expect(source).toContain('where: { user_id: userId, consent_type: TIKTOK_PIXEL_CONSENT_TYPE }');
    expect(source).not.toMatch(/consent_type:\s*'marketing'/);
    expect(source).not.toMatch(/consent_type:\s*'advertising_measurement'/);
  });

  it('a marketing-messages or advertising-measurement opt-in is not consent to TikTok measurement', async () => {
    store.consent = null;
    store.otherConsents = [
      ...['marketing', 'email', 'sms', 'push', 'whatsapp', 'cookie', 'data_sharing', 'ai_personalization', 'advertising_measurement']
        .map((consent_type, index) => ({ id: 60 + index, consent_type, status: 'GRANTED', expires_at: null, version: 1, granted_at: hoursAgo(400) })),
    ];
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
    expect(store.auditLog).toHaveLength(0);
    expect(store.consentQueries).toEqual([{ user_id: USER_ID, consent_type: 'tiktok_measurement' }]);
  });

  it('releases once consent is granted, and withholds again after withdrawal', async () => {
    store.orders = [paidOrder()];
    expect((await claim()).events.map((e) => e.event)).toEqual(['place_order', 'complete_payment']);
    store.orders.push(createdOrder({ id: 901, status: 'PAID', paid_at: hoursAgo(1) }));
    store.consent = { ...ACCOUNT_CONSENT, status: 'REVOKED' };
    expect((await claim()).events).toEqual([]);
  });

  describe('consent notice version', () => {
    it('is published to browsers so that a device knows which notice a consent must be under', () => {
      expect(service.TIKTOK_PIXEL_CONSENT_POLICY_VERSION).toBe(1);
      expect(service.toPublicTikTokPixelConfig(service.normalizeTikTokPixelSettings(activeSettings())))
        .toMatchObject({ enabled: true, consentVersion: service.TIKTOK_PIXEL_CONSENT_POLICY_VERSION });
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
  });

  describe('account-level consent does not authorise a browser that has not opted in', () => {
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
      expect(store.calls).toEqual([]);
    });

    it.each(refusals)('judges "%s" the same way in isolation', (_label, deviceConsent) => {
      expect(service.isValidDeviceConsent(deviceConsent, USER_ID, NOW)).toBe(false);
    });

    it('accepts this account\'s own opt-in under the current notice, allowing for a small clock difference', () => {
      expect(service.isValidDeviceConsent(DEVICE_CONSENT, USER_ID, NOW)).toBe(true);
      expect(service.isValidDeviceConsent({ ...DEVICE_CONSENT, grantedAt: new Date(NOW.getTime() + 60_000).toISOString() }, USER_ID, NOW)).toBe(true);
    });

    it('the opt-in has a strict shape of its own', () => {
      const parse = (value: unknown) => service.tiktokPixelDeviceConsentSchema.safeParse(value).success;
      expect(parse(DEVICE_CONSENT)).toBe(true);
      expect(parse({ ...DEVICE_CONSENT, policyVersion: 0 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, policyVersion: 1.5 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, policyVersion: 100_001 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, userId: 0 })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, userId: '7' })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, grantedAt: '2026-11-10' })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, grantedAt: '2026-11-10T10:00:00+01:00' })).toBe(false);
      expect(parse({ ...DEVICE_CONSENT, extra: 1 })).toBe(false);
    });

    it('a second device that has not opted in gets nothing, and the conversion stays available to one that has', async () => {
      store.orders = [paidOrder()];
      expect((await claim(undefined)).events).toEqual([]);
      expect(store.auditLog).toHaveLength(0);
      expect((await claim(DEVICE_CONSENT)).events.map((event) => event.event)).toEqual(['place_order', 'complete_payment']);
      expect((await claim(DEVICE_CONSENT)).events).toEqual([]);
    });
  });

  it('records, with each release, the two consents it relied on', async () => {
    store.orders = [paidOrder()];
    await claim();
    const payment = store.auditLog.find((row) => row.metadata.event === 'complete_payment');
    expect(payment.metadata.consent).toEqual({
      type: 'tiktok_measurement',
      policyVersion: 1,
      account: { recordId: 55, version: 1, grantedAt: ACCOUNT_CONSENT.granted_at.toISOString() },
      device: { grantedAt: DEVICE_CONSENT.grantedAt, policyVersion: 1 },
      effectiveFrom: DEVICE_CONSENT.grantedAt,
    });
  });
});

describe('events are released only after the business operation has succeeded', () => {
  beforeEach(() => { setSettings(activeSettings()); });

  it('PlaceAnOrder — once the order is stored (any payment state), with value and currency', async () => {
    store.orders = [createdOrder({ status: 'PENDING' })];
    const { events } = await claim();
    expect(events).toEqual([
      { event: 'place_order', eventId: service.conversionEventId('place_order', 900), value: 15000.5, currency: 'NGN' },
    ]);
  });

  it('PlaceAnOrder — never for a demo order or a cancelled order', async () => {
    store.orders = [createdOrder({ id: 901, is_demo: true }), createdOrder({ id: 902, cancelled_at: hoursAgo(0.5) })];
    expect((await claim()).events).toEqual([]);
  });

  it('CompletePayment — once the order is marked paid, with value and currency only', async () => {
    store.orders = [paidOrder()];
    const { events } = await claim();
    expect(events).toEqual([
      { event: 'place_order', eventId: service.conversionEventId('place_order', 900), value: 15000.5, currency: 'NGN' },
      { event: 'complete_payment', eventId: service.conversionEventId('complete_payment', 900), value: 15000.5, currency: 'NGN' },
    ]);
    const release = store.auditLog.find((row) => row.metadata.event === 'complete_payment');
    expect(Object.keys(release.metadata).sort()).toEqual(['consent', 'currency', 'event', 'eventId', 'pixelId', 'tiktokEvent', 'value']);
  });

  it('never replays history: records from before activation or past the maximum age are ignored', async () => {
    setSettings(activeSettings({ activatedHoursAgo: 2 }));
    store.orders = [paidOrder({ id: 1, created_at: hoursAgo(3), paid_at: hoursAgo(3) }), paidOrder({ id: 2, created_at: hoursAgo(1), paid_at: hoursAgo(1) })];
    expect((await claim()).events.map((event) => event.eventId)).toEqual([
      service.conversionEventId('place_order', 2),
      service.conversionEventId('complete_payment', 2),
    ]);

    setSettings(activeSettings({ activatedHoursAgo: 1000 }));
    store.auditLog = [];
    store.orders = [paidOrder({ id: 3, created_at: hoursAgo(service.TIKTOK_PIXEL_CONVERSION_MAX_AGE_HOURS + 1), paid_at: hoursAgo(service.TIKTOK_PIXEL_CONVERSION_MAX_AGE_HOURS + 1) })];
    expect((await claim()).events).toEqual([]);
  });

  it('refuses to release to a Pixel that is no longer the configured one', async () => {
    store.orders = [paidOrder()];
    const result = await service.claimTikTokPixelConversions(USER_ID, { pixelId: 'D9876543210FEDCBA', now: NOW });
    expect(result).toEqual({ status: 'pixel_mismatch', consent: 'unknown', events: [] });
    expect(store.auditLog).toHaveLength(0);
  });

  it('reads only the caller\'s own records, under the caller\'s own tenant', async () => {
    store.orders = [paidOrder(), paidOrder({ id: 901, customer_id: 9999 })];
    const { events } = await claim();
    expect(events.map((event) => event.eventId).sort()).toEqual([
      service.conversionEventId('complete_payment', 900),
      service.conversionEventId('place_order', 900),
    ].sort());
    const scoped = store.contexts.find((ctx) => ctx.userId === USER_ID);
    expect(scoped).toMatchObject({ tenantId: 1, userId: USER_ID, platformRole: null, serviceIdentity: 'tiktokPixel.service' });
  });

  it('respects the per-event switches', async () => {
    setSettings(activeSettings({ events: { ...ALL_OFF, complete_payment: true } }));
    // Rebuild activation map so only complete_payment is active.
    const settings = activeSettings({ events: { ...ALL_OFF, complete_payment: true } });
    setSettings(settings);
    store.orders = [createdOrder({ id: 900, status: 'PENDING' }), paidOrder({ id: 902, created_at: hoursAgo(1), paid_at: hoursAgo(1) })];
    const { events } = await claim();
    expect(events.map((event) => event.event)).toEqual(['complete_payment']);
    // A switched-off server event's records contribute nothing.
    expect(events.map((event) => event.event)).not.toContain('place_order');
  });
});

describe('no CompletePayment without a server-verified payment', () => {
  beforeEach(() => { setSettings(activeSettings()); });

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

  it.each(unpaid)('does not release CompletePayment for %s', async (_label, overrides) => {
    store.orders = [paidOrder(overrides)];
    expect((await claim()).events.map((e) => e.event)).not.toContain('complete_payment');
    expect(store.auditLog.filter((row) => row.metadata.event === 'complete_payment')).toHaveLength(0);
  });

  it.each(unpaid)('still refuses %s even if the database query returned it', async (_label, overrides) => {
    store.leakyOrderQuery = true;
    store.orders = [paidOrder(overrides)];
    expect((await claim()).events.map((e) => e.event)).not.toContain('complete_payment');
    expect(service.isVerifiedPaidOrder(paidOrder(overrides) as any)).toBe(false);
  });

  it('asks the database only for orders that were never cancelled and either just created or paid', async () => {
    store.orders = [paidOrder()];
    await claim();
    const { where } = store.orderQueries[0];
    expect(where).toMatchObject({ customer_id: USER_ID, is_demo: false, cancelled_at: null });
    expect(where.OR).toHaveLength(2);
    expect(where.OR[0]).toEqual({ created_at: { gte: expect.any(Date) } });
    expect(where.OR[1]).toEqual({ paid_at: { gte: expect.any(Date) }, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } });
  });

  it('still reports a purchase whose only refund request was rejected', async () => {
    store.orders = [paidOrder({ refunds: [{ status: 'REJECTED' }] })];
    expect((await claim()).events.map((event) => event.event)).toEqual(['place_order', 'complete_payment']);
    expect([...service.TIKTOK_PIXEL_NON_BLOCKING_REFUND_STATUSES]).toEqual(['REJECTED']);
  });

  it('a payment refunded before consent is never released, but the sale is released once the refund is turned down', async () => {
    store.orders = [paidOrder()]; // id 900
    // The refund lands before the customer opens a consenting browser.
    store.orders[0].status = 'REFUNDED';
    expect((await claim()).events.map((e) => e.event)).toEqual(['place_order']);
    // A fresh order under an open refund: the order row still exists and was not
    // cancelled, so PlaceAnOrder is reported; CompletePayment is not.
    store.orders = [paidOrder({ id: 901, refunds: [{ status: 'PENDING' }] })];
    expect((await claim()).events.map((e) => e.event)).toEqual(['place_order']);
    // If the refund is turned down, the sale stands: CompletePayment is released once.
    store.orders[0].refunds = [{ status: 'REJECTED' }];
    expect((await claim()).events.map((event) => event.event)).toEqual(['complete_payment']);
    expect((await claim()).events).toEqual([]);
  });

  describe('every order status the database can hold', () => {
    const schema = fs.readFileSync(path.resolve('prisma/domains/01_identity_orders_escrow_wallet.prisma'), 'utf8');
    const enumValues = (name: string, source: string): string[] => {
      const block = source.match(new RegExp(`enum ${name} \\{([^}]*)\\}`));
      if (!block) throw new Error(`enum ${name} not found`);
      return block[1].split('\n').map((line) => line.replace(/\/\/.*$/, '').trim()).filter(Boolean);
    };
    const statuses = enumValues('OrderStatus', schema);
    const paid = [...service.TIKTOK_PIXEL_PAID_ORDER_STATUSES] as string[];
    const notPaid = statuses.filter((status) => !paid.includes(status));

    it('is classified: a new status added to the schema must be placed deliberately', () => {
      expect(statuses).toEqual(['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED']);
      expect(notPaid).toEqual(['PENDING', 'CANCELLED', 'REFUNDED']);
    });

    it.each(paid)('reports a %s order that has a recorded payment time as paid', async (status) => {
      store.orders = [paidOrder({ status })];
      expect((await claim()).events.map((event) => event.event)).toEqual(['place_order', 'complete_payment']);
    });
  });

  describe('value, currency and order reference come from the stored order', () => {
    it('reports the stored total and currency of exactly the order that was paid', async () => {
      store.orders = [
        paidOrder({ id: 910, total_amount: '7500.00', currency: 'NGN', created_at: hoursAgo(2), paid_at: hoursAgo(2) }),
        paidOrder({ id: 911, total_amount: '19.99', currency: 'USD', created_at: hoursAgo(1), paid_at: hoursAgo(1) }),
      ];
      const { events } = await claim();
      expect(events).toEqual([
        { event: 'place_order', eventId: service.conversionEventId('place_order', 910), value: 7500, currency: 'NGN' },
        { event: 'complete_payment', eventId: service.conversionEventId('complete_payment', 910), value: 7500, currency: 'NGN' },
        { event: 'place_order', eventId: service.conversionEventId('place_order', 911), value: 19.99, currency: 'USD' },
        { event: 'complete_payment', eventId: service.conversionEventId('complete_payment', 911), value: 19.99, currency: 'USD' },
      ]);
      const ledger = store.auditLog.map((row) => [row.entity_id, row.metadata.event, row.metadata.value, row.metadata.currency]);
      expect(ledger).toEqual([
        [910, 'place_order', 7500, 'NGN'],
        [910, 'complete_payment', 7500, 'NGN'],
        [911, 'place_order', 19.99, 'USD'],
        [911, 'complete_payment', 19.99, 'USD'],
      ]);
    });

    it('cannot be influenced by the caller: the only inputs are the Pixel ID and the device opt-in', async () => {
      store.orders = [paidOrder({ id: 920, total_amount: '100.00', currency: 'NGN' })];
      const tampered = await service.claimTikTokPixelConversions(USER_ID, {
        pixelId: PIXEL_ID,
        deviceConsent: DEVICE_CONSENT,
        now: NOW,
        ...({ value: 999999, currency: 'USD', orderId: 1, events: [{ event: 'complete_payment', value: 1 }] } as object),
      });
      expect(tampered.events).toEqual([
        { event: 'place_order', eventId: service.conversionEventId('place_order', 920), value: 100, currency: 'NGN' },
        { event: 'complete_payment', eventId: service.conversionEventId('complete_payment', 920), value: 100, currency: 'NGN' },
      ]);
    });

    it('the event id is derived from the order and the event, so the same order and event always carry the same id', () => {
      expect(service.conversionEventId('complete_payment', 920)).toBe(service.conversionEventId('complete_payment', 920));
      expect(service.conversionEventId('complete_payment', 920)).not.toBe(service.conversionEventId('complete_payment', 921));
      expect(service.conversionEventId('place_order', 920)).not.toBe(service.conversionEventId('complete_payment', 920));
    });
  });

  it('releases CompletePayment when a pending order is later marked paid by the payment layer', async () => {
    store.orders = [paidOrder({ status: 'PENDING', paid_at: null })];
    const first = await claim();
    expect(first.events.map((event) => event.event)).toEqual(['place_order']);
    store.orders[0].status = 'PAID';
    store.orders[0].paid_at = hoursAgo(0);
    const second = await claim();
    expect(second.events.map((event) => event.event)).toEqual(['complete_payment']);
  });

  it.each([
    [{ total_amount: 'not-a-number', currency: 'NGN' }],
    [{ total_amount: -5, currency: 'NGN' }],
    [{ total_amount: 100, currency: 'NAIRA' }],
    [{ total_amount: 100, currency: '' }],
  ])('skips a purchase whose value or currency is not reportable: %j', async (overrides) => {
    expect(service.purchasePayload(overrides as any)).toBeNull();
  });

  it('normalises value to two decimals and currency to upper case', () => {
    expect(service.purchasePayload({ total_amount: '1999.999', currency: 'usd' })).toEqual({ value: 2000, currency: 'USD' });
    expect(service.purchasePayload({ total_amount: 0, currency: 'NGN' })).toEqual({ value: 0, currency: 'NGN' });
  });
});

describe('an unusable payload is never released and never consumed (independent review remediation)', () => {
  // The browser refuses any server-released event without a value and a
  // currency, so recording such an event as released would burn it: it would
  // never be sent, and could never be claimed again. Both events must behave
  // the same way: nothing is released and nothing is recorded, so a later
  // claim can still deliver the event once the data is usable.
  beforeEach(() => {
    setSettings(activeSettings());
    store.consent = { ...ACCOUNT_CONSENT };
  });

  it.each([
    ['an unparseable amount', { total_amount: 'not-a-number' }],
    ['an infinite amount', { total_amount: 'Infinity' }],
    ['a negative amount', { total_amount: -5 }],
    ['a missing currency', { currency: '' }],
    ['a malformed currency', { currency: 'NAIRA' }],
    ['a lowercase-but-too-long currency', { currency: 'NGNAIRA' }],
  ])('releases neither event for an order with %s, and ledgers nothing', async (_label, overrides) => {
    store.orders = [paidOrder({ id: 950, ...overrides })];
    const result = await claim();
    expect(result.events).toEqual([]);
    expect(store.auditLog).toEqual([]);
    // The order stays eligible: once the data is usable the same claim path releases it.
    store.orders[0] = paidOrder({ id: 950, total_amount: '1250.00', currency: 'NGN' });
    const retry = await claim();
    expect(retry.events.map((event) => event.event)).toEqual(['place_order', 'complete_payment']);
    expect(store.auditLog).toHaveLength(2);
  });

  it('releases place_order again after a payload-less attempt recorded nothing', async () => {
    // An unpaid order (only place_order is eligible) whose amount is unusable:
    // the event must stay eligible instead of being silently consumed.
    store.orders = [createdOrder({ id: 951, status: 'PENDING', paid_at: null, total_amount: 'not-a-number' })];
    const first = await claim();
    expect(first.events).toEqual([]);
    expect(store.auditLog).toEqual([]);

    store.orders[0].total_amount = '875.25';
    const second = await claim();
    expect(second.events.map((event) => event.event)).toEqual(['place_order']);
    expect(second.events[0]).toMatchObject({ value: 875.25, currency: 'NGN' });
    expect(store.auditLog).toHaveLength(1);
  });

  it('verifiedPlaceOrders counts only genuinely released orders', async () => {
    store.orders = [paidOrder({ id: 952, total_amount: 'not-a-number' })];
    await claim();
    const view = await service.getTikTokPixelDiagnosticView();
    expect(view.verifiedPlaceOrders).toBe(0);
    expect(view.verifiedCompletePayments).toBe(0);
    expect(view.verifiedReleases).toBe(0);

    store.orders[0].total_amount = '2000.00';
    await claim();
    const after = await service.getTikTokPixelDiagnosticView();
    expect(after.verifiedPlaceOrders).toBe(1);
    expect(after.verifiedCompletePayments).toBe(1);
    expect(after.verifiedReleases).toBe(2);
  });
});

describe('duplicate-event prevention', () => {
  beforeEach(() => {
    setSettings(activeSettings());
    store.orders = [paidOrder()];
  });

  it('releases each conversion exactly once', async () => {
    expect((await claim()).events).toHaveLength(2);
    expect((await claim()).events).toEqual([]);
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toHaveLength(2);
  });

  it('place_order and complete_payment are independent conversions for the same order', async () => {
    // Releasing one does not release the other or deduplicate against it.
    store.auditLog = [{
      action_type: service.TIKTOK_PIXEL_RELEASE_AUDIT_ACTION,
      entity_type: 'order',
      entity_id: 900,
      metadata: { event: 'place_order', tiktokEvent: 'PlaceAnOrder', eventId: service.conversionEventId('place_order', 900) },
    }];
    const { events } = await claim();
    expect(events.map((event) => event.event)).toEqual(['complete_payment']);
  });

  it('a place_order release does not block a later complete_payment after payment verification', async () => {
    store.orders = [createdOrder({ status: 'PENDING', paid_at: null })];
    expect((await claim()).events.map((e) => e.event)).toEqual(['place_order']);
    store.orders[0].status = 'PAID';
    store.orders[0].paid_at = hoursAgo(0);
    expect((await claim()).events.map((e) => e.event)).toEqual(['complete_payment']);
    expect((await claim()).events).toEqual([]);
  });

  it('is unaffected by payment retries and webhook replays on the same order', async () => {
    expect((await claim()).events).toHaveLength(2);
    store.orders[0].paid_at = hoursAgo(0);
    expect((await claim()).events).toEqual([]);
    store.orders[0].status = 'PROCESSING';
    expect((await claim()).events).toEqual([]);
    store.orders[0].status = 'DELIVERED';
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toHaveLength(2);
  });

  it('gives a second device or tab nothing once the first has been served', async () => {
    const [first, second] = [await claim(), await claim()];
    expect(first.events).toHaveLength(2);
    expect(second.events).toHaveLength(0);
  });

  it('takes the per-user lock before reading records or the release ledger', async () => {
    await claim();
    const lock = store.calls.indexOf('advisory_lock');
    expect(lock).toBeGreaterThan(-1);
    for (const step of ['order.findMany', 'audit.findMany', 'audit.createMany']) {
      expect(store.calls.indexOf(step), step).toBeGreaterThan(lock);
    }
  });

  it('uses a stable, opaque event id that does not expose the record id', () => {
    const id = service.conversionEventId('complete_payment', 900);
    expect(id).toBe(service.conversionEventId('complete_payment', 900));
    expect(id).toMatch(/^wmpc\.complete_payment\.[0-9a-f]{32}$/);
    expect(id).not.toContain('900');
    expect(id).not.toBe(service.conversionEventId('complete_payment', 901));
    expect(service.conversionEventId('place_order', 900)).not.toBe(id);
  });

  it('releases a new order separately while keeping the earlier one released', async () => {
    await claim();
    store.orders.push(paidOrder({ id: 901, total_amount: '250.00', currency: 'USD' }));
    const { events } = await claim();
    expect(events).toEqual([
      { event: 'place_order', eventId: service.conversionEventId('place_order', 901), value: 250, currency: 'USD' },
      { event: 'complete_payment', eventId: service.conversionEventId('complete_payment', 901), value: 250, currency: 'USD' },
    ]);
  });

  it('caps how many events one request can release', async () => {
    store.orders = Array.from({ length: 30 }, (_, index) => paidOrder({ id: 1000 + index }));
    const { events } = await claim();
    expect(events).toHaveLength(service.TIKTOK_PIXEL_MAX_EVENTS_PER_CLAIM);
  });

  it('hands the rest to the next request: 30 paid orders are each released once, oldest first', async () => {
    store.orders = Array.from({ length: 30 }, (_, index) => paidOrder({ id: 1000 + index }));
    const expected = store.orders.flatMap((order) => [
      service.conversionEventId('place_order', order.id),
      service.conversionEventId('complete_payment', order.id),
    ]);
    const first = (await claim()).events.map((event) => event.eventId);
    const second = (await claim()).events.map((event) => event.eventId);
    const third = (await claim()).events.map((event) => event.eventId);
    const fourth = await claim();

    expect(first).toEqual(expected.slice(0, 20));
    expect(second).toEqual(expected.slice(20, 40));
    expect(third).toEqual(expected.slice(40));
    expect(fourth.events).toEqual([]);
    expect(new Set([...first, ...second, ...third]).size).toBe(60);
    expect(store.auditLog).toHaveLength(60);
  });

  it('still reaches the newest conversion of a very busy account', async () => {
    const total = service.TIKTOK_PIXEL_SCAN_LIMIT + 50;
    store.orders = Array.from({ length: total }, (_, index) => paidOrder({ id: 6000 + index }));
    // All but the newest order already released (both events each).
    store.auditLog = store.orders.slice(0, total - 1).flatMap((order) => [
      { action_type: service.TIKTOK_PIXEL_RELEASE_AUDIT_ACTION, entity_type: 'order', entity_id: order.id, metadata: { event: 'place_order' } },
      { action_type: service.TIKTOK_PIXEL_RELEASE_AUDIT_ACTION, entity_type: 'order', entity_id: order.id, metadata: { event: 'complete_payment' } },
    ]);
    const { events } = await claim();
    expect(events.map((event) => event.event)).toEqual(['place_order', 'complete_payment']);
    expect(events.map((event) => event.eventId)).toEqual([
      service.conversionEventId('place_order', 6000 + total - 1),
      service.conversionEventId('complete_payment', 6000 + total - 1),
    ]);
  });

  it('records each release in the audit log with only what was disclosed', async () => {
    await claim();
    expect(store.auditLog).toHaveLength(2);
    const payment = store.auditLog.find((row) => row.metadata.event === 'complete_payment');
    expect(payment).toMatchObject({
      tenant_id: 1,
      user_id: USER_ID,
      role: 'CUSTOMER',
      action_type: 'tiktok_pixel_conversion_released',
      entity_type: 'order',
      entity_id: 900,
    });
    expect(payment.metadata.tiktokEvent).toBe('CompletePayment');
    expect(payment.metadata.pixelId).toBe(PIXEL_ID);
    // No personal data: no name, email, phone, address or payment reference.
    expect(JSON.stringify(store.auditLog)).not.toMatch(/email|phone|address|password|card|reference|name"/i);
  });

  it('counts a fully-duplicate claim as a duplicate prevented', async () => {
    await claim();
    expect((await service.getTikTokPixelDiagnostics()).duplicatesPrevented).toBe(0);
    await claim();
    expect((await service.getTikTokPixelDiagnostics()).duplicatesPrevented).toBe(1);
  });
});

describe('diagnostics', () => {
  beforeEach(() => { setSettings(activeSettings()); });

  it('starts empty when nothing has happened', async () => {
    expect(await service.getTikTokPixelDiagnostics()).toEqual({
      attempted: Object.fromEntries(service.TIKTOK_PIXEL_EVENT_KEYS.map((key) => [key, 0])),
      failed: 0,
      blockedByConsent: 0,
      duplicatesPrevented: 0,
      lastEventAt: null,
      lastError: null,
      lastErrorAt: null,
      updatedAt: null,
    });
  });

  it('clamps a malformed or hostile stored blob into shape', () => {
    const normalized = service.normalizeTikTokPixelDiagnostics({
      attempted: { page_view: 5, injected: 99, complete_payment: -3, search: 'abc' },
      failed: 'NaN',
      duplicatesPrevented: 7,
      lastError: 'x'.repeat(500),
      lastEventAt: 'yesterday',
      updatedAt: '2026-11-10T00:00:00.000Z',
    });
    expect(normalized.attempted.page_view).toBe(5);
    expect(normalized.attempted).not.toHaveProperty('injected');
    expect(normalized.attempted.complete_payment).toBe(0);
    expect(normalized.attempted.search).toBe(0);
    expect(normalized.failed).toBe(0);
    expect(normalized.duplicatesPrevented).toBe(7);
    expect(normalized.lastError).toHaveLength(200);
    expect(normalized.lastEventAt).toBeNull();
    expect(normalized.updatedAt).toBe('2026-11-10T00:00:00.000Z');
  });

  it('merges a browser report and ignores a meaningless one', async () => {
    await service.reportTikTokPixelDiagnostics({ attempted: { page_view: 3, search: 1 }, failed: 1, blockedByConsent: 2 });
    await service.reportTikTokPixelDiagnostics({ attempted: { page_view: 2 } });
    await service.reportTikTokPixelDiagnostics({}); // nothing to record
    const diagnostics = await service.getTikTokPixelDiagnostics();
    expect(diagnostics.attempted.page_view).toBe(5);
    expect(diagnostics.attempted.search).toBe(1);
    expect(diagnostics.failed).toBe(1);
    expect(diagnostics.blockedByConsent).toBe(2);
    expect(diagnostics.lastEventAt).not.toBeNull();
  });

  it('rejects an invalid browser report at the schema boundary', () => {
    expect(service.tiktokPixelDiagnosticsReportSchema.safeParse({ attempted: { login: 1 } }).success).toBe(false);
    expect(service.tiktokPixelDiagnosticsReportSchema.safeParse({ attempted: { page_view: -1 } }).success).toBe(false);
    expect(service.tiktokPixelDiagnosticsReportSchema.safeParse({ attempted: { page_view: 10001 } }).success).toBe(false);
    expect(service.tiktokPixelDiagnosticsReportSchema.safeParse({ lastError: 'x'.repeat(201) }).success).toBe(false);
    expect(service.tiktokPixelDiagnosticsReportSchema.safeParse({ attempted: { page_view: 4 }, failed: 0 }).success).toBe(true);
  });

  it('counts server-released attempts', async () => {
    store.orders = [paidOrder()];
    await claim();
    const diagnostics = await service.getTikTokPixelDiagnostics();
    expect(diagnostics.attempted.place_order).toBe(1);
    expect(diagnostics.attempted.complete_payment).toBe(1);
    expect(diagnostics.lastEventAt).not.toBeNull();
  });

  it('the diagnostic view distinguishes browser-reported from server-verified, and never claims TikTok confirmation', async () => {
    setSettings(activeSettings({ testMode: true }));
    store.orders = [paidOrder()];
    await claim();
    await service.reportTikTokPixelDiagnostics({ attempted: { page_view: 10 }, failed: 2 });
    const view = await service.getTikTokPixelDiagnosticView();
    expect(view.health).toBe('active');
    expect(view.testMode).toBe(true);
    expect(view.testModeNotice).toMatch(/Test Events/);
    expect(view.attempted.page_view).toBe(10);
    expect(view.failed).toBe(2);
    expect(view.verifiedPlaceOrders).toBe(1);
    expect(view.verifiedCompletePayments).toBe(1);
    expect(view.verifiedReleases).toBe(2);
    expect(view.tiktokConfirmsReceipt).toBe(false);
    expect(view.deliveryConfirmation).toMatch(/TikTok Events Manager/);
    expect(view.consentRequired).toBe(true);
  });

  it('reports disabled and incomplete health honestly', async () => {
    setSettings(null);
    let view = await service.getTikTokPixelDiagnosticView();
    expect(view.health).toBe('disabled');
    expect(view.active).toBe(false);

    setSettings(activeSettings({ events: ALL_OFF }));
    view = await service.getTikTokPixelDiagnosticView();
    expect(view.health).toBe('incomplete');
  });

  it('flags degraded when the last reported error is newer than the last attempt', async () => {
    await service.reportTikTokPixelDiagnostics({ lastError: 'script blocked by content blocker' });
    const view = await service.getTikTokPixelDiagnosticView();
    expect(view.health).toBe('degraded');
    expect(view.lastError).toBe('script blocked by content blocker');
  });
});

describe('a tracking failure cannot affect core operations', () => {
  beforeEach(() => {
    setSettings(activeSettings());
    store.orders = [paidOrder()];
  });

  it('releases nothing and records nothing when the release cannot be recorded', async () => {
    store.failOn = 'audit.createMany';
    await expect(claim()).rejects.toThrow('simulated failure');
    expect(store.auditLog).toHaveLength(0);
    expect(store.orders[0]).toMatchObject({ status: 'PAID' });
    store.failOn = null;
    expect((await claim()).events).toHaveLength(2);
  });

  it('a diagnostics failure never blocks or fails a release', async () => {
    store.failOn = 'diag.update';
    expect((await claim()).events).toHaveLength(2);
    expect(store.auditLog).toHaveLength(2);
    store.failOn = null;
  });

  it('never writes to a business record', () => {
    const source = fs.readFileSync(path.resolve('src/services/tiktokPixel.service.ts'), 'utf8');
    for (const model of ['order', 'user', 'consentRecord']) {
      expect(source, model).not.toMatch(new RegExp(`tx\\.${model}\\.(create|update|upsert|delete)`));
    }
    // The only business-record write is the append-only release record;
    // platform settings are touched only for the diagnostics blob (create/update there).
    expect(source.match(/tx\.\w+\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\(/g)?.sort())
      .toEqual(['tx.auditLog.createMany(', 'tx.platformSetting.create(', 'tx.platformSetting.update('].sort());
  });

  it('is not imported by any sign-up, lead, payment, booking or fulfilment code', () => {
    const businessFiles = [
      'src/services/auth.service.ts',
      'src/services/marketplaceRfq.service.ts',
      'src/services/order.service.ts',
      'src/services/paymentGateway.service.ts',
      'src/services/giftCardCheckout.service.ts',
      'src/services/auction.service.ts',
      'src/services/escrow.service.ts',
      'src/services/wallet.service.ts',
      'src/services/appointment.service.ts',
      'src/controllers/auth.controller.ts',
      'src/controllers/order.controller.ts',
      'src/controllers/marketplaceRfq.controller.ts',
    ];
    for (const file of businessFiles) {
      const full = path.resolve(file);
      expect(fs.existsSync(full), `${file} should exist`).toBe(true);
      expect(fs.readFileSync(full, 'utf8'), file).not.toMatch(/tiktokPixel/i);
    }
  });

  it('is imported only by its two controllers', () => {
    const importers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') && /(from\s+|import\()\s*['"][^'"]*tiktokPixel\.service/.test(fs.readFileSync(full, 'utf8'))) {
          importers.push(path.relative(path.resolve('src'), full).split(path.sep).join('/'));
        }
      }
    };
    walk(path.resolve('src'));
    expect(importers.sort()).toEqual(['controllers/admin.controller.ts', 'controllers/analytics.controller.ts']);
  });
});

describe('consent is prospective only (owner decision of 2026-11-10)', () => {
  const longActive = () => activeSettings({ activatedHoursAgo: 24 * 365 });
  /** Account consent given `account` hours ago; this browser's opt-in `device` hours ago. */
  const consentedHoursAgo = (account: number, device: number = account) => {
    store.consent = { ...ACCOUNT_CONSENT, granted_at: hoursAgo(account) };
    return { ...DEVICE_CONSENT, grantedAt: hoursAgo(device).toISOString() };
  };
  const ids = (events: Array<{ eventId: string }>) => events.map((event) => event.eventId);

  beforeEach(() => { setSettings(longActive()); });

  it('a purchase paid before consent is never released; one paid after is', async () => {
    const device = consentedHoursAgo(2);
    store.orders = [
      paidOrder({ id: 940, created_at: hoursAgo(3), paid_at: hoursAgo(3) }),
      paidOrder({ id: 941, created_at: hoursAgo(1), paid_at: hoursAgo(1) }),
    ];
    expect(ids((await claim(device)).events)).toEqual([
      service.conversionEventId('place_order', 941),
      service.conversionEventId('complete_payment', 941),
    ]);
    // Not on a later request either: the earlier order stays unreported for good.
    expect((await claim(device)).events).toEqual([]);
    expect(store.auditLog.map((row) => row.entity_id)).toEqual([941, 941]);
  });

  it('holds to the minute: one minute before consent is withheld, one minute after is released', async () => {
    const device = consentedHoursAgo(2);
    const minute = 1 / 60;
    store.orders = [paidOrder({ id: 942, created_at: hoursAgo(2 + minute), paid_at: hoursAgo(2 + minute) }), paidOrder({ id: 943, created_at: hoursAgo(2 - minute), paid_at: hoursAgo(2 - minute) })];
    expect(ids((await claim(device)).events)).toEqual([
      service.conversionEventId('place_order', 943),
      service.conversionEventId('complete_payment', 943),
    ]);
  });

  it('an order exists from before consent but is only paid after it: PlaceAnOrder stays withheld, CompletePayment is released', async () => {
    const device = consentedHoursAgo(2);
    store.orders = [paidOrder({ id: 960, created_at: hoursAgo(5), paid_at: hoursAgo(1) })];
    expect(ids((await claim(device)).events)).toEqual([service.conversionEventId('complete_payment', 960)]);
  });

  it('applies to both server events: orders from before consent are all withheld', async () => {
    const device = consentedHoursAgo(2);
    store.orders = [paidOrder({ id: 944, created_at: hoursAgo(5), paid_at: hoursAgo(5) })];
    expect((await claim(device)).events).toEqual([]);
    expect(store.auditLog).toHaveLength(0);
  });
});
