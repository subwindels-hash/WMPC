import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// ---------------------------------------------------------------------------
// Google Analytics 4 — settings and server-authoritative purchase / refund
// release.
//
// DB-free: the settings store, the audit helper, the cache and the scoped
// transaction are replaced with in-memory fakes, so every rule below is
// exercised through the real service code.
// ---------------------------------------------------------------------------

type Row = Record<string, any>;

const store = vi.hoisted(() => ({
  setting: null as null | { value: unknown },
  upserts: [] as Array<{ adminId: number; key: string; value: any; category: string }>,
  audits: [] as Array<{ actorId: number; action: string; entityType: string; entityId: number | null; metadata: any }>,
  cacheDeletes: [] as string[],
  contexts: [] as Row[],
  user: null as Row | null,
  /** Consent Center records by type. */
  consents: {} as Record<string, Row>,
  consentQueries: [] as Row[],
  orders: [] as Row[],
  refunds: [] as Row[],
  auditLog: [] as Row[],
  calls: [] as string[],
  orderQueries: [] as Row[],
  refundQueries: [] as Row[],
  /** When true the fake database ignores its filters (a "leaky" query). */
  leaky: false,
  failOn: null as null | string,
  /** Pharmacy vertical: order ids with a fulfilment record, product ids with a medicine record. */
  pharmacyOrderIds: [] as number[],
  medicineProductIds: [] as number[],
  /** Every query made while screening for pharmacy records, with the context it ran in. */
  screeningQueries: [] as Array<{ model: string; args: Row; context: Row | null }>,
  /** Transactions open at this moment, and the most that were ever open at once. Each holds a database connection. */
  open: 0,
  maxOpen: 0,
  /** The calls made inside each transaction, in the order the transactions were opened. */
  transactions: [] as string[][],
  /** Something that happens in the database at a given call, as if another request had done it. */
  meanwhile: {} as Record<string, () => void>,
  /**
   * What the database answers when the screening asks whether its transaction
   * may see every tenant's rows. `undefined` = answer from the context the
   * transaction was opened with, as the real database does.
   */
  seesEveryTenant: undefined as unknown,
  visibilityQueries: [] as Array<{ sql: string; context: Row | null }>,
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

// The real helper is two lines; reproducing it keeps this suite from
// constructing a Prisma client just to import it.
vi.mock('../src/services/consentPrivacy.service.js', () => ({
  consentValid: (record: { status: string; expires_at?: Date | null }, now = new Date()) =>
    record.status === 'GRANTED' && !(record.expires_at && record.expires_at < now),
}));

vi.mock('../src/config/database.js', () => {
  const fail = (step: string) => { if (store.failOn === step) throw new Error(`simulated failure at ${step}`); };
  // `store.calls.push` is wrapped below: each call is also filed under the
  // transaction it was made in, and can set off a "meanwhile".
  const note = (name: string) => {
    store.transactions[store.transactions.length - 1]?.push(name);
    const meanwhile = store.meanwhile[name];
    if (meanwhile) { delete store.meanwhile[name]; meanwhile(); }
  };
  const page = <T extends { id: number }>(rows: T[], args: Row): T[] => {
    const direction = args.orderBy?.id === 'desc' ? -1 : 1;
    const sorted = [...rows].sort((a, b) => (a.id - b.id) * direction);
    return typeof args.take === 'number' ? sorted.slice(0, args.take) : sorted;
  };
  let current: Row | null = null;
  const tx = {
    user: { findUnique: async () => { store.calls.push('user.findUnique'); note('user.findUnique'); return store.user; } },
    consentRecord: {
      findFirst: async ({ where }: Row) => {
        store.calls.push('consent.findFirst'); note('consent.findFirst');
        store.consentQueries.push(where);
        return store.consents[where.consent_type] ?? null;
      },
    },
    $executeRaw: async () => { store.calls.push('advisory_lock'); note('advisory_lock'); fail('lock'); return 1; },
    // The one question the screening asks the database about itself.
    $queryRaw: async (strings: TemplateStringsArray) => {
      store.calls.push('visibility'); note('visibility');
      store.visibilityQueries.push({ sql: strings.join('?'), context: current });
      fail('visibility');
      if (store.seesEveryTenant === 'no rows') return [];
      return [{ sees_all: store.seesEveryTenant === undefined ? current?.platformRole === 'SUPER_ADMIN' : store.seesEveryTenant }];
    },
    order: {
      findMany: async (args: Row) => {
        const { where } = args;
        store.calls.push('order.findMany'); note('order.findMany');
        store.orderQueries.push(args);
        if (store.leaky) return page(store.orders, args);
        const blocking = (refund: Row) => !where.refunds.none.status.notIn.includes(refund.status);
        return page(store.orders.filter((o) => o.customer_id === where.customer_id
          && o.is_demo === where.is_demo
          && where.status.in.includes(o.status)
          && o.paid_at && o.paid_at >= where.paid_at.gte
          && (o.cancelled_at ?? null) === where.cancelled_at
          && (where.id === undefined || where.id.in.includes(o.id))
          && !(o.refunds ?? []).some(blocking)), args);
      },
    },
    refund: {
      findMany: async (args: Row) => {
        const { where } = args;
        store.calls.push('refund.findMany'); note('refund.findMany');
        store.refundQueries.push(args);
        if (store.leaky) return page(store.refunds, args);
        return page(store.refunds.filter((r) => r.status === where.status
          && r.updated_at >= where.updated_at.gte
          && r.order.customer_id === where.order.customer_id
          && (where.order_id === undefined || where.order_id.in.includes(r.order_id))
          && r.order.is_demo === where.order.is_demo), args);
      },
    },
    // The pharmacy vertical's records. Every line of an order is visible here
    // (`allItems`), not only the ones the claim query selected (`items`).
    healthcarePharmacyOrder: {
      findMany: async (args: Row) => {
        store.calls.push('pharmacyOrder.findMany'); note('pharmacyOrder.findMany');
        store.screeningQueries.push({ model: 'healthcarePharmacyOrder', args, context: current });
        fail('pharmacyOrder.findMany');
        return store.pharmacyOrderIds.filter((id) => args.where.order_id.in.includes(id)).map((order_id) => ({ order_id }));
      },
    },
    orderItem: {
      findMany: async (args: Row) => {
        store.calls.push('orderItem.findMany'); note('orderItem.findMany');
        store.screeningQueries.push({ model: 'orderItem', args, context: current });
        fail('orderItem.findMany');
        const lines = store.orders
          .filter((o) => args.where.order_id.in.includes(o.id))
          .flatMap((o) => (o.allItems ?? o.items ?? []).map((line: Row) => ({ order_id: o.id, product_id: line.product_id })));
        return typeof args.take === 'number' ? lines.slice(0, args.take) : lines;
      },
    },
    healthcareMedicine: {
      findMany: async (args: Row) => {
        store.calls.push('medicine.findMany'); note('medicine.findMany');
        store.screeningQueries.push({ model: 'healthcareMedicine', args, context: current });
        fail('medicine.findMany');
        return store.medicineProductIds.filter((id) => args.where.product_id.in.includes(id)).map((product_id) => ({ product_id }));
      },
    },
    auditLog: {
      findMany: async ({ where }: Row) => {
        store.calls.push('audit.findMany'); note('audit.findMany');
        return store.auditLog.filter((row) => row.action_type === where.action_type
          && where.OR.some((clause: Row) => clause.entity_type === row.entity_type && clause.entity_id.in.includes(row.entity_id)));
      },
      createMany: async ({ data }: Row) => {
        store.calls.push('audit.createMany'); note('audit.createMany');
        fail('audit.createMany');
        store.auditLog.push(...data);
        return { count: data.length };
      },
    },
  };
  return {
    withFreshTenantContext: async (ctx: Row, callback: (client: typeof tx) => Promise<unknown>) => {
      store.contexts.push(ctx);
      const previous = current;
      current = ctx;
      store.open += 1;
      store.maxOpen = Math.max(store.maxOpen, store.open);
      store.transactions.push([]);
      // A real transaction rolls back on error: restore the audit log.
      const snapshot = [...store.auditLog];
      try {
        return await callback(tx);
      } catch (error) {
        store.auditLog = snapshot;
        throw error;
      } finally {
        current = previous;
        store.open -= 1;
      }
    },
    withTenantId: (data: Row) => (current?.tenantId != null && data.tenant_id === undefined ? { ...data, tenant_id: current.tenantId } : data),
  };
});

const ga = await import('../src/services/googleAnalytics.service.js');

const MEASUREMENT_ID = 'G-ABC1234567';
const PROPERTY_ID = '123456789';
const NOW = new Date('2026-11-10T12:00:00.000Z');
const ACTIVATED_AT = '2026-11-01T00:00:00.000Z';
const CONSENT_AT = new Date('2026-11-09T10:00:00.000Z');
const USER_ID = 7;
const DEVICE = { userId: USER_ID, grantedAt: '2026-11-09T10:00:00.000Z', policyVersion: 1 };

function stored(over: Row = {}) {
  return {
    value: {
      enabled: true,
      measurementId: MEASUREMENT_ID,
      gtmContainerId: '',
      propertyId: PROPERTY_ID,
      activatedAt: ACTIVATED_AT,
      ...over,
    },
  };
}

function accountConsent(over: Row = {}) {
  return { id: 31, status: 'GRANTED', expires_at: null, version: 1, granted_at: CONSENT_AT, ...over };
}

function order(over: Row = {}): Row {
  return {
    id: 100,
    customer_id: USER_ID,
    status: 'PAID',
    paid_at: new Date('2026-11-10T09:00:00.000Z'),
    is_demo: false,
    cancelled_at: null,
    refunds: [],
    total_amount: '15000.50',
    shipping_fee: '500.00',
    tax_amount: '0',
    currency: 'NGN',
    // Columns the service must never forward, present so a leak would show.
    order_number: 'WMPC-ORDER-000100',
    payment_reference: 'PSK_live_reference_abc',
    fx_display_currency: 'USD',
    customer: { email: 'ada@example.com', phone: '+2348012345678', first_name: 'Ada' },
    shipping_address: { fullName: 'Ada Obi', address: '1 Marina Road' },
    vendor: { vendor_profile: { business_name: 'Ada Fabrics' } },
    items: [
      { id: 1, product_id: 55, product_name: 'Ankara print  6 yards', quantity: 2, unit_price: '7000.25', product: { category: { name: 'Fabrics' } } },
    ],
    ...over,
  };
}

function refund(over: Row = {}): Row {
  return {
    id: 900,
    order_id: 100,
    status: 'COMPLETED',
    amount: '15000.50',
    updated_at: new Date('2026-11-10T11:00:00.000Z'),
    reason: 'Customer said: call me on +2348012345678',
    order: { id: 100, currency: 'NGN', is_demo: false, customer_id: USER_ID },
    ...over,
  };
}

const claim = (options: Row = {}) => ga.claimGoogleAnalyticsEvents(USER_ID, { measurementId: MEASUREMENT_ID, deviceConsent: DEVICE, now: NOW, ...options });

beforeEach(() => {
  store.setting = stored();
  store.upserts = [];
  store.audits = [];
  store.cacheDeletes = [];
  store.contexts = [];
  store.user = { id: USER_ID, tenant_id: 3, role: { name: 'CUSTOMER' } };
  store.consents = { google_analytics_measurement: accountConsent() };
  store.consentQueries = [];
  store.orders = [];
  store.refunds = [];
  store.auditLog = [];
  store.calls = [];
  store.orderQueries = [];
  store.refundQueries = [];
  store.leaky = false;
  store.failOn = null;
  store.pharmacyOrderIds = [];
  store.medicineProductIds = [];
  store.screeningQueries = [];
  store.open = 0;
  store.maxOpen = 0;
  store.transactions = [];
  store.meanwhile = {};
  store.seesEveryTenant = undefined;
  store.visibilityQueries = [];
});

describe('settings are off until an admin turns them on, and fail closed', () => {
  it('an unconfigured platform is disabled with nothing to load', async () => {
    store.setting = null;
    const settings = await ga.getGoogleAnalyticsSettings();
    expect(settings).toMatchObject({ enabled: false, measurementId: '', gtmContainerId: '', propertyId: '', activatedAt: null });
    expect(ga.isGoogleAnalyticsActive(settings)).toBe(false);
    expect(await ga.getPublicGoogleAnalyticsConfig()).toEqual({ enabled: false });
  });

  it.each([
    ['not an object', 'G-ABC1234567'],
    ['an array', []],
    ['enabled without an ID', { enabled: true }],
    ['a malformed ID', { enabled: true, measurementId: 'UA-12345-1', activatedAt: ACTIVATED_AT }],
    ['a lower-case ID', { enabled: true, measurementId: 'g-abc1234567', activatedAt: ACTIVATED_AT }],
    ['an ID with script in it', { enabled: true, measurementId: 'G-ABC123"><script>', activatedAt: ACTIVATED_AT }],
    ['enabled with no activation time', { enabled: true, measurementId: MEASUREMENT_ID }],
    ['enabled with an unreadable activation time', { enabled: true, measurementId: MEASUREMENT_ID, activatedAt: 'yesterday' }],
    ['enabled as a string', { enabled: 'true', measurementId: MEASUREMENT_ID, activatedAt: ACTIVATED_AT }],
  ])('stored value that is %s resolves to "off"', (_label, value) => {
    const settings = ga.normalizeGoogleAnalyticsSettings(value);
    expect(settings.enabled).toBe(false);
    expect(ga.isGoogleAnalyticsActive(settings)).toBe(false);
    expect(ga.toPublicGoogleAnalyticsConfig(settings)).toEqual({ enabled: false });
  });

  it('drops a malformed Tag Manager or property ID instead of trusting it', () => {
    const settings = ga.normalizeGoogleAnalyticsSettings({ ...stored().value, gtmContainerId: 'GTM-<x>', propertyId: 'G-ABC1234567' });
    expect(settings).toMatchObject({ enabled: true, gtmContainerId: '', propertyId: '' });
  });

  it('discards a verification that was recorded for different identifiers', () => {
    const verification = { lastTestedAt: ACTIVATED_AT, lastTestOk: true, lastVerifiedAt: ACTIVATED_AT, lastDeliverySeenAt: ACTIVATED_AT, measurementId: 'G-OTHER00000', propertyId: PROPERTY_ID };
    const settings = ga.normalizeGoogleAnalyticsSettings({ ...stored().value, verification });
    expect(settings.verification).toMatchObject({ lastVerifiedAt: null, lastDeliverySeenAt: null, measurementId: MEASUREMENT_ID });
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_unverified');
  });
});

describe('what an admin may save', () => {
  const previous = ga.defaultGoogleAnalyticsSettings();
  const input = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: '', propertyId: PROPERTY_ID };

  it('rejects unknown fields outright', () => {
    expect(ga.googleAnalyticsSettingsInputSchema.safeParse({ ...input, serviceAccountKey: 'x' }).success).toBe(false);
    expect(ga.googleAnalyticsSettingsInputSchema.safeParse({ ...input, activatedAt: ACTIVATED_AT }).success).toBe(false);
    expect(ga.googleAnalyticsSettingsInputSchema.safeParse(input).success).toBe(true);
  });

  it.each([
    [{ ...input, measurementId: 'UA-1234-5' }, 'INVALID_MEASUREMENT_ID'],
    [{ ...input, measurementId: 'G-' }, 'INVALID_MEASUREMENT_ID'],
    [{ ...input, measurementId: 'G-ABC123;alert(1)' }, 'INVALID_MEASUREMENT_ID'],
    [{ ...input, propertyId: 'G-ABC1234567' }, 'INVALID_PROPERTY_ID'],
    [{ ...input, gtmContainerId: 'GTM' }, 'INVALID_GTM_CONTAINER_ID'],
    [{ ...input, measurementId: '' }, 'MEASUREMENT_ID_REQUIRED'],
  ])('refuses %j with %s', (bad, code) => {
    expect(() => ga.buildNextGoogleAnalyticsSettings(previous, bad, { actorRole: 'SUPER_ADMIN', now: NOW })).toThrow(expect.objectContaining({ code, statusCode: 400 }));
  });

  it('normalises spacing and case, and activates "now" on first enable', () => {
    const next = ga.buildNextGoogleAnalyticsSettings(previous, { ...input, measurementId: '  g-abc1234567 ' }, { actorRole: 'ADMIN', now: NOW });
    expect(next).toMatchObject({ enabled: true, measurementId: MEASUREMENT_ID, activatedAt: NOW.toISOString() });
  });

  it('keeps the activation time while tracking stays on for the same Measurement ID', () => {
    const current = ga.normalizeGoogleAnalyticsSettings(stored().value);
    const next = ga.buildNextGoogleAnalyticsSettings(current, { ...input, propertyId: '987654321' }, { actorRole: 'ADMIN', now: NOW });
    expect(next.activatedAt).toBe(ACTIVATED_AT);
  });

  it('re-activates when the Measurement ID changes, so a new property never receives older purchases', () => {
    const current = ga.normalizeGoogleAnalyticsSettings(stored().value);
    const next = ga.buildNextGoogleAnalyticsSettings(current, { ...input, measurementId: 'G-NEWPROP0001' }, { actorRole: 'ADMIN', now: NOW });
    expect(next.activatedAt).toBe(NOW.toISOString());
  });

  it('re-activates after being switched off and on again', () => {
    const current = ga.normalizeGoogleAnalyticsSettings(stored().value);
    const off = ga.buildNextGoogleAnalyticsSettings(current, { ...input, enabled: false }, { actorRole: 'ADMIN', now: new Date('2026-11-05T00:00:00Z') });
    expect(off).toMatchObject({ enabled: false, activatedAt: null, measurementId: MEASUREMENT_ID });
    const on = ga.buildNextGoogleAnalyticsSettings(off, input, { actorRole: 'ADMIN', now: NOW });
    expect(on.activatedAt).toBe(NOW.toISOString());
  });

  it('lets only a Super Admin set, change or remove the Tag Manager container', () => {
    const withGtm = { ...input, gtmContainerId: 'GTM-ABC1234' };
    expect(() => ga.buildNextGoogleAnalyticsSettings(previous, withGtm, { actorRole: 'ADMIN', now: NOW }))
      .toThrow(expect.objectContaining({ code: 'GTM_REQUIRES_SUPER_ADMIN', statusCode: 403 }));
    const saved = ga.buildNextGoogleAnalyticsSettings(previous, withGtm, { actorRole: 'SUPER_ADMIN', now: NOW });
    expect(saved.gtmContainerId).toBe('GTM-ABC1234');
    // An Admin can still save other fields while the container is unchanged…
    expect(ga.buildNextGoogleAnalyticsSettings(saved, { ...withGtm, propertyId: '555666777' }, { actorRole: 'ADMIN', now: NOW }).propertyId).toBe('555666777');
    // …but cannot remove it.
    expect(() => ga.buildNextGoogleAnalyticsSettings(saved, input, { actorRole: 'ADMIN', now: NOW }))
      .toThrow(expect.objectContaining({ code: 'GTM_REQUIRES_SUPER_ADMIN' }));
  });

  it('stores the change, clears the public cache and audits before and after — with no secret in the audit', async () => {
    store.setting = null;
    store.user = { id: 9, tenant_id: null, role: { name: 'ADMIN' } };
    const view = await ga.updateGoogleAnalyticsSettings(9, input);
    expect(view).toMatchObject({ enabled: true, active: true, measurementId: MEASUREMENT_ID, trackingStatus: 'enabled_unverified' });
    expect(store.upserts).toHaveLength(1);
    expect(store.upserts[0]).toMatchObject({ adminId: 9, key: 'google_analytics', category: 'analytics' });
    expect(store.cacheDeletes).toEqual([expect.stringContaining('google-analytics:public-config')]);
    expect(store.audits).toEqual([expect.objectContaining({
      actorId: 9,
      action: 'google_analytics_settings_update',
      entityType: 'platform_setting',
      metadata: expect.objectContaining({ key: 'google_analytics', previousValue: expect.objectContaining({ enabled: false }), newValue: expect.objectContaining({ enabled: true, measurementId: MEASUREMENT_ID }) }),
    })]);
  });

  it('does not store anything when the input is refused', async () => {
    await expect(ga.updateGoogleAnalyticsSettings(9, { ...input, measurementId: 'nope' })).rejects.toMatchObject({ code: 'INVALID_MEASUREMENT_ID' });
    expect(store.upserts).toHaveLength(0);
    expect(store.audits).toHaveLength(0);
  });

  describe('who may set the Tag Manager container is decided from the database, not from the access token', () => {
    const withGtm = { ...input, gtmContainerId: 'GTM-ABC1234' };

    it('the update takes no role from its caller at all', () => {
      expect(ga.updateGoogleAnalyticsSettings).toHaveLength(2);
    });

    it('refuses an account whose current role is ADMIN', async () => {
      store.setting = null;
      store.user = { id: 9, tenant_id: null, role: { name: 'ADMIN' } };
      await expect(ga.updateGoogleAnalyticsSettings(9, withGtm)).rejects.toMatchObject({ statusCode: 403, code: 'GTM_REQUIRES_SUPER_ADMIN' });
      expect(store.upserts).toHaveLength(0);
      expect(store.audits).toHaveLength(0);
    });

    it('allows an account whose current role is SUPER_ADMIN, and audits the container', async () => {
      store.setting = null;
      store.user = { id: 9, tenant_id: null, role: { name: 'SUPER_ADMIN' } };
      const view = await ga.updateGoogleAnalyticsSettings(9, withGtm);
      expect(view.gtmContainerId).toBe('GTM-ABC1234');
      expect(store.audits[0].metadata.newValue).toMatchObject({ gtmContainerId: 'GTM-ABC1234' });
      expect(store.calls).toEqual(['user.findUnique']);
    });

    it('refuses when the account can no longer be found', async () => {
      store.setting = null;
      store.user = null;
      await expect(ga.updateGoogleAnalyticsSettings(9, withGtm)).rejects.toMatchObject({ code: 'GTM_REQUIRES_SUPER_ADMIN' });
    });

    it('an ADMIN can still save everything else while the container stays as it is', async () => {
      store.setting = stored({ gtmContainerId: 'GTM-ABC1234' });
      store.user = { id: 9, tenant_id: null, role: { name: 'ADMIN' } };
      const view = await ga.updateGoogleAnalyticsSettings(9, { ...withGtm, propertyId: '555666777' });
      expect(view).toMatchObject({ gtmContainerId: 'GTM-ABC1234', propertyId: '555666777' });
    });
  });
});

describe('status never overstates the connection', () => {
  const base = () => ga.normalizeGoogleAnalyticsSettings(stored().value);
  const T1 = new Date('2026-11-08T08:00:00.000Z');
  const outcome = (over: Row = {}) => ({ ok: true, code: 'connected_no_recent_data', message: 'ok', apiReached: true, streamMatched: true as boolean | null, deliverySeen: false, ...over });
  /** Apply a sequence of test outcomes to fresh settings and return the result. */
  const after = (...runs: Array<[Row, Date]>) => runs.reduce(
    (settings, [result, at]) => ({ ...settings, verification: ga.nextVerification(settings, result as any, at) }),
    base(),
  );

  it('enabled is not connected', () => {
    expect(ga.googleAnalyticsTrackingStatus(base())).toBe('enabled_unverified');
  });

  it('not configured and disabled are reported as such', () => {
    expect(ga.googleAnalyticsTrackingStatus(ga.defaultGoogleAnalyticsSettings())).toBe('not_configured');
    expect(ga.googleAnalyticsTrackingStatus(ga.normalizeGoogleAnalyticsSettings(stored({ enabled: false }).value))).toBe('disabled');
  });

  it('a successful test with no activity on the stream is "connected", not "receiving"', () => {
    expect(ga.googleAnalyticsTrackingStatus(after([outcome(), NOW]))).toBe('enabled_connected');
  });

  it('a successful test that saw activity on the stream is "receiving"', () => {
    const settings = after([outcome({ code: 'receiving', deliverySeen: true }), NOW]);
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_receiving');
    expect(settings.verification).toMatchObject({ lastVerifiedAt: NOW.toISOString(), lastDeliverySeenAt: NOW.toISOString() });
  });

  it('"receiving" does not outlive the test that saw it: a later test with no activity is only "connected"', () => {
    const settings = after([outcome({ code: 'receiving', deliverySeen: true }), T1], [outcome(), NOW]);
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_connected');
    // The date it was last seen is kept as history.
    expect(settings.verification.lastDeliverySeenAt).toBe(T1.toISOString());
  });

  it('a later failed test takes "connected" and "receiving" away, but keeps the dates of the last success', () => {
    const settings = after(
      [outcome({ code: 'receiving', deliverySeen: true }), T1],
      [{ ok: false, code: 'permission_denied', message: 'no access', apiReached: false, streamMatched: null, deliverySeen: false }, NOW],
    );
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_unverified');
    expect(settings.verification).toMatchObject({
      lastTestedAt: NOW.toISOString(), lastTestOk: false, lastTestCode: 'permission_denied', lastTestMessage: 'no access',
      lastVerifiedAt: T1.toISOString(), lastDeliverySeenAt: T1.toISOString(), streamMatched: true,
    });
  });

  it('a Measurement ID that is not a stream of the property is never "connected", although Google answered', () => {
    const mismatch = { ok: false, code: 'stream_mismatch', message: 'wrong property', apiReached: true, streamMatched: false, deliverySeen: false };
    const settings = after([mismatch, NOW]);
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_unverified');
    expect(settings.verification).toMatchObject({ lastVerifiedAt: null, lastDeliverySeenAt: null, streamMatched: false });
  });

  it('a known mismatch stays known when a later test cannot check the stream', () => {
    const mismatch = { ok: false, code: 'stream_mismatch', message: 'wrong property', apiReached: true, streamMatched: false, deliverySeen: false };
    const settings = after([mismatch, T1], [outcome({ streamMatched: null }), NOW]);
    expect(settings.verification.streamMatched).toBe(false);
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_unverified');
  });

  it('a later check that finds a match clears the mismatch', () => {
    const mismatch = { ok: false, code: 'stream_mismatch', message: 'wrong property', apiReached: true, streamMatched: false, deliverySeen: false };
    const settings = after([mismatch, T1], [outcome(), NOW]);
    expect(ga.googleAnalyticsTrackingStatus(settings)).toBe('enabled_connected');
  });

  it('a failed test never records delivery or a verification, whatever flags it carries', () => {
    const settings = after([{ ok: false, code: 'stream_mismatch', message: 'x', apiReached: true, streamMatched: false, deliverySeen: true }, NOW]);
    expect(settings.verification).toMatchObject({ lastVerifiedAt: null, lastDeliverySeenAt: null });
  });

  it('stores the outcome, audits it without any credential, and reports "connected" for a clean test with no recent data', async () => {
    const view = await ga.recordGoogleAnalyticsVerification(9, { measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID }, outcome() as any, NOW);
    expect(view.trackingStatus).toBe('enabled_connected');
    expect(view.verification).toMatchObject({ lastVerifiedAt: NOW.toISOString(), lastDeliverySeenAt: null, streamMatched: true });
    expect(store.audits).toEqual([{
      actorId: 9,
      action: 'google_analytics_connection_test',
      entityType: 'platform_setting',
      entityId: null,
      metadata: { key: 'google_analytics', ok: true, code: 'connected_no_recent_data', measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID, streamMatched: true, deliverySeen: false, googlePageChangeTracking: null },
    }]);
  });

  it('records what the latest test found about Google\'s own page-change tracking, and nothing older', () => {
    const on = after([outcome({ googlePageChangeTracking: true }), T1]);
    expect(on.verification.googlePageChangeTracking).toBe(true);
    // A later test that could not check must not leave an old answer standing — in either direction.
    expect(after([outcome({ googlePageChangeTracking: true }), T1], [outcome(), NOW]).verification.googlePageChangeTracking).toBeNull();
    expect(after([outcome({ googlePageChangeTracking: false }), T1], [outcome(), NOW]).verification.googlePageChangeTracking).toBeNull();
    expect(after([outcome({ googlePageChangeTracking: false }), T1]).verification.googlePageChangeTracking).toBe(false);
    // It survives being stored and read back, and anything that is not a yes/no is dropped.
    expect(ga.normalizeGoogleAnalyticsSettings(JSON.parse(JSON.stringify(on))).verification.googlePageChangeTracking).toBe(true);
    expect(ga.normalizeGoogleAnalyticsSettings({ ...stored().value, verification: { ...on.verification, googlePageChangeTracking: 'off' } }).verification.googlePageChangeTracking).toBeNull();
  });

  it('drops a test result when the identifiers changed while it ran', async () => {
    const view = await ga.recordGoogleAnalyticsVerification(9, { measurementId: 'G-OLDID000001', propertyId: PROPERTY_ID },
      outcome({ code: 'receiving', deliverySeen: true }) as any, NOW);
    expect(view.trackingStatus).toBe('enabled_unverified');
    expect(store.upserts).toHaveLength(0);
    expect(store.audits).toHaveLength(0);
  });

  it('a stored record cannot claim more than its own latest test supports', () => {
    // Hand-edited or stale setting: dates of success, but the latest test failed.
    const verification = { lastTestedAt: NOW.toISOString(), lastTestOk: false, lastVerifiedAt: T1.toISOString(), lastDeliverySeenAt: T1.toISOString(), streamMatched: true, measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID };
    expect(ga.googleAnalyticsTrackingStatus(ga.normalizeGoogleAnalyticsSettings({ ...stored().value, verification }))).toBe('enabled_unverified');
    // Success dates with no test on record at all.
    const noTest = { lastVerifiedAt: T1.toISOString(), lastDeliverySeenAt: T1.toISOString(), measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID };
    expect(ga.googleAnalyticsTrackingStatus(ga.normalizeGoogleAnalyticsSettings({ ...stored().value, verification: noTest }))).toBe('enabled_unverified');
  });
});

describe('what an anonymous browser can learn', () => {
  it('only the Measurement ID, the optional container and the notice version — never the property ID or test results', async () => {
    store.setting = stored({ gtmContainerId: 'GTM-ABC1234', verification: { lastTestMessage: 'secret-ish', measurementId: MEASUREMENT_ID, propertyId: PROPERTY_ID } });
    const config = await ga.getPublicGoogleAnalyticsConfig();
    expect(config).toEqual({ enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: 'GTM-ABC1234', consentVersion: 1 });
    expect(JSON.stringify(config)).not.toContain(PROPERTY_ID);
  });

  it('nothing at all while switched off, even with an ID saved', async () => {
    store.setting = stored({ enabled: false });
    expect(await ga.getPublicGoogleAnalyticsConfig()).toEqual({ enabled: false });
  });
});

describe('claim: gates that come before any customer record is read', () => {
  it('releases nothing while tracking is off', async () => {
    store.setting = stored({ enabled: false });
    store.orders = [order()];
    expect(await claim()).toEqual({ status: 'disabled', consent: 'unknown', events: [] });
    expect(store.calls).toEqual([]);
  });

  it('releases nothing to a browser that loaded a different Measurement ID', async () => {
    store.orders = [order()];
    expect(await claim({ measurementId: 'G-OLDID000001' })).toEqual({ status: 'measurement_id_mismatch', consent: 'unknown', events: [] });
    expect(store.calls).toEqual([]);
  });

  it.each([
    ['no device opt-in', undefined],
    ['an opt-in given by another account', { ...DEVICE, userId: 8 }],
    ['an opt-in under an older notice', { ...DEVICE, policyVersion: 0 }],
    ['an opt-in dated in the future', { ...DEVICE, grantedAt: '2026-11-11T12:00:00.000Z' }],
    ['an opt-in with extra fields', { ...DEVICE, status: 'granted' }],
    ['a bare "true"', true],
  ])('requires the browser\'s own opt-in: %s', async (_label, deviceConsent) => {
    store.orders = [order()];
    expect(await claim({ deviceConsent })).toEqual({ status: 'consent_required', consent: 'device_required', events: [] });
    expect(store.calls).toEqual([]);
  });
});

describe('claim: the account\'s own analytics consent', () => {
  beforeEach(() => { store.orders = [order()]; });

  it('never answered → nothing', async () => {
    store.consents = {};
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
  });

  it('revoked → nothing', async () => {
    store.consents = { google_analytics_measurement: accountConsent({ status: 'REVOKED' }) };
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'withdrawn', events: [] });
  });

  it('expired → nothing', async () => {
    store.consents = { google_analytics_measurement: accountConsent({ expires_at: new Date('2026-11-10T00:00:00Z') }) };
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'withdrawn', events: [] });
  });

  it('given under an older notice → nothing', async () => {
    store.consents = { google_analytics_measurement: accountConsent({ version: 0 }) };
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'outdated', events: [] });
  });

  it('reads the analytics consent only: marketing, advertising or generic cookie consent does not count', async () => {
    store.consents = {
      marketing: accountConsent(),
      advertising_measurement: accountConsent(),
      cookie: accountConsent(),
    };
    expect(await claim()).toEqual({ status: 'consent_required', consent: 'none', events: [] });
    expect(store.consentQueries).toEqual([{ user_id: USER_ID, consent_type: 'google_analytics_measurement' }]);
    expect(store.calls).not.toContain('order.findMany');
  });

  it('never reads orders before consent has been established', async () => {
    store.consents = {};
    await claim();
    expect(store.calls).toEqual(['user.findUnique', 'consent.findFirst']);
  });
});

