import { afterEach, describe, expect, it, vi } from 'vitest';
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

const originalAccessSecret = process.env.JWT_ACCESS_SECRET;

afterEach(() => {
  vi.restoreAllMocks();
  if (originalAccessSecret === undefined) delete process.env.JWT_ACCESS_SECRET;
  else process.env.JWT_ACCESS_SECRET = originalAccessSecret;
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
