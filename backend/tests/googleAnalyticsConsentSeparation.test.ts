// ============================================================
// WMPC — analytics consent is its own purpose, and the Google
// Analytics integration is independent of the Meta Pixel and the
// TikTok Pixel integrations.
//
// Owner decision of 2026-11-10 (made for the Meta Pixel and applied
// here): a measurement consent must never authorise email, SMS, push
// or WhatsApp marketing. This suite runs the REAL marketing gate
// (campaign.service) and the REAL assistant tool
// (aiAgentRuntime.service) against an account whose only granted
// consent is `google_analytics_measurement`, and expects a refusal on every
// channel.
//
// It also pins three things that keep the measurement integrations
// apart:
//   • consenting to one is not consenting to another;
//   • no service imports another, and no two share a setting, an audit
//     action, a lock or an event id;
//   • the two rules both rely on (what a verified paid order is, what
//     a usable device opt-in is) are written out in each service, and
//     must give the same answer — compared here case by case.
//
// The claim-level proof that marketing / advertising / generic cookie
// consent does not release a Google Analytics event is in
// googleAnalytics.service.test.ts ("reads the analytics consent only").
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, any>;

const store = vi.hoisted(() => ({
  consents: [] as Row[],
  queries: [] as Row[],
}));

/** A consent table that answers the two query shapes the marketing code uses. */
const consentRecord = {
  findMany: async ({ where }: Row) => {
    store.queries.push(where);
    const types: string[] = where.consent_type?.in ?? [where.consent_type];
    return store.consents.filter((row) => row.user_id === where.user_id && types.includes(row.consent_type));
  },
  findFirst: async ({ where }: Row) => {
    store.queries.push(where);
    return store.consents.find((row) => row.user_id === where.user_id && row.consent_type === where.consent_type) ?? null;
  },
};

vi.mock('../src/config/database.js', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  withTenantContext: async (_ctx: unknown, callback: (db: unknown) => Promise<unknown>) => callback({ consentRecord }),
}));

const campaign = await import('../src/services/campaign.service.js');
const { CONSENT_TYPES } = await import('../src/services/consentPrivacy.service.js');
const ga = await import('../src/services/googleAnalytics.service.js');
const pixel = await import('../src/services/metaPixel.service.js');
const tiktok = await import('../src/services/tiktokPixel.service.js');
const { NotificationChannel } = await import('@prisma/client');

const USER_ID = 7;
const CHANNELS = Object.values(NotificationChannel) as string[];
const ANALYTICS = ga.GOOGLE_ANALYTICS_CONSENT_TYPE;
const granted = (consent_type: string): Row => ({
  id: 1, user_id: USER_ID, consent_type, status: 'GRANTED', expires_at: null, version: 1,
  granted_at: new Date('2026-11-01T00:00:00.000Z'), created_at: new Date('2026-11-01T00:00:00.000Z'),
});

const read = (file: string) => fs.readFileSync(path.resolve(file), 'utf8');

/** Every server file of the Google Ads integration (on main since PR #188). Paths relative to src. */
const GOOGLE_ADS_SOURCES = [
  'controllers/googleAds.controller.ts',
  'services/advertisingMeasurement.shared.ts',
  'services/googleAds/googleAds.conversions.ts',
  'services/googleAds/googleAds.oauth.ts',
  'services/googleAds/googleAds.settings.ts',
  'services/googleAds/googleAds.worker.ts',
];

/** Every .ts file under src whose text matches. Paths relative to src. */
function sourcesMatching(pattern: RegExp): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts') && pattern.test(fs.readFileSync(full, 'utf8'))) out.push(path.relative(path.resolve('src'), full).replace(/\\/g, '/'));
    }
  };
  walk(path.resolve('src'));
  return out.sort();
}

beforeEach(() => {
  store.consents = [];
  store.queries = [];
});