describe('claim: a purchase is a verified payment, from stored records', () => {
  it('releases a paid order with the stored value, currency, tax, shipping and items', async () => {
    store.orders = [order()];
    const result = await claim();
    expect(result.status).toBe('ok');
    expect(result.events).toEqual([{
      event: 'purchase',
      eventId: ga.googleAnalyticsEventId('purchase', 100),
      transactionId: ga.googleAnalyticsTransactionId(100),
      value: 15000.5,
      currency: 'NGN',
      tax: 0,
      shipping: 500,
      items: [{ itemId: '55', itemName: 'Ankara print 6 yards', quantity: 2, price: 7000.25, itemBrand: 'Ada Fabrics', itemCategory: 'Fabrics' }],
    }]);
  });

  it('reports the order\'s own currency and amount, never the display-currency quote', async () => {
    store.orders = [order({ currency: 'GHS', total_amount: '250.00', fx_display_currency: 'USD', fx_rate_snapshot: '0.065' })];
    const [event] = (await claim()).events;
    expect(event).toMatchObject({ value: 250, currency: 'GHS' });
  });

  it.each([
    ['still pending', { status: 'PENDING', paid_at: null }],
    ['pending with a paid_at somehow set', { status: 'PENDING' }],
    ['paid status but no payment time', { paid_at: null }],
    ['cancelled', { cancelled_at: new Date('2026-11-10T10:00:00Z') }],
    ['cancelled status', { status: 'CANCELLED' }],
    ['refunded', { status: 'REFUNDED' }],
    ['a demo order', { is_demo: true }],
    ['refund requested', { refunds: [{ status: 'PENDING' }] }],
    ['refund approved', { refunds: [{ status: 'APPROVED' }] }],
    ['refund completed', { refunds: [{ status: 'COMPLETED' }] }],
    ['a status this code has never heard of', { status: 'PAYMENT_STARTED' }],
  ])('never releases an order that is %s', async (_label, over) => {
    store.orders = [order(over)];
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toEqual([]);
  });

  it('still refuses those orders when the database query itself leaks them', async () => {
    store.leaky = true;
    store.orders = [
      order({ id: 1, status: 'PENDING', paid_at: null }),
      order({ id: 2, is_demo: true }),
      order({ id: 3, cancelled_at: new Date() }),
      order({ id: 4, refunds: [{ status: 'PROCESSING' }] }),
      order({ id: 5, paid_at: new Date('2026-11-01T00:00:00Z') }),
      order({ id: 6 }),
    ];
    const events = (await claim()).events;
    expect(events.map((event) => event.transactionId)).toEqual([ga.googleAnalyticsTransactionId(6)]);
  });

  it('a refund that was turned down does not block the purchase', async () => {
    store.orders = [order({ refunds: [{ status: 'REJECTED' }] })];
    expect((await claim()).events).toHaveLength(1);
  });

  it('skips an order whose stored amount or currency is unusable instead of guessing', async () => {
    store.orders = [order({ id: 1, currency: 'naira' }), order({ id: 2, total_amount: 'abc' }), order({ id: 3, total_amount: '-5' }), order({ id: 4, currency: '' })];
    expect((await claim()).events).toEqual([]);
  });

  it('asks the database only for the caller\'s own paid, non-demo, non-cancelled, non-refunded orders', async () => {
    store.orders = [order({ customer_id: 8 })];
    expect((await claim()).events).toEqual([]);
    expect(store.orderQueries[0].where).toMatchObject({
      customer_id: USER_ID,
      is_demo: false,
      cancelled_at: null,
      status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] },
      refunds: { none: { status: { notIn: ['REJECTED'] } } },
    });
  });
});

