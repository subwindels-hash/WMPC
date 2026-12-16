import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import {
  computeQuoteBreakdown,
  formatMinor2,
  parseScaledBigInt,
} from '../src/services/giftCardTrading/decimalMoney.js';
import {
  assertNoForbiddenAccountCredentials,
  computeCardCodeFingerprint,
  decryptSensitivePayload,
  encryptSensitivePayload,
  maskCardCode,
  sanitizeForAuditAndLogs,
} from '../src/services/giftCardTrading/securityCrypto.js';
import {
  mapExternalStatusToInternal,
  ReloadlyRateDiscoveryAdapter,
  RestBuybackProviderAdapter,
  type ProviderSecretsBundle,
} from '../src/services/giftCardTrading/providerAdapter.js';
import { mapPayoutProviderStatus } from '../src/services/giftCardTrading/payoutAdapter.js';
import { isGiftCardTradingProviderApproved } from '../src/services/giftCardTrading/commercialApproval.js';

const originalAccessSecret = process.env.JWT_ACCESS_SECRET;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalAccessSecret === undefined) delete process.env.JWT_ACCESS_SECRET;
  else process.env.JWT_ACCESS_SECRET = originalAccessSecret;
});

describe('gift-card trading provider commercial eligibility', () => {
  const approval = {
    nigerianMerchantAccepted: true,
    apiAccessApproved: true,
    marketplaceResaleApproved: true,
    legalReviewApproved: true,
    paymentProcessingApproved: true,
    permittedActivities: ['SELL'],
    approvedCountries: ['US', 'GB'],
    settlementCurrencies: ['NGN'],
    providerConfirmationReference: 'signed-provider-contract-2026-01',
    legalReviewReference: 'legal-review-file-123',
    paymentApprovalReference: 'payment-approval-case-123',
    providerConfirmationDate: '2026-10-01T12:00:00.000Z',
    reviewExpiresAt: '2027-10-01T12:00:00.000Z',
  };

  it('blocks production buyback unless Windels merchant, API, activity, destination, legal and payment approvals are current', () => {
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: {} }, 'SELL', 'US')).toBe(false);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: approval } }, 'SELL', 'US')).toBe(true);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: approval } }, 'SELL', 'US', new Date(), 'NGN')).toBe(true);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: approval } }, 'SELL', 'US', new Date(), 'USD')).toBe(false);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: approval } }, 'SELL', 'CA')).toBe(false);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: approval } }, 'EXCHANGE', 'US')).toBe(false);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: { ...approval, marketplaceResaleApproved: false } } }, 'SELL', 'US')).toBe(false);
    expect(isGiftCardTradingProviderApproved({ environment: 'PRODUCTION', capabilities: { commercialApproval: approval } }, 'SELL', 'US', new Date('2028-01-01T00:00:00Z'))).toBe(false);
  });

  it('allows sandbox tests without production merchant attestations', () => {
    expect(isGiftCardTradingProviderApproved({ environment: 'SANDBOX', capabilities: {} }, 'SELL', 'NG')).toBe(true);
  });
});

describe('gift-card trade monetary arithmetic — decimal exact', () => {
  it('computes gross, percentage fees and net with integer fixed-point arithmetic', () => {
    const result = computeQuoteBreakdown({
      cardAmount: '100.00',
      exchangeRate: '1520.5000',
      serviceFeeType: 'PERCENT',
      serviceFeePercent: '2.0000',
      serviceFeeFlatNgn: '0.00',
    });
    expect(result.grossAmountNgn).toBe('152050.00');
    expect(result.feeAmountNgn).toBe('3041.00');
    expect(result.netPayoutNgn).toBe('149009.00');
    expect(result.grossMinor).toBe(15_205_000n);
  });

  it('rounds fractional kobo half-up and supports flat/hybrid fees', () => {
    const round = computeQuoteBreakdown({
      cardAmount: '1.00', exchangeRate: '1.0050', serviceFeeType: 'FLAT',
      serviceFeePercent: '0', serviceFeeFlatNgn: '0.01',
    });
    expect(round.grossAmountNgn).toBe('1.01');
    expect(round.netPayoutNgn).toBe('1.00');
    const hybrid = computeQuoteBreakdown({
      cardAmount: '10.00', exchangeRate: '100.0000', serviceFeeType: 'HYBRID',
      serviceFeePercent: '1.0000', serviceFeeFlatNgn: '5.00', minFeeNgn: '7.00', maxFeeNgn: '20.00',
    });
    expect(hybrid.feeAmountNgn).toBe('15.00');
    expect(hybrid.netPayoutNgn).toBe('985.00');
  });

  it('rejects invalid, negative, stale precision, and fees that consume the full quote', () => {
    expect(() => parseScaledBigInt('1e3', 2)).toThrow();
    expect(() => parseScaledBigInt('1.123456789', 2)).toThrow();
    expect(() => computeQuoteBreakdown({
      cardAmount: '10', exchangeRate: '100', serviceFeeType: 'FLAT', serviceFeePercent: '0', serviceFeeFlatNgn: '1000',
    })).toThrow(/positive/i);
  });

  it('formats a large exact amount without converting through binary floating point', () => {
    expect(formatMinor2(parseScaledBigInt('123456789012345.67', 2))).toBe('123456789012345.67');
  });
});

