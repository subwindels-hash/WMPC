import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import {
  buildNextGoogleAdsSettings, defaultGoogleAdsSettings, isGoogleAdsActive,
  toPublicGoogleAdsConfig, type GoogleAdsSettingsInput,
} from '../src/services/googleAds/googleAds.settings.js';
import { buildOrderConversions, buildTravelConversion, validGoogleAdsAttribution, type OrderEvidence } from '../src/services/googleAds/googleAds.conversions.js';
import { openGoogleAdsTokens, sealGoogleAdsTokens } from '../src/services/googleAds/googleAds.oauth.js';
import { advertisingMeasurementEligibility } from '../src/services/advertisingMeasurement.shared.js';

const NOW = new Date('2026-11-10T12:00:00.000Z');
function input(): GoogleAdsSettingsInput {
  const events = Object.fromEntries([
    'page_view', 'view_item', 'search', 'add_to_cart', 'begin_checkout', 'purchase', 'sign_up',
    'generate_lead', 'contact', 'add_payment_info', 'service_purchase', 'gift_card_purchase', 'travel_booking',
  ].map((key) => [key, { enabled: false, label: '', conversionActionResource: '' }])) as GoogleAdsSettingsInput['events'];
  events.purchase = { enabled: true, label: 'purchase_label', conversionActionResource: 'customers/1234567890/conversionActions/123' };
  return {
    enabled: true, conversionId: 'AW-123456789', accountCustomerId: '123-456-7890', googleTagId: 'AW-123456789', tagManagerId: '',
    remarketing: true, enhancedConversions: true, testMode: true, crossDomains: ['checkout.example.com'],
    consent: { adStorage: true, analyticsStorage: true, adUserData: true, adPersonalization: true }, events,
  };
}
function configured() { return buildNextGoogleAdsSettings(defaultGoogleAdsSettings(), input(), NOW); }
function order(overrides: Partial<OrderEvidence> = {}): OrderEvidence {
  return {
    id: 99, order_number: 'WMPC-2026-0099', customer_id: 42, vendor_id: 8, tenant_id: null,
    status: 'PAID', paid_at: new Date('2026-11-10T12:01:00.000Z'), is_demo: false,
    total_amount: '125.50', currency: 'NGN', refunds: [],
    items: [{ product_id: 7, product_name: 'Digital guide', quantity: 2, unit_price: '62.75', product: { vendor_id: 8, product_type: 'DIGITAL', category: { name: 'Books' } } }],
    ...overrides,
  };
}

describe('Google Ads settings', () => {
  it('is disabled and reveals no destination by default', () => {
    const settings = defaultGoogleAdsSettings();
    expect(settings.enabled).toBe(false);
    expect(isGoogleAdsActive(settings)).toBe(false);
    expect(toPublicGoogleAdsConfig(settings)).toEqual({ enabled: false });
  });
  it('accepts valid configuration and normalizes the customer ID', () => {
    const settings = configured();
    expect(isGoogleAdsActive(settings)).toBe(true);
    expect(settings.accountCustomerId).toBe('1234567890');
    expect(toPublicGoogleAdsConfig(settings)).toMatchObject({ enabled: true, conversionId: 'AW-123456789', enhancedConversions: true });
    expect(toPublicGoogleAdsConfig(settings)).not.toHaveProperty('accountCustomerId');
  });
  it.each(['aw-123', 'G-123456789', 'AW-abc', '123456789'])('rejects invalid conversion ID %s', (conversionId) => {
    expect(() => buildNextGoogleAdsSettings(defaultGoogleAdsSettings(), { ...input(), conversionId }, NOW)).toThrow(/Conversion ID/);
  });
  it('rejects invalid conversion action ownership and malformed domains', () => {
    const value = input(); value.events.purchase.conversionActionResource = 'customers/9999999999/conversionActions/123';
    expect(() => buildNextGoogleAdsSettings(defaultGoogleAdsSettings(), value, NOW)).toThrow(/must belong/);
    expect(() => buildNextGoogleAdsSettings(defaultGoogleAdsSettings(), { ...input(), crossDomains: ['https://checkout.example.com'] }, NOW)).toThrow(/hostnames/);
  });
  it('does not backfill conversions before activation', () => {
    expect(buildOrderConversions(order({ paid_at: new Date('2026-11-10T11:59:59.000Z') }), configured())).toEqual([]);
  });
});