describe('claim: nothing personal or internal leaves the server', () => {
  it('sends a digest instead of the order id, number or payment reference, and no customer details', async () => {
    store.orders = [order()];
    const result = await claim();
    const wire = JSON.stringify(result);
    for (const forbidden of ['WMPC-ORDER-000100', 'PSK_live_reference_abc', 'ada@example.com', '+2348012345678', 'Ada Obi', '1 Marina Road', 'customer', 'shipping_address', 'payment_reference', 'order_number']) {
      expect(wire).not.toContain(forbidden);
    }
    expect(result.events[0].transactionId).toMatch(/^wmpc\.[0-9a-f]{24}$/);
    expect(result.events[0].transactionId).not.toContain('100');
    // Only the documented keys exist on the event and on its items.
    expect(Object.keys(result.events[0]).sort()).toEqual(['currency', 'event', 'eventId', 'items', 'shipping', 'tax', 'transactionId', 'value']);
    expect(Object.keys(result.events[0].items![0]).sort()).toEqual(['itemBrand', 'itemCategory', 'itemId', 'itemName', 'price', 'quantity']);
  });

  it('the transaction id is stable, differs per order and cannot be reversed by reading it', () => {
    expect(ga.googleAnalyticsTransactionId(100)).toBe(ga.googleAnalyticsTransactionId(100));
    expect(ga.googleAnalyticsTransactionId(100)).not.toBe(ga.googleAnalyticsTransactionId(101));
  });

  it.each([
    ['an unreadable price', { unit_price: 'x' }],
    ['a negative price', { unit_price: '-1' }],
    ['a missing price', { unit_price: null }],
    ['a zero quantity', { quantity: 0 }],
    ['a fractional quantity', { quantity: 1.5 }],
    ['an empty name', { product_name: '   ' }],
    ['a name that is not text', { product_name: 42 }],
    ['a product id of zero', { product_id: 0 }],
    ['a product id that is not a whole number', { product_id: 5.5 }],
  ])('drops a line with %s rather than sending it', async (_label, over) => {
    const good = { id: 2, product_id: 56, product_name: 'Good line', quantity: 1, unit_price: '10', product: null };
    const bad = { id: 1, product_id: 55, product_name: 'Bad line', quantity: 1, unit_price: '10', product: null, ...over };
    store.orders = [order({ items: [bad, good] })];
    const [event] = (await claim()).events;
    expect(event.items).toEqual([{ itemId: '56', itemName: 'Good line', quantity: 1, price: 10, itemBrand: 'Ada Fabrics' }]);
  });

  it('caps the item list', async () => {
    const lines = Array.from({ length: 230 }, (_unused, index) => ({ id: index + 1, product_id: index + 1, product_name: `Item ${index + 1}`, quantity: 1, unit_price: '10', product: null }));
    store.orders = [order({ items: lines })];
    const [event] = (await claim()).events;
    expect(event.items).toHaveLength(200);
    expect(event.items![0]).toEqual({ itemId: '1', itemName: 'Item 1', quantity: 1, price: 10, itemBrand: 'Ada Fabrics' });
  });

  it('still reports the sale when no line is usable: the order total does not depend on the item list', async () => {
    store.orders = [order({ items: [{ id: 1, product_id: 55, product_name: '', quantity: 1, unit_price: '10', product: null }] })];
    const [event] = (await claim()).events;
    expect(event).toMatchObject({ event: 'purchase', value: 15000.5, currency: 'NGN', items: [] });
  });
});