describe('analytics consent never authorises marketing messages', () => {
  it('covers every channel the platform can send on', () => {
    expect([...CHANNELS].sort()).toEqual(['EMAIL', 'IN_APP', 'PUSH', 'SMS', 'WHATSAPP']);
  });

  it.each(CHANNELS)('%s: an account that accepted only analytics cookies has NO marketing consent', async (channel) => {
    store.consents = [granted(ANALYTICS)];
    const consent = await campaign.marketingConsentState(USER_ID, channel);
    expect(consent).toBe('unset');
    // …and with no other signal, the marketing send is refused.
    expect(campaign.marketingSendAllowed({ channel, marketing: true, preference: null, consent })).toBe(false);
    // The record was never even asked for.
    expect(store.queries).toEqual([{ user_id: USER_ID, consent_type: { in: ['marketing', channel.toLowerCase()] } }]);
  });

  it.each(CHANNELS)('%s: control — the same gate does open for a real marketing consent', async (channel) => {
    store.consents = [granted('marketing')];
    const consent = await campaign.marketingConsentState(USER_ID, channel);
    expect(consent).toBe('granted');
    expect(campaign.marketingSendAllowed({ channel, marketing: true, preference: null, consent })).toBe(true);
  });

  it('withdrawing analytics consent does not withdraw marketing, and accepting it does not restore a withdrawn one', async () => {
    store.consents = [granted('marketing'), { ...granted(ANALYTICS), status: 'REVOKED' }];
    expect(await campaign.marketingConsentState(USER_ID, 'EMAIL')).toBe('granted');
    store.consents = [{ ...granted('marketing'), status: 'REVOKED' }, granted(ANALYTICS)];
    expect(await campaign.marketingConsentState(USER_ID, 'EMAIL')).toBe('revoked');
  });

  it('no channel name can be mistaken for the analytics type', () => {
    // The gate looks up `marketing` plus the lower-cased channel name.
    expect(CHANNELS.map((channel) => channel.toLowerCase())).not.toContain(ANALYTICS);
    expect(ANALYTICS).toBe('google_analytics_measurement');
  });

  it('the assistant\'s campaign tool reports "no marketing consent" for such an account', async () => {
    const { WMPC_AGENT_TOOLS } = await import('../src/services/aiAgentRuntime.service.js');
    const tool = WMPC_AGENT_TOOLS.find((item) => item.name === 'campaign.consent_status')!;
    expect(tool).toBeDefined();
    store.consents = [granted(ANALYTICS)];
    const result = await tool.execute({ userId: USER_ID }, {} as never, { consentRecord } as never) as Row;
    expect(result).toMatchObject({ userId: USER_ID, granted: false, status: 'MISSING' });
    expect(store.queries).toEqual([{ user_id: USER_ID, consent_type: 'marketing' }]);
  });
});