describe('verified conversion evidence', () => {
  it('creates an ecommerce purchase only after backend-verified payment', () => {
    const events = buildOrderConversions(order(), configured());
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ eventKey: 'purchase', transactionId: 'WMPC-2026-0099', userId: 42 });
    expect(events[0].payload).toMatchObject({ value: 125.5, currency: 'NGN', purchase_type: 'digital' });
    expect(events[0].payload.items).toEqual([expect.objectContaining({ item_id: '7', item_category: 'Books', quantity: 2, vendor_id: '8' })]);
  });
  it.each(['PENDING', 'FAILED', 'CANCELLED'])('produces no purchase for %s payment state', (status) => {
    expect(buildOrderConversions(order({ status }), configured())).toEqual([]);
  });
  it('produces no purchase with a paid status but no verified paid_at', () => {
    expect(buildOrderConversions(order({ paid_at: null }), configured())).toEqual([]);
  });
  it('produces no purchase for demo, cancelled or refunded orders', () => {
    expect(buildOrderConversions(order({ is_demo: true }), configured())).toEqual([]);
    expect(buildOrderConversions(order({ cancelled_at: NOW }), configured())).toEqual([]);
    expect(buildOrderConversions(order({ refunds: [{ status: 'COMPLETED' }] }), configured())).toEqual([]);
  });
  it('uses stable event + transaction deduplication keys for webhook replays', () => {
    const first = buildOrderConversions(order(), configured());
    const replay = buildOrderConversions(order(), configured());
    expect(`${first[0].eventKey}:${first[0].transactionId}`).toBe(`${replay[0].eventKey}:${replay[0].transactionId}`);
    // google_ads_events enforces @@unique([event_key, transaction_id]); createMany uses skipDuplicates.
  });
  it.each(['NGN', 'USD', 'GBP', 'EUR', 'KES'])('preserves actual transaction currency %s', (currency) => {
    expect(buildOrderConversions(order({ currency }), configured())[0].payload.currency).toBe(currency);
  });
  it('adds enabled service and gift-card specialist events with the same transaction ID', () => {
    const value = input();
    value.events.service_purchase = { enabled: true, label: 'service', conversionActionResource: '' };
    value.events.gift_card_purchase = { enabled: true, label: 'gift', conversionActionResource: '' };
    const settings = buildNextGoogleAdsSettings(defaultGoogleAdsSettings(), value, NOW);
    const service = buildOrderConversions(order({ items: [{ ...order().items[0], product: { vendor_id: 8, product_type: 'SERVICE' } }] }), settings);
    expect(service.map((event) => event.eventKey)).toEqual(['purchase', 'service_purchase']);
    expect(new Set(service.map((event) => event.transactionId)).size).toBe(1);
  });
  it('requires a confirmed, ticketed travel booking', () => {
    const settings = configured(); settings.events.travel_booking = { enabled: true, label: 'travel', conversionActionResource: '', activatedAt: NOW.toISOString() };
    const booking = { id: 4, user_id: 42, status: 'CONFIRMED', updated_at: new Date('2026-11-10T12:02:00Z'), price: '450.00', currency: 'GBP', pnr: 'ABC123' };
    expect(buildTravelConversion(booking, settings)?.payload.currency).toBe('GBP');
    expect(buildTravelConversion({ ...booking, status: 'PENDING_PAYMENT' }, settings)).toBeNull();
    expect(buildTravelConversion({ ...booking, pnr: null }, settings)).toBeNull();
  });
  it('accepts only bounded click identifiers, never arbitrary attribution fields', () => {
    expect(validGoogleAdsAttribution({ gclid: 'valid_click-123' })).toBe(true);
    expect(validGoogleAdsAttribution({ email: 'person@example.com' })).toBe(false);
    expect(validGoogleAdsAttribution({ gclid: 'bad value with spaces' })).toBe(false);
  });
});

describe('advertising measurement delivery eligibility', () => {
  const eligible = {
    integrationActive: true, eventEnabled: true, activatedAt: '2026-11-10T11:00:00.000Z',
    occurredAt: new Date('2026-11-10T12:00:00.000Z'),
    consent: { valid: true, version: 2, grantedAt: new Date('2026-11-10T10:00:00.000Z') },
  };
  it('allows an event only after both activation and current consent', () => {
    expect(advertisingMeasurementEligibility(eligible)).toEqual({ eligible: true });
  });
  it.each([
    [{ integrationActive: false }, 'INTEGRATION_DISABLED'],
    [{ eventEnabled: false }, 'EVENT_DISABLED'],
    [{ activatedAt: null }, 'EVENT_BEFORE_ACTIVATION'],
    [{ occurredAt: new Date('2026-11-10T10:30:00.000Z') }, 'EVENT_BEFORE_ACTIVATION'],
    [{ consent: null }, 'CONSENT_REQUIRED'],
    [{ consent: { ...eligible.consent, valid: false } }, 'CONSENT_INVALID'],
    [{ consent: { ...eligible.consent, version: 1 } }, 'CONSENT_VERSION_REQUIRED'],
    [{ consent: { ...eligible.consent, grantedAt: new Date('2026-11-10T12:30:00.000Z') } }, 'EVENT_BEFORE_CONSENT'],
  ])('fails closed with a bounded reason', (override, reason) => {
    expect(advertisingMeasurementEligibility({ ...eligible, ...override })).toEqual({ eligible: false, reason });
  });
});

describe('OAuth credential protection', () => {
  const previous = process.env.GOOGLE_ADS_TOKEN_ENCRYPTION_KEY;
  beforeEach(() => { process.env.GOOGLE_ADS_TOKEN_ENCRYPTION_KEY = 'test-only-google-ads-key-32-characters-minimum'; });
  afterEach(() => { if (previous === undefined) delete process.env.GOOGLE_ADS_TOKEN_ENCRYPTION_KEY; else process.env.GOOGLE_ADS_TOKEN_ENCRYPTION_KEY = previous; });
  it('seals tokens with authenticated encryption and never serializes plaintext', () => {
    const tokens = { refreshToken: 'refresh-secret-value', accessToken: 'access-secret-value', expiresAt: NOW.toISOString() };
    const sealed = sealGoogleAdsTokens(tokens);
    expect(sealed).not.toContain(tokens.refreshToken); expect(sealed).not.toContain(tokens.accessToken);
    expect(openGoogleAdsTokens(sealed)).toEqual(tokens);
    expect(sealGoogleAdsTokens(tokens)).not.toBe(sealed); // random IV
  });
  it('rejects tampered ciphertext', () => {
    const sealed = sealGoogleAdsTokens({ refreshToken: 'refresh-secret-value', accessToken: 'access-secret-value', expiresAt: NOW.toISOString() });
    const parts = sealed.split('.'); parts[3] = `${parts[3].slice(0, -2)}aa`;
    expect(() => openGoogleAdsTokens(parts.join('.'))).toThrow();
  });
});