describe('claim: only activity after consent, after activation and recent enough', () => {
  it('never releases an order paid before the account consented', async () => {
    store.orders = [order({ paid_at: new Date('2026-11-09T09:59:59.000Z') })];
    expect((await claim()).events).toEqual([]);
  });

  it('never releases an order paid before this device opted in, even if the account consented earlier', async () => {
    store.orders = [order({ paid_at: new Date('2026-11-10T08:00:00.000Z') })];
    const result = await claim({ deviceConsent: { ...DEVICE, grantedAt: '2026-11-10T08:30:00.000Z' } });
    expect(result.events).toEqual([]);
  });

  it('never releases an order paid before tracking was switched on for this Measurement ID', async () => {
    store.setting = stored({ activatedAt: '2026-11-10T10:00:00.000Z' });
    store.orders = [order({ paid_at: new Date('2026-11-10T09:00:00.000Z') })];
    expect((await claim()).events).toEqual([]);
  });

  it('drops an order older than the maximum age instead of reporting it late', async () => {
    store.consents = { google_analytics_measurement: accountConsent({ granted_at: new Date('2026-11-01T00:00:00Z') }) };
    store.orders = [order({ paid_at: new Date('2026-11-07T11:59:59.000Z') })];
    expect((await claim({ deviceConsent: { ...DEVICE, grantedAt: '2026-11-01T00:00:00.000Z' } })).events).toEqual([]);
  });

  it('the floor is the latest of activation, consent and maximum age', () => {
    const settings = ga.normalizeGoogleAnalyticsSettings(stored().value);
    expect(ga.googleAnalyticsEventFloor(settings, NOW, CONSENT_AT)?.toISOString()).toBe(CONSENT_AT.toISOString());
    expect(ga.googleAnalyticsEventFloor(settings, NOW, new Date('2026-10-01T00:00:00Z'))?.toISOString()).toBe('2026-11-07T12:00:00.000Z');
    expect(ga.googleAnalyticsEventFloor(settings, NOW, null)).toBeNull();
    expect(ga.googleAnalyticsEventFloor(ga.defaultGoogleAnalyticsSettings(), NOW, CONSENT_AT)).toBeNull();
  });
});