describe('gift-card trading credential protection', () => {
  it('encrypts card credentials with authenticated encryption and masks the display code', () => {
    process.env.JWT_ACCESS_SECRET = 'unit-test-secret-do-not-use-in-production';
    const envelope = encryptSensitivePayload({ code: 'ABCD-EFGH-1234', pin: '0099' });
    expect(envelope).not.toContain('ABCD');
    expect(decryptSensitivePayload(envelope)).toEqual({ code: 'ABCD-EFGH-1234', pin: '0099' });
    expect(maskCardCode('ABCD-EFGH-1234')).toBe('••••-••••-1234');
  });

  it('uses keyed fingerprints and canonicalizes card-code separators/case', () => {
    process.env.JWT_ACCESS_SECRET = 'unit-test-secret-do-not-use-in-production';
    expect(computeCardCodeFingerprint('steam', 'usd', 'abcd- efgh')).toBe(
      computeCardCodeFingerprint('STEAM', 'USD', 'ABCDEFGH'),
    );
    expect(computeCardCodeFingerprint('STEAM', 'USD', 'ABCDEFGH')).not.toBe(
      computeCardCodeFingerprint('AMAZON', 'USD', 'ABCDEFGH'),
    );
  });

  it('rejects third-party account passwords and sanitizes API/log payloads', () => {
    expect(() => assertNoForbiddenAccountCredentials({ steamPassword: 'secret' })).toThrow(/never collects/i);
    expect(() => assertNoForbiddenAccountCredentials({ appleId: 'a@example.com' })).toThrow(/never collects/i);
    const clean = sanitizeForAuditAndLogs({ code: 'AABBCCDD', api_secret: 'private', nested: { pin: '9988' } }) as Record<string, unknown>;
    expect(JSON.stringify(clean)).not.toContain('AABBCCDD');
    expect(JSON.stringify(clean)).not.toContain('9988');
    expect(JSON.stringify(clean)).not.toContain('private');
  });
});

describe('provider transport configuration', () => {
  const makeProvider = (transportConfig: Record<string, unknown>) => ({
    code: 'partner', provider_type: 'BUYBACK_API', environment: 'PRODUCTION',
    base_url: 'https://api.partner.example', timeout_ms: 1000,
    capabilities: { canQuote: true, canVerify: true, canRedeem: true, canSettle: true, transportConfig },
  } as never);

  it('supports provider-specific API key headers and safe path overrides', async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      new Response(JSON.stringify({ message: 'ok' }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new RestBuybackProviderAdapter(makeProvider({
      authMode: 'API_KEY_HEADER', apiKeyHeader: 'X-Partner-Key', signRequests: false,
      paths: { health: '/v2/ping' },
    }), { apiKey: 'partner-key', apiSecret: null, webhookSecret: null });
    const health = await adapter.checkHealth();
    expect(health.healthy).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://api.partner.example/v2/ping');
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).headers).toMatchObject({ 'X-Partner-Key': 'partner-key' });
  });

  it('obtains and caches an OAuth client-credentials token before calling the provider API', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ access_token: 'access-token-1', expires_in: 3600 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'ok' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new RestBuybackProviderAdapter(makeProvider({
      authMode: 'OAUTH2_CLIENT_CREDENTIALS', oauthTokenUrl: 'https://auth.partner.example/oauth/token',
      oauthAudience: 'giftcards', signRequests: false,
    }), { apiKey: 'client-id', apiSecret: 'client-secret', webhookSecret: null });
    const health = await adapter.checkHealth();
    expect(health.healthy).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://auth.partner.example/oauth/token');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('https://api.partner.example/health');
    expect((fetchMock.mock.calls[1]?.[1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer access-token-1' });
  });

  it('rejects endpoint traversal and unresolved provider path templates before making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new RestBuybackProviderAdapter(makeProvider({ paths: { products: '/../secrets' } }), { apiKey: 'key', apiSecret: null, webhookSecret: null });
    await expect(adapter.listSupportedProducts()).rejects.toMatchObject({ code: 'INVALID_PROVIDER_PATH_CONFIG' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps provider-specific catalog and quote response fields without a new order-service implementation', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: { cards: [{ sku: 'SKU-1', merchant: 'Steam', title: 'Steam US', market: { country: 'US', currency: 'USD' }, format: 'DIGITAL_CODE', limits: { min: 5, max: 500 } }] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { fx: '1510.2500', ref: 'quote-1' } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const adapter = new RestBuybackProviderAdapter(makeProvider({
      paths: { products: '/catalog/v3', quotes: '/rates/v2' },
      requestFields: { quote: { externalProductCode: 'sku', cardAmount: 'face_value' } },
      responseFields: {
        catalogItemsPath: 'result.cards',
        catalog: { externalProductCode: 'sku', brand: 'merchant', name: 'title', country: 'market.country', currency: 'market.currency', cardType: 'format', minValue: 'limits.min', maxValue: 'limits.max' },
        quote: { exchangeRate: 'data.fx', providerQuoteRef: 'data.ref' },
      },
    }), { apiKey: 'key', apiSecret: null, webhookSecret: null });
    await expect(adapter.listSupportedProducts()).resolves.toMatchObject([{ externalProductCode: 'SKU-1', brand: 'Steam', country: 'US', currency: 'USD', minValue: '5', maxValue: '500' }]);
    const quote = await adapter.getQuote({ externalProductCode: 'SKU-1', brand: 'Steam', country: 'US', currency: 'USD', cardType: 'DIGITAL_CODE', cardAmount: '50' });
    expect(quote).toMatchObject({ exchangeRate: '1510.2500', providerQuoteRef: 'quote-1' });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://api.partner.example/catalog/v3');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('https://api.partner.example/rates/v2');
    expect(JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit).body))).toMatchObject({ sku: 'SKU-1', face_value: '50' });
  });

  it('supports provider-specific webhook header names, raw-body HMAC and nested event fields', () => {
    const rawBody = JSON.stringify({ event_key: 'evt-1', kind: 'settled', payload: { ref: 'red-1', state: 'settled', settlement: { ref: 'set-1', amount: '1500.00' } } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac('sha256', 'webhook-secret').update(rawBody).digest('hex');
    const adapter = new RestBuybackProviderAdapter(makeProvider({
      webhook: { signatureHeader: 'x-acme-signature', timestampHeader: 'x-acme-time', signedMessage: 'RAW_BODY' },
      responseFields: { webhook: { eventId: 'event_key', eventType: 'kind', dataPath: 'payload', providerReference: 'ref', providerStatus: 'state', settlementReference: 'settlement.ref', settlementAmountNgn: 'settlement.amount' } },
    }), { apiKey: 'key', apiSecret: null, webhookSecret: 'webhook-secret' });
    expect(adapter.verifyAndParseWebhook(rawBody, { 'x-acme-signature': signature, 'x-acme-time': timestamp })).toMatchObject({
      eventId: 'evt-1', providerReference: 'red-1', providerStatus: 'settled', settlementReference: 'set-1', settlementAmountNgn: '1500.00', mappedStatus: 'SETTLED',
    });
  });
});