describe('four purposes, four consent types', () => {
  it('are all registered in the Consent Center, as separate entries', () => {
    const purposes = ['marketing', pixel.META_PIXEL_CONSENT_TYPE, tiktok.TIKTOK_PIXEL_CONSENT_TYPE, ANALYTICS];
    for (const type of purposes) expect(CONSENT_TYPES).toContain(type);
    expect(new Set(purposes).size).toBe(4);
    expect(new Set(CONSENT_TYPES).size).toBe(CONSENT_TYPES.length);
  });

  it('registering the analytics type removed nothing a customer could record before', () => {
    // The list exactly as it stands on main without this integration (9200e95,
    // which already has the TikTok Pixel's type), in order.
    expect(CONSENT_TYPES.filter((type) => type !== ANALYTICS)).toEqual([
      'cookie', 'marketing', 'email', 'sms', 'push', 'whatsapp', 'ai_personalization', 'data_sharing', 'advertising_measurement',
      'tiktok_measurement',
    ]);
    expect(CONSENT_TYPES).toHaveLength(11);
  });

  it('only the Google Analytics service reads the analytics type', () => {
    // consentPrivacy.service.ts only lists it as a type a customer may record.
    expect(sourcesMatching(/google_analytics_measurement|GOOGLE_ANALYTICS_CONSENT_TYPE/)).toEqual(['services/consentPrivacy.service.ts', 'services/googleAnalytics.service.ts']);
  });

  it('the Google Analytics service reads no other consent type', () => {
    const source = read('src/services/googleAnalytics.service.ts');
    const lookups = (source.match(/consent_type:\s*[^,}\n]+/g) ?? []).map((lookup) => lookup.trim());
    expect(lookups).toEqual(['consent_type: GOOGLE_ANALYTICS_CONSENT_TYPE']);
    expect(source).not.toMatch(/advertising_measurement|tiktok_measurement|['"]marketing['"]|['"]cookie['"]/);
  });

  it('accepting analytics cookies is not consent to the Meta Pixel: that service still reads only its own type', () => {
    const source = read('src/services/metaPixel.service.ts');
    const lookups = (source.match(/consent_type:\s*[^,}\n]+/g) ?? []).map((lookup) => lookup.trim());
    expect(lookups).toEqual(['consent_type: META_PIXEL_CONSENT_TYPE']);
    expect(source).not.toMatch(/google_analytics_measurement|google/i);
  });

  it('nor is it consent to the TikTok Pixel: that service, too, reads only its own type', () => {
    const source = read('src/services/tiktokPixel.service.ts');
    const lookups = (source.match(/consent_type:\s*[^,}\n]+/g) ?? []).map((lookup) => lookup.trim());
    expect(lookups).toEqual(['consent_type: TIKTOK_PIXEL_CONSENT_TYPE']);
    expect(source).not.toMatch(/google_analytics_measurement|google/i);
  });

  it('nor is it consent to Google Ads: its services read only the advertising type (the one the Meta Pixel uses)', () => {
    const lookups = GOOGLE_ADS_SOURCES
      .flatMap((file) => read(path.join('src', file)).match(/consent_type:\s*[^,}\n]+/g) ?? [])
      .map((lookup) => lookup.trim());
    expect(lookups.length).toBeGreaterThan(0);
    expect([...new Set(lookups)]).toEqual(['consent_type: ADVERTISING_MEASUREMENT_CONSENT_TYPE']);
    expect(read('src/services/advertisingMeasurement.shared.ts')).toContain("ADVERTISING_MEASUREMENT_CONSENT_TYPE = 'advertising_measurement'");
    // No Google Ads source names the analytics type, or Google Analytics at all.
    for (const file of GOOGLE_ADS_SOURCES) expect(read(path.join('src', file)), file).not.toMatch(/google_analytics_measurement|google[-_ ]?analytics/i);
  });
});