describe('claim: each event is released exactly once', () => {
  it('a refresh, another tab or another device gets nothing the second time', async () => {
    store.orders = [order()];
    expect((await claim()).events).toHaveLength(1);
    expect((await claim()).events).toEqual([]);
    expect((await claim({ now: new Date(NOW.getTime() + 3_600_000) })).events).toEqual([]);
    expect(store.auditLog).toHaveLength(1);
  });

  it('takes the per-user lock before it reads the orders it releases, and records the release in the same transaction', async () => {
    store.orders = [order()];
    await claim();
    expect(store.transactions).toEqual([
      ['user.findUnique'],
      // step 1: the consent, then which orders there could be at all
      ['consent.findFirst', 'order.findMany', 'refund.findMany'],
      // step 2: pharmacy screening, before anything is looked up or recorded as released —
      // and before it reads anything, the question whether it can see every tenant's records
      ['visibility', 'pharmacyOrder.findMany', 'orderItem.findMany', 'medicine.findMany'],
      // step 3: the consent again, the lock, the orders, what was released before, the release
      ['consent.findFirst', 'advisory_lock', 'order.findMany', 'refund.findMany', 'audit.findMany', 'audit.createMany'],
    ]);
  });

  // Each transaction holds a database connection. A request that asks for a
  // second one while it holds the first can starve the pool: with as many
  // requests waiting behind the per-user lock as the pool has connections,
  // the one that holds the lock never gets its second connection. That
  // happened when 40 claims were fired at a real database at once.
  it('never has two transactions open at once — it does not ask for a second connection while it holds one', async () => {
    store.orders = [order(), order({ id: 101, items: [{ id: 2, product_id: 77, product_name: 'Cough syrup', quantity: 1, unit_price: '900.00' }] })];
    store.refunds = [refund()];
    store.auditLog = [{ action_type: 'google_analytics_event_released', entity_type: 'order', entity_id: 100 }];
    store.medicineProductIds = [77];
    await claim();
    expect(store.transactions.length).toBe(4);
    expect(store.maxOpen).toBe(1);
  });

  it('…and not when the screening fails, or when nothing qualifies', async () => {
    store.orders = [order()];
    store.failOn = 'medicine.findMany';
    await expect(claim()).rejects.toThrow('simulated failure');
    expect(store.maxOpen).toBe(1);
    store.failOn = null;
    store.orders = [];
    await claim();
    expect(store.maxOpen).toBe(1);
  });

  it('reads only the screened orders in the transaction that releases them', async () => {
    store.orders = [order(), order({ id: 101 }), order({ id: 102 })];
    store.pharmacyOrderIds = [101];
    await claim();
    const [scan, release] = store.orderQueries;
    expect(scan.where.id).toBeUndefined();
    expect(scan.select).toEqual({ id: true });
    expect([...release.where.id.in].sort()).toEqual([100, 102]);
    // …and only refunds of screened orders.
    const [refundScan, refundRelease] = store.refundQueries;
    expect(refundScan.where.order_id).toBeUndefined();
    expect(refundScan.select).toEqual({ order_id: true });
    expect([...refundRelease.where.order_id.in].sort()).toEqual([100, 102]);
    // Both steps ask for the same orders and refunds otherwise.
    const { id: _id, ...releaseWhere } = release.where;
    expect(releaseWhere).toEqual(scan.where);
    const { order_id: _orderId, ...refundReleaseWhere } = refundRelease.where;
    expect(refundReleaseWhere).toEqual(refundScan.where);
  });

  it('a refund whose order was not screened is not released, whatever the query returns', async () => {
    store.orders = [order()];
    store.auditLog = [{ action_type: 'google_analytics_event_released', entity_type: 'order', entity_id: 777 }];
    // Another request, between step 2 and step 3: a completed refund appears for an order this claim never screened.
    store.meanwhile['advisory_lock'] = () => {
      store.refunds.push(refund({ id: 950, order_id: 777, order: { id: 777, currency: 'NGN', is_demo: false, customer_id: USER_ID } }));
    };
    store.leaky = true;
    const { events } = await claim();
    expect(events.map((event) => event.event)).toEqual(['purchase']);
    expect(store.auditLog.map((row) => `${row.entity_type}:${row.entity_id}`)).toEqual(['order:777', 'order:100']);
  });

  it.each([
    ['there is nothing to report', () => { /* no orders */ }],
    ['every order found is a pharmacy order', () => { store.orders = [order({ id: 400 }), order({ id: 401 })]; store.pharmacyOrderIds = [400, 401]; }],
  ])('takes no lock and opens no release transaction when %s', async (_label, arrange) => {
    arrange();
    expect(await claim()).toEqual({ status: 'ok', consent: 'granted', events: [] });
    expect(store.calls).not.toContain('advisory_lock');
    expect(store.calls.filter((call) => call === 'consent.findFirst')).toHaveLength(1);
    expect(store.calls).not.toContain('audit.findMany');
  });

  it('an order paid after the screening is not released by this claim — it has not been screened — and is by the next', async () => {
    store.orders = [order()];
    // Another request, between step 2 and step 3: a new paid order appears.
    store.meanwhile['advisory_lock'] = () => { store.orders.push(order({ id: 555 })); };
    store.leaky = true; // whatever the query returns
    const first = await claim();
    expect(first.events.map((event) => event.transactionId)).toEqual([ga.googleAnalyticsTransactionId(100)]);
    expect(store.auditLog.map((row) => row.entity_id)).toEqual([100]);
    store.leaky = false;
    const second = await claim();
    expect(second.events.map((event) => event.transactionId)).toEqual([ga.googleAnalyticsTransactionId(555)]);
  });

  it('a pharmacy order paid after the screening is not released either — not by this claim, not by the next', async () => {
    store.orders = [order()];
    store.meanwhile['advisory_lock'] = () => { store.orders.push(order({ id: 556 })); store.pharmacyOrderIds = [556]; };
    store.leaky = true;
    expect((await claim()).events).toHaveLength(1);
    store.leaky = false;
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog.map((row) => row.entity_id)).toEqual([100]);
  });

  it('consent withdrawn while the orders were being screened: nothing is released and nothing recorded', async () => {
    store.orders = [order()];
    store.meanwhile['medicine.findMany'] = () => { store.consents.google_analytics_measurement = accountConsent({ status: 'REVOKED' }); };
    const result = await claim();
    expect(result).toEqual({ status: 'consent_required', consent: 'withdrawn', events: [] });
    expect(store.auditLog).toEqual([]);
    expect(store.calls).not.toContain('advisory_lock');
  });

  it('an order cancelled while the orders were being screened is not released', async () => {
    store.orders = [order()];
    store.meanwhile['medicine.findMany'] = () => { store.orders[0].cancelled_at = new Date('2026-11-10T11:59:00.000Z'); };
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toEqual([]);
    // The lock was taken and the orders read again; with nothing left, nothing more is asked of the database.
    expect(store.transactions[store.transactions.length - 1]).toEqual(['consent.findFirst', 'advisory_lock', 'order.findMany', 'refund.findMany']);
  });

  it('releases nothing and records nothing if recording the release fails', async () => {
    store.orders = [order()];
    store.failOn = 'audit.createMany';
    await expect(claim()).rejects.toThrow('simulated failure');
    expect(store.auditLog).toEqual([]);
    store.failOn = null;
    expect((await claim()).events).toHaveLength(1);
  });

  it('records what was disclosed, to which Measurement ID and under which consent — with no item names or customer data', async () => {
    store.orders = [order()];
    await claim();
    expect(store.auditLog).toEqual([{
      tenant_id: 3,
      user_id: USER_ID,
      role: 'CUSTOMER',
      action_type: 'google_analytics_event_released',
      entity_type: 'order',
      entity_id: 100,
      metadata: {
        event: 'purchase',
        eventId: ga.googleAnalyticsEventId('purchase', 100),
        transactionId: ga.googleAnalyticsTransactionId(100),
        measurementId: MEASUREMENT_ID,
        value: 15000.5,
        currency: 'NGN',
        itemCount: 1,
        consent: {
          type: 'google_analytics_measurement',
          policyVersion: 1,
          account: { recordId: 31, version: 1, grantedAt: CONSENT_AT.toISOString() },
          device: { grantedAt: DEVICE.grantedAt, policyVersion: 1 },
          effectiveFrom: CONSENT_AT.toISOString(),
        },
      },
    }]);
    expect(JSON.stringify(store.auditLog)).not.toContain('Ankara');
  });

  it('runs in the caller\'s own tenant, and as a platform account when the caller has none', async () => {
    store.orders = [order()];
    await claim();
    expect(store.contexts[1]).toMatchObject({ tenantId: 3, userId: USER_ID, platformRole: null, serviceIdentity: 'googleAnalytics.service' });
    store.user = { id: USER_ID, tenant_id: null, role: { name: 'CUSTOMER' } };
    store.contexts = [];
    store.auditLog = [];
    await claim();
    expect(store.contexts[1]).toMatchObject({ tenantId: null, platformRole: 'SUPER_ADMIN' });
    expect(store.auditLog[0]).not.toHaveProperty('tenant_id');
  });

  it('hands out at most 20 events per call, oldest first, and the rest on the next call', async () => {
    store.orders = Array.from({ length: 25 }, (_unused, index) => order({ id: 200 + index, items: [] }));
    const first = await claim();
    expect(first.events).toHaveLength(20);
    expect(first.events[0].transactionId).toBe(ga.googleAnalyticsTransactionId(200));
    const second = await claim();
    expect(second.events).toHaveLength(5);
    expect((await claim()).events).toEqual([]);
  });

  it('returns an empty result for an account that no longer exists', async () => {
    store.user = null;
    store.orders = [order()];
    expect(await claim()).toEqual({ status: 'ok', consent: 'unknown', events: [] });
  });
});

