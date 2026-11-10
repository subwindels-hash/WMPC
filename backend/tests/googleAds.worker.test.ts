import { beforeEach, describe, expect, it, vi } from 'vitest';

const updates: Array<Record<string, unknown>> = [];
const upload = vi.fn();
const event = {
  id: 1, event_key: 'purchase', transaction_id: 'WMPC-1', occurred_at: new Date('2026-11-10T12:00:00Z'),
  status: 'PENDING', delivery_attempts: 0, next_attempt_at: new Date('2026-11-10T12:00:00Z'),
  payload: { value: 25.5, currency: 'USD', attribution: { gclid: 'click_12345' } },
};
vi.mock('../src/config/database.js', () => ({
  withFreshTenantContext: async (_context: unknown, callback: (tx: unknown) => unknown) => callback({
    googleAdsEvent: {
      findFirst: async () => ({ ...event }),
      findMany: async () => [{ id: event.id }],
      updateMany: async ({ data }: { data: Record<string, unknown> }) => { updates.push(data); return { count: 1 }; },
    },
  }),
}));
vi.mock('../src/services/googleAds/googleAds.settings.js', () => ({
  getGoogleAdsSettings: async () => ({
    enabled: true, testMode: false, accountCustomerId: '1234567890', conversionId: 'AW-123456789',
    events: { purchase: { enabled: true, activatedAt: '2026-11-10T11:00:00Z', conversionActionResource: 'customers/1234567890/conversionActions/1' } },
  }),
  isGoogleAdsActive: () => true,
}));
vi.mock('../src/services/googleAds/googleAds.conversions.js', () => ({ reconcileGoogleAdsConversions: vi.fn() }));
vi.mock('../src/services/googleAds/googleAds.oauth.js', async () => {
  const actual = await vi.importActual<typeof import('../src/services/googleAds/googleAds.oauth.js')>('../src/services/googleAds/googleAds.oauth.js');
  return { ...actual, uploadGoogleAdsClickConversion: upload, getGoogleAdsConnectionStatus: async () => ({ connected: true }) };
});

const { deliverGoogleAdsEvent, googleAdsRetryDelayMs, GOOGLE_ADS_MAX_DELIVERY_ATTEMPTS } = await import('../src/services/googleAds/googleAds.worker.js');
const { GoogleAdsApiError } = await import('../src/services/googleAds/googleAds.oauth.js');

describe('Google Ads conversion delivery', () => {
  beforeEach(() => { updates.length = 0; upload.mockReset(); event.delivery_attempts = 0; });
  it('uses bounded exponential retry delays and honors Retry-After', () => {
    expect(googleAdsRetryDelayMs(1)).toBe(30_000);
    expect(googleAdsRetryDelayMs(2)).toBe(60_000);
    expect(googleAdsRetryDelayMs(8)).toBeLessThanOrEqual(6 * 60 * 60_000);
    expect(googleAdsRetryDelayMs(2, 90)).toBe(90_000);
  });
  it('marks a Google-accepted conversion delivered', async () => {
    upload.mockResolvedValue({});
    expect(await deliverGoogleAdsEvent(1)).toBe('delivered');
    expect(upload).toHaveBeenCalledWith(expect.objectContaining({ transactionId: 'WMPC-1', value: 25.5, currency: 'USD' }));
    expect(updates.at(-1)).toMatchObject({ status: 'DELIVERED', last_error_code: null });
  });
  it('schedules a retry for temporary API failure without raw response data', async () => {
    upload.mockRejectedValue(new GoogleAdsApiError(503, 'GOOGLE_ADS_TEMPORARY_ERROR', 'Google Ads is temporarily unavailable.', true));
    expect(await deliverGoogleAdsEvent(1)).toBe('retry');
    expect(updates.at(-1)).toMatchObject({ status: 'RETRY', last_error_code: 'GOOGLE_ADS_TEMPORARY_ERROR' });
    expect(JSON.stringify(updates.at(-1))).not.toContain('click_12345');
  });
  it('dead-letters permanent rejection and exhausted retries', async () => {
    upload.mockRejectedValue(new GoogleAdsApiError(422, 'GOOGLE_ADS_CONVERSION_REJECTED', 'Google rejected the conversion.'));
    expect(await deliverGoogleAdsEvent(1)).toBe('dead_letter');
    event.delivery_attempts = GOOGLE_ADS_MAX_DELIVERY_ATTEMPTS - 1;
    upload.mockRejectedValue(new GoogleAdsApiError(503, 'GOOGLE_ADS_TEMPORARY_ERROR', 'Temporary.', true));
    expect(await deliverGoogleAdsEvent(1)).toBe('dead_letter');
  });
  it('does not upload when click attribution is missing', async () => {
    event.payload = { value: 25.5, currency: 'USD' };
    expect(await deliverGoogleAdsEvent(1)).toBe('dead_letter');
    expect(upload).not.toHaveBeenCalled();
    event.payload = { value: 25.5, currency: 'USD', attribution: { gclid: 'click_12345' } };
  });
});