describe('the measurement integrations are independent of each other', () => {
  it('no service imports another', () => {
    for (const file of ['googleAnalytics.service.ts', 'googleAnalyticsReporting.service.ts']) {
      const source = read(path.join('src/services', file));
      expect(source, file).not.toMatch(/(from\s+|import\()\s*['"][^'"]*(metaPixel|tiktokPixel)/i);
      // Nor does it use anything of theirs by name (a comment may mention them).
      expect(source, file).not.toMatch(/\b(META_PIXEL|TIKTOK_PIXEL)_[A-Z_]+\b|\b(metaPixel|tiktokPixel|tikTokPixel)[A-Za-z]*\(/);
    }
    for (const file of ['metaPixel.service.ts', 'tiktokPixel.service.ts']) {
      expect(read(path.join('src/services', file)), file).not.toMatch(/(from\s+|import\()\s*['"][^'"]*googleAnalytics/i);
    }
  });

  it('nor does Google Analytics import Google Ads, or Google Ads import Google Analytics', () => {
    // Both talk to Google, and in the browser they share Google's tag — on the server they share nothing.
    for (const file of ['googleAnalytics.service.ts', 'googleAnalyticsReporting.service.ts']) {
      const source = read(path.join('src/services', file));
      expect(source, file).not.toMatch(/(from\s+|import\()\s*['"][^'"]*(googleAds|advertisingMeasurement)/i);
      expect(source, file).not.toMatch(/\b(GOOGLE_ADS|ADVERTISING_MEASUREMENT)_[A-Z_]+\b|\bgoogleAds[A-Za-z]*\(/);
    }
    expect(GOOGLE_ADS_SOURCES).toHaveLength(6);
    for (const file of GOOGLE_ADS_SOURCES) {
      expect(read(path.join('src', file)), file).not.toMatch(/(from\s+|import\()\s*['"][^'"]*googleAnalytics/i);
    }
    // Their settings are separate platform settings, and neither can be written through the generic route.
    const adsKey = /GOOGLE_ADS_SETTING_KEY = '([a-z_]+)'/.exec(read('src/services/googleAds/googleAds.settings.ts'))?.[1];
    expect(adsKey).toBe('google_ads');
    expect(adsKey).not.toBe(ga.GOOGLE_ANALYTICS_SETTING_KEY);
    // Their service-account key and OAuth tokens are different secrets in the vault.
    expect(sourcesMatching(/google_analytics_service_account/)).toEqual(['services/googleAnalyticsReporting.service.ts']);
  });

  it('the Google Analytics services are imported only by the two controllers that serve them (and by each other)', () => {
    expect(sourcesMatching(/(from\s+|import\()\s*['"][^'"]*googleAnalytics(Reporting)?\.service/)).toEqual([
      'controllers/admin.controller.ts',
      'controllers/analytics.controller.ts',
      'services/googleAnalyticsReporting.service.ts',
    ]);
  });

  it('no order, payment, refund, wallet, sign-up, enquiry or review code knows the integration exists', () => {
    // Its events are derived afterwards from what these services stored; none of them calls it.
    for (const file of ['order.service.ts', 'paymentGateway.service.ts', 'refund.service.ts', 'wallet.service.ts', 'auth.service.ts', 'marketplaceRfq.service.ts', 'review.service.ts']) {
      expect(read(path.join('src/services', file)), file).not.toMatch(/google[-_ ]?analytics/i);
    }
    // More generally: nothing outside these files mentions it at all. (consentPrivacy.service.ts
    // names the consent type in the list of types a customer may record, and does nothing else with it.)
    expect(sourcesMatching(/google[-_]?analytics/i)).toEqual([
      'controllers/admin.controller.ts',
      'controllers/analytics.controller.ts',
      'routes/admin.routes.ts',
      'routes/analytics.routes.ts',
      'services/consentPrivacy.service.ts',
      'services/googleAnalytics.service.ts',
      'services/googleAnalyticsReporting.service.ts',
    ]);
    expect(read('src/services/consentPrivacy.service.ts').match(/google[-_]?analytics\w*/gi)).toEqual(['google_analytics_measurement']);
  });

  it('they use different settings, audit actions and event ids', () => {
    const distinct = (values: string[]) => expect(new Set(values).size, values.join(' / ')).toBe(values.length);
    distinct([ga.GOOGLE_ANALYTICS_SETTING_KEY, pixel.META_PIXEL_SETTING_KEY, tiktok.TIKTOK_PIXEL_SETTING_KEY, tiktok.TIKTOK_PIXEL_DIAGNOSTICS_KEY]);
    distinct([ga.GOOGLE_ANALYTICS_RELEASE_AUDIT_ACTION, pixel.META_PIXEL_RELEASE_AUDIT_ACTION, tiktok.TIKTOK_PIXEL_RELEASE_AUDIT_ACTION]);
    distinct([ga.GOOGLE_ANALYTICS_SETTINGS_AUDIT_ACTION, ga.GOOGLE_ANALYTICS_TEST_AUDIT_ACTION, pixel.META_PIXEL_SETTINGS_AUDIT_ACTION, tiktok.TIKTOK_PIXEL_SETTINGS_AUDIT_ACTION]);
    // The same order gives unrelated identifiers in the three systems.
    distinct([ga.googleAnalyticsEventId('purchase', 42), pixel.conversionEventId('purchase', 42), tiktok.conversionEventId('purchase', 42)]);
  });

  it('Visitor Intelligence — the site\'s own visitor statistics — and Google Analytics do not know of each other', () => {
    // On main since PR #187. It calls itself analytics, records page visits by its own rules and has a
    // consent of its own, kept in the browser. Nothing of either is used by the other: not the consent,
    // not the tables, not the settings.
    const theirs = ['controllers/visitorIntelligence.controller.ts', 'routes/visitorIntelligence.routes.ts', 'services/visitorAnalytics.service.ts', 'services/visitorTracking.service.ts'];
    for (const file of theirs) {
      const source = read(path.join('src', file));
      expect(source, file).not.toMatch(/google[-_ ]?analytics|googleAnalytics|GOOGLE_ANALYTICS|gtag|measurementId/i);
      expect(source, file).not.toMatch(/consent_type|consentRecord|google_analytics_measurement/);
    }
    for (const file of ['services/googleAnalytics.service.ts', 'services/googleAnalyticsReporting.service.ts', 'controllers/analytics.controller.ts']) {
      const source = read(path.join('src', file));
      expect(source, file).not.toMatch(/visitorTracking|visitorAnalytics|visitorIntelligence|visitor_|\bvisitor[A-Z]\w*\.(find|create|update|delete|upsert|count)/);
    }
    // Its files are the only ones that touch its tables' settings; Google Analytics' settings key is its own.
    expect(sourcesMatching(/visitor_tracking_configurations|visitorTrackingConfiguration/).filter((file) => /googleAnalytics/.test(file))).toEqual([]);
  });

  it('no two of them take the same database lock', () => {
    // Each integration serialises one account's claims with a two-key advisory
    // lock: (a number of its own, the user id). Written independently, this
    // integration and the TikTok Pixel had both picked 7316403, so a claim for
    // one waited for the other's. Every number in the three services must be
    // different, and this one's is its own.
    const numbers = ['googleAnalytics.service.ts', 'googleAnalyticsReporting.service.ts', 'metaPixel.service.ts', 'tiktokPixel.service.ts']
      .flatMap((file) => [...read(path.join('src/services', file)).matchAll(/LOCK_NAMESPACE = (\d+)/g)].map((match) => `${file}:${match[1]}`));
    expect(numbers).toEqual([
      'googleAnalytics.service.ts:7316405',
      'metaPixel.service.ts:7316402',
      'tiktokPixel.service.ts:7316403',
      'tiktokPixel.service.ts:7316404',
    ]);
    expect(new Set(numbers.map((entry) => entry.split(':')[1])).size).toBe(numbers.length);
    // Every such lock in the Google Analytics code goes through that one constant.
    const source = read('src/services/googleAnalytics.service.ts');
    expect(source.match(/pg_advisory[a-z_]*\([^)]*\)/g)).toEqual(['pg_advisory_xact_lock(${GOOGLE_ANALYTICS_LOCK_NAMESPACE}::int, ${userId}::int)']);
    expect(read('src/services/googleAnalyticsReporting.service.ts')).not.toMatch(/pg_advisory/);
    // And nothing else in the server uses this integration's number.
    expect(sourcesMatching(/\b7316405\b/)).toEqual(['services/googleAnalytics.service.ts']);
  });
});

describe('both integrations mean the same thing by "a verified paid order" and "a usable device opt-in"', () => {
  const PAID_AT = new Date('2026-11-09T12:00:00.000Z');
  const NOW = new Date('2026-11-10T12:00:00.000Z');

  it('the same order states count as paid, and the same refund states do not block a sale', () => {
    expect([...ga.GOOGLE_ANALYTICS_PAID_ORDER_STATUSES]).toEqual([...pixel.META_PIXEL_PAID_ORDER_STATUSES]);
    expect([...ga.GOOGLE_ANALYTICS_NON_BLOCKING_REFUND_STATUSES]).toEqual([...pixel.META_PIXEL_NON_BLOCKING_REFUND_STATUSES]);
    expect(ga.GOOGLE_ANALYTICS_PAID_ORDER_STATUSES).not.toContain('PENDING');
  });

  it('every combination of order state, payment time, demo flag, cancellation and refund gets the same verdict', () => {
    const statuses = ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'FAILED', 'ON_HOLD', ''];
    const paidAts = [PAID_AT, null, new Date(Number.NaN), '2026-11-09T12:00:00.000Z' as unknown as Date];
    const demos = [false, true];
    const cancellations = [null, undefined, PAID_AT];
    const refundSets = [undefined, null, [], [{ status: 'REJECTED' }], [{ status: 'REQUESTED' }], [{ status: 'APPROVED' }], [{ status: 'PROCESSING' }], [{ status: 'COMPLETED' }], [{ status: 'REJECTED' }, { status: 'COMPLETED' }]];

    let compared = 0;
    let accepted = 0;
    for (const status of statuses) for (const paid_at of paidAts) for (const is_demo of demos) for (const cancelled_at of cancellations) for (const refunds of refundSets) {
      const order = { status, paid_at, is_demo, cancelled_at, refunds } as Parameters<typeof ga.isVerifiedPaidOrder>[0];
      const mine = ga.isVerifiedPaidOrder(order);
      expect(mine, JSON.stringify(order)).toBe(pixel.isVerifiedPaidOrder(order));
      compared += 1;
      if (mine) accepted += 1;
    }
    expect(compared).toBe(12 * 4 * 2 * 3 * 9);
    // Not vacuous: 6 paid states × 1 valid time × not demo × 2 "not cancelled" × 4 harmless refund sets.
    expect(accepted).toBe(6 * 1 * 1 * 2 * 4);
  });

  it('a device opt-in is judged the same way', () => {
    const base = { userId: USER_ID, grantedAt: '2026-11-09T10:00:00.000Z', policyVersion: 1 };
    const candidates: unknown[] = [
      base,
      { ...base, userId: 8 },
      { ...base, policyVersion: 0 },
      { ...base, policyVersion: 2 },
      { ...base, grantedAt: 'yesterday' },
      { ...base, grantedAt: new Date(NOW.getTime() + 4 * 60_000).toISOString() },
      { ...base, grantedAt: new Date(NOW.getTime() + 6 * 60_000).toISOString() },
      { ...base, extra: true },
      { userId: USER_ID, grantedAt: base.grantedAt },
      { ...base, userId: '7' },
      null, undefined, true, 'granted', [], {},
    ];
    let accepted = 0;
    for (const candidate of candidates) for (const required of [1, 2]) {
      const mine = ga.isValidDeviceConsent(candidate, USER_ID, NOW, required);
      expect(mine, `${JSON.stringify(candidate)} @v${required}`).toBe(pixel.isValidDeviceConsent(candidate, USER_ID, NOW, required));
      if (mine) accepted += 1;
    }
    // Not vacuous. Accepted: at notice v1 the plain record, the one stamped 4 minutes
    // ahead (inside the 5-minute clock tolerance) and the v2 record; at v2 only the v2 record.
    expect(accepted).toBe(4);
  });

  it('consent counts from the same moment', () => {
    const account = [new Date('2026-11-01T00:00:00.000Z'), new Date('2026-11-09T00:00:00.000Z'), null, undefined, new Date(Number.NaN)];
    const device = ['2026-11-05T00:00:00.000Z', '2026-10-01T00:00:00.000Z', 'nonsense', null, undefined];
    for (const a of account) for (const d of device) {
      expect(ga.consentEffectiveFrom(a, d)?.toISOString() ?? null, `${a} / ${d}`).toBe(pixel.consentEffectiveFrom(a, d)?.toISOString() ?? null);
    }
    // The later of the two, and nothing when either is missing.
    expect(ga.consentEffectiveFrom(account[0], device[0])!.toISOString()).toBe('2026-11-05T00:00:00.000Z');
    expect(ga.consentEffectiveFrom(account[1], device[0])!.toISOString()).toBe('2026-11-09T00:00:00.000Z');
    expect(ga.consentEffectiveFrom(null, device[0])).toBeNull();
  });
});