describe('claim: refunds', () => {
  const released = () => ({ action_type: 'google_analytics_event_released', entity_type: 'order', entity_id: 100 });

  it('releases a completed refund for an order whose purchase was reported, with the stored amount and the order\'s currency', async () => {
    store.auditLog = [released()];
    store.orders = [order({ status: 'REFUNDED', refunds: [{ status: 'COMPLETED' }] })];
    store.refunds = [refund()];
    const result = await claim();
    expect(result.events).toEqual([{
      event: 'refund',
      eventId: ga.googleAnalyticsEventId('refund', 900),
      transactionId: ga.googleAnalyticsTransactionId(100),
      value: 15000.5,
      currency: 'NGN',
    }]);
    expect(JSON.stringify(result)).not.toContain('+2348012345678');
  });

  it('releases the refunds of several orders in one claim, oldest first — every refunded order is looked at, not just the latest', async () => {
    const refunded = (id: number) => order({ id, status: 'REFUNDED', refunds: [{ status: 'COMPLETED' }] });
    const refundOf = (id: number, orderId: number, at: string) => refund({ id, order_id: orderId, updated_at: new Date(at), order: { id: orderId, currency: 'NGN', is_demo: false, customer_id: USER_ID } });
    store.orders = [refunded(100), refunded(101), refunded(102)];
    store.auditLog = [100, 101, 102].map((entity_id) => ({ action_type: 'google_analytics_event_released', entity_type: 'order', entity_id }));
    store.refunds = [refundOf(900, 100, '2026-11-10T10:00:00.000Z'), refundOf(901, 101, '2026-11-10T10:30:00.000Z'), refundOf(902, 102, '2026-11-10T11:00:00.000Z')];
    const { events } = await claim();
    expect(events.map((event) => [event.event, event.transactionId])).toEqual([
      ['refund', ga.googleAnalyticsTransactionId(100)],
      ['refund', ga.googleAnalyticsTransactionId(101)],
      ['refund', ga.googleAnalyticsTransactionId(102)],
    ]);
    // Step 1 asked for the refunded orders' ids, up to the scan limit, and all three were screened.
    expect(store.refundQueries[0].take).toBe(ga.GOOGLE_ANALYTICS_SCAN_LIMIT);
    expect(store.orderQueries[0].take).toBe(ga.GOOGLE_ANALYTICS_SCAN_LIMIT);
    expect([...store.screeningQueries[0].args.where.order_id.in].sort()).toEqual([100, 101, 102]);
  });

  it('never releases a refund for a purchase that was not reported: it would subtract revenue that was never added', async () => {
    store.orders = [order({ status: 'REFUNDED', refunds: [{ status: 'COMPLETED' }] })];
    store.refunds = [refund()];
    expect((await claim()).events).toEqual([]);
  });

  it.each(['PENDING', 'APPROVED', 'PROCESSING', 'REJECTED'])('never releases a refund that is only %s', async (status) => {
    store.auditLog = [released()];
    store.leaky = true;
    store.refunds = [refund({ status })];
    expect((await claim()).events).toEqual([]);
  });

  it('never releases a refund completed before consent, or for a demo order', async () => {
    store.auditLog = [released()];
    store.leaky = true;
    store.refunds = [
      refund({ id: 901, updated_at: new Date('2026-11-09T09:00:00Z') }),
      refund({ id: 902, order: { id: 100, currency: 'NGN', is_demo: true, customer_id: USER_ID } }),
    ];
    expect((await claim()).events).toEqual([]);
  });

  it('releases a refund once', async () => {
    store.auditLog = [released()];
    store.refunds = [refund()];
    expect((await claim()).events).toHaveLength(1);
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog.filter((row) => row.entity_type === 'refund')).toHaveLength(1);
  });

  it('a purchase and a later refund on the same order share one transaction id', async () => {
    store.orders = [order()];
    const purchase = (await claim()).events[0];
    store.orders = [order({ status: 'REFUNDED', refunds: [{ status: 'COMPLETED' }] })];
    store.refunds = [refund()];
    const refunded = (await claim()).events[0];
    expect(refunded.event).toBe('refund');
    expect(refunded.transactionId).toBe(purchase.transactionId);
  });
});