describe('provider lifecycle truthfulness and payout confirmation', () => {
  it('never maps provider acceptance or verification to financial settlement', () => {
    expect(mapExternalStatusToInternal('accepted')).toBe('SUBMITTED');
    expect(mapExternalStatusToInternal('verified')).toBe('VERIFIED');
    expect(mapExternalStatusToInternal('settlement_pending')).toBe('SETTLEMENT_PENDING');
    expect(mapExternalStatusToInternal('settled', { settlementReference: 'SET-1', settlementAmountNgn: '12.00' })).toBe('SETTLED');
    expect(mapExternalStatusToInternal('settled', { settlementReference: null, settlementAmountNgn: '12.00' })).toBe('SETTLEMENT_PENDING');
    expect(mapExternalStatusToInternal('settled', { settlementReference: 'SET-1', settlementAmountNgn: null })).toBe('SETTLEMENT_PENDING');
  });

  it('clamps an issuance-only Reloadly adapter away from customer card buyback', async () => {
    const adapter = new ReloadlyRateDiscoveryAdapter({
      code: 'reloadly', provider_type: 'RATE_DISCOVERY', secret_key_prefix: 'reloadly',
    } as never, { apiKey: 'id', apiSecret: 'secret', webhookSecret: null });
    expect(adapter.capabilities.canRedeem).toBe(false);
    expect(adapter.capabilities.canSettle).toBe(false);
    await expect(adapter.submitRedemption({} as never)).rejects.toMatchObject({ code: 'PROVIDER_CAPABILITY_UNSUPPORTED' });
  });

  it('fails closed when a buyback adapter capability has not been explicitly declared', () => {
    const adapter = new RestBuybackProviderAdapter({
      code: 'partner', provider_type: 'BUYBACK_API', capabilities: null,
    } as never, { apiKey: null, apiSecret: null, webhookSecret: null } satisfies ProviderSecretsBundle);
    expect(adapter.capabilities.canQuote).toBe(false);
    expect(adapter.capabilities.canVerify).toBe(false);
    expect(adapter.capabilities.canSettle).toBe(false);
    expect(adapter.capabilities.manualReviewOnly).toBe(true);
  });

  it('does not treat an accepted bank transfer request as a completed payout', () => {
    expect(mapPayoutProviderStatus('queued')).toBe('PROCESSING');
    expect(mapPayoutProviderStatus('pending')).toBe('PROCESSING');
    expect(mapPayoutProviderStatus('successful')).toBe('COMPLETED');
    expect(mapPayoutProviderStatus('failed')).toBe('FAILED');
    expect(mapPayoutProviderStatus('reversed')).toBe('REVERSED');
  });
});