describe('pharmacy and healthcare purchases are never reported', () => {
  // On this platform a medicine is an ordinary product and a pharmacy order an
  // ordinary order, so without a check they would be reported like any other.
  const MEDICINE = 77;
  const pharmacyLine = { id: 9, product_id: MEDICINE, product_name: 'Amoxicillin 500mg capsules', quantity: 1, unit_price: '2500.00', product: { category: { name: 'Antibiotics' } } };

  it('an order the pharmacy holds a fulfilment record for is left out — no items, no value, no record of a release', async () => {
    store.orders = [order({ id: 200, items: [pharmacyLine] })];
    store.pharmacyOrderIds = [200];
    expect(await claim()).toEqual({ status: 'ok', consent: 'granted', events: [] });
    expect(store.auditLog).toEqual([]);
    expect(store.calls).not.toContain('audit.createMany');
  });

  it('so is an order containing a medicine, even when no fulfilment record exists', async () => {
    store.orders = [order({ id: 201, items: [pharmacyLine] })];
    store.medicineProductIds = [MEDICINE];
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toEqual([]);
  });

  it('one medicine is enough: the ordinary items in the same order are not reported either', async () => {
    store.orders = [order({ id: 202, items: [order().items[0], pharmacyLine] })];
    store.medicineProductIds = [MEDICINE];
    expect((await claim()).events).toEqual([]);
  });

  it('a medicine on a line that would not have been sent still excludes the order', async () => {
    // The claim reads a capped number of lines per order; the screen reads them all.
    store.orders = [order({ id: 203, allItems: [order().items[0], pharmacyLine] })];
    store.medicineProductIds = [MEDICINE];
    expect((await claim()).events).toEqual([]);
  });

  it('the customer\'s other orders are still reported, and nothing about the pharmacy order is in them', async () => {
    store.orders = [order({ id: 204, items: [pharmacyLine], total_amount: '2500.00' }), order({ id: 205 })];
    store.pharmacyOrderIds = [204];
    const { events } = await claim();
    expect(events.map((event) => event.transactionId)).toEqual([ga.googleAnalyticsTransactionId(205)]);
    expect(JSON.stringify(events)).not.toMatch(/Amoxicillin|Antibiotics|2500|"77"/);
    expect(store.auditLog.map((row) => row.entity_id)).toEqual([205]);
  });

  it('a refund of a pharmacy order is not reported, even if a purchase was somehow recorded for it', async () => {
    store.orders = [order({ id: 206, status: 'REFUNDED', refunds: [{ status: 'COMPLETED' }], items: [pharmacyLine] })];
    store.refunds = [refund({ id: 901, order_id: 206, order: { id: 206, currency: 'NGN', is_demo: false, customer_id: USER_ID } })];
    store.auditLog = [{ action_type: 'google_analytics_event_released', entity_type: 'order', entity_id: 206 }];
    store.pharmacyOrderIds = [206];
    expect((await claim()).events).toEqual([]);
    expect(store.auditLog).toHaveLength(1);
  });

  it('control: the same refund IS reported when the order is not a pharmacy order', async () => {
    store.orders = [order({ id: 206, status: 'REFUNDED', refunds: [{ status: 'COMPLETED' }] })];
    store.refunds = [refund({ id: 901, order_id: 206, order: { id: 206, currency: 'NGN', is_demo: false, customer_id: USER_ID } })];
    store.auditLog = [{ action_type: 'google_analytics_event_released', entity_type: 'order', entity_id: 206 }];
    expect((await claim()).events.map((event) => event.event)).toEqual(['refund']);
  });

  it.each(['pharmacyOrder.findMany', 'orderItem.findMany', 'medicine.findMany'])(
    'if the pharmacy records cannot be read (%s) nothing is released and nothing is recorded',
    async (step) => {
      store.orders = [order()];
      store.failOn = step;
      await expect(claim()).rejects.toThrow(/simulated failure/);
      expect(store.auditLog).toEqual([]);
      // …and the order is still there to be reported once the records can be read.
      store.failOn = null;
      expect((await claim()).events).toHaveLength(1);
    },
  );

  it('refuses to release when there are too many order lines to be sure', async () => {
    const lines = Array.from({ length: 20_000 }, (_, index) => ({ product_id: 1_000 + index }));
    store.orders = [order({ allItems: lines })];
    await expect(claim()).rejects.toThrow(/too many order lines/);
    expect(store.auditLog).toEqual([]);
  });

  it('looks at every order and refund found, in a read-only platform-wide context, and selects ids only', async () => {
    store.orders = [order({ id: 210 }), order({ id: 211 })];
    store.refunds = [refund({ id: 902, order_id: 212, order: { id: 212, currency: 'NGN', is_demo: false, customer_id: USER_ID } })];
    await claim();
    const [pharmacy, lines, medicines] = store.screeningQueries;
    expect(store.screeningQueries.map((query) => query.model)).toEqual(['healthcarePharmacyOrder', 'orderItem', 'healthcareMedicine']);
    expect([...pharmacy.args.where.order_id.in].sort()).toEqual([210, 211, 212]);
    expect([...lines.args.where.order_id.in].sort()).toEqual([210, 211, 212]);
    expect(medicines.args.where.product_id.in).toEqual([55]);
    expect(pharmacy.args.select).toEqual({ order_id: true });
    expect(lines.args.select).toEqual({ order_id: true, product_id: true });
    expect(medicines.args.select).toEqual({ product_id: true });
    // A medicine record belongs to the pharmacy's tenant: the customer's own context cannot be relied on to see it.
    for (const query of store.screeningQueries) {
      expect(query.context).toEqual({ tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'googleAnalytics.healthScreening', requestId: undefined });
    }
  });

  it('does not look anything up when there is nothing to report', async () => {
    expect((await claim()).events).toEqual([]);
    expect(store.screeningQueries).toEqual([]);
    expect(store.visibilityQueries).toEqual([]);
  });

  // The database decides whose rows a transaction may read, and when it
  // decides "not these" it does not fail: it returns fewer rows. A screening
  // that could not see the pharmacy's records would find nothing and clear
  // everything. On a real database, with the screening's rights taken away on
  // purpose, that is what happened: pharmacy orders were released, no error.
  describe('"nothing found" is accepted only from a lookup the database confirms can see every tenant', () => {
    it('asks the database first, in the screening\'s own transaction, before it reads a single record', async () => {
      store.orders = [order()];
      await claim();
      expect(store.visibilityQueries).toEqual([{
        sql: 'SELECT app_is_super_admin() AS sees_all',
        context: { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'googleAnalytics.healthScreening', requestId: undefined },
      }]);
      const screening = store.transactions.find((calls) => calls.includes('medicine.findMany'));
      expect(screening?.[0]).toBe('visibility');
    });

    it.each([
      ['says no', false],
      ['does not know (null)', null],
      ['answers with no row at all', 'no rows'],
      ['answers with something that is not "true"', 'true'],
      ['answers 1 instead of true', 1],
    ])('when the database %s, nothing is released, nothing is recorded, and no pharmacy record was read', async (_label, answer) => {
      store.orders = [order({ id: 301, items: [pharmacyLine] }), order({ id: 302 })];
      store.medicineProductIds = [MEDICINE];
      store.seesEveryTenant = answer;
      await expect(claim()).rejects.toThrow(/cannot see every tenant/);
      expect(store.auditLog).toEqual([]);
      expect(store.screeningQueries).toEqual([]);
      expect(store.calls).not.toContain('advisory_lock');
      // …and the ordinary order is still there to be reported once the database confirms.
      store.seesEveryTenant = undefined;
      expect((await claim()).events.map((event) => event.transactionId)).toEqual([ga.googleAnalyticsTransactionId(302)]);
    });

    it('when the question itself fails, nothing is released', async () => {
      store.orders = [order()];
      store.failOn = 'visibility';
      await expect(claim()).rejects.toThrow(/simulated failure/);
      expect(store.auditLog).toEqual([]);
    });

    it('control: the database\'s answer follows the context the lookup runs in — which is why the context is pinned above', async () => {
      store.orders = [order()];
      store.seesEveryTenant = undefined;
      expect((await claim()).events).toHaveLength(1);
      expect(store.visibilityQueries[0].context?.platformRole).toBe('SUPER_ADMIN');
    });
  });
});

describe('which products a browser must not name', () => {
  it('answers with the ids that have a medicine record, in the order asked', async () => {
    store.medicineProductIds = [12, 77];
    expect(await ga.screenGoogleAnalyticsProducts([55, 77, 12, 3])).toEqual({ restricted: [77, 12] });
    const [query] = store.screeningQueries;
    expect(query.model).toBe('healthcareMedicine');
    expect(query.args).toEqual({ where: { product_id: { in: [55, 77, 12, 3] } }, select: { product_id: true } });
    expect(query.context).toMatchObject({ tenantId: null, platformRole: 'SUPER_ADMIN', serviceIdentity: 'googleAnalytics.healthScreening' });
  });

  it('says nothing is restricted when none of them is a medicine', async () => {
    expect(await ga.screenGoogleAnalyticsProducts([55, 56])).toEqual({ restricted: [] });
  });

  it('every kind of pharmacy product counts: the answer does not depend on type or listing state', async () => {
    store.medicineProductIds = [77];
    await ga.screenGoogleAnalyticsProducts([77]);
    expect(Object.keys(store.screeningQueries[0].args.where)).toEqual(['product_id']);
  });

  it('fails closed — "all of them" — when the records cannot be read', async () => {
    store.failOn = 'medicine.findMany';
    expect(await ga.screenGoogleAnalyticsProducts([55, 56])).toEqual({ restricted: [55, 56] });
  });

  it('asks the database whether this lookup may see every tenant\'s records, before it reads any', async () => {
    store.medicineProductIds = [77];
    await ga.screenGoogleAnalyticsProducts([55, 77]);
    expect(store.visibilityQueries).toEqual([{
      sql: 'SELECT app_is_super_admin() AS sees_all',
      context: { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'googleAnalytics.healthScreening', requestId: undefined },
    }]);
    expect(store.calls).toEqual(['visibility', 'medicine.findMany']);
    expect(store.maxOpen).toBe(1);
  });

  it.each([
    ['says no', false],
    ['does not know (null)', null],
    ['answers with no row at all', 'no rows'],
    ['answers 1 instead of true', 1],
  ])('fails closed — "all of them" — when the database %s: a lookup that cannot see the pharmacy\'s records clears nothing', async (_label, answer) => {
    store.medicineProductIds = [77];
    store.seesEveryTenant = answer;
    expect(await ga.screenGoogleAnalyticsProducts([55, 77, 56])).toEqual({ restricted: [55, 77, 56] });
    expect(store.screeningQueries).toEqual([]);
  });

  it('fails closed when the question itself fails', async () => {
    store.failOn = 'visibility';
    expect(await ga.screenGoogleAnalyticsProducts([55, 56])).toEqual({ restricted: [55, 56] });
  });

  it.each([
    ['tracking is switched off', { enabled: false }],
    ['there is no Measurement ID', { measurementId: '' }],
  ])('answers "all of them" without reading anything when %s', async (_label, over) => {
    store.setting = stored(over);
    expect(await ga.screenGoogleAnalyticsProducts([55, 56])).toEqual({ restricted: [55, 56] });
    expect(store.screeningQueries).toEqual([]);
  });

  it('ignores anything that is not a product id, asks about each id once, and at most 100', async () => {
    expect(await ga.screenGoogleAnalyticsProducts([])).toEqual({ restricted: [] });
    expect(await ga.screenGoogleAnalyticsProducts([0, -4, 1.5, Number.NaN, '7' as unknown as number])).toEqual({ restricted: [] });
    expect(store.screeningQueries).toEqual([]);

    await ga.screenGoogleAnalyticsProducts([5, 5, 6, 5]);
    expect(store.screeningQueries[0].args.where.product_id.in).toEqual([5, 6]);

    store.screeningQueries = [];
    await ga.screenGoogleAnalyticsProducts(Array.from({ length: 250 }, (_, index) => index + 1));
    expect(store.screeningQueries[0].args.where.product_id.in).toHaveLength(ga.GOOGLE_ANALYTICS_SCREEN_MAX_PRODUCTS);
    expect(ga.GOOGLE_ANALYTICS_SCREEN_MAX_PRODUCTS).toBe(100);
  });
});

describe('the consent purpose is registered and separate', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');

  it('is its own Consent Center type on the server', () => {
    const source = read('src/services/consentPrivacy.service.ts');
    const list = source.match(/export const CONSENT_TYPES = \[([^\]]+)\]/)?.[1] ?? '';
    expect(list).toContain("'google_analytics_measurement'");
    expect(list).toContain("'advertising_measurement'");
    expect(list).toContain("'marketing'");
    expect(ga.GOOGLE_ANALYTICS_CONSENT_TYPE).toBe('google_analytics_measurement');
  });

  it('nothing that sends marketing messages reads the analytics consent', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (entry.name.endsWith('.ts') && fs.readFileSync(full, 'utf8').includes('google_analytics_measurement')) offenders.push(path.relative(path.resolve('src'), full).split(path.sep).join('/'));
      }
    };
    walk(path.resolve('src'));
    expect(offenders.sort()).toEqual(['services/consentPrivacy.service.ts', 'services/googleAnalytics.service.ts']);
  });
});
