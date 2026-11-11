import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ credential: null as null | Record<string, unknown>, audit: [] as unknown[], verification: [] as unknown[] }));
vi.mock('../src/config/database.js', () => ({
  withFreshTenantContext: async (_context: unknown, callback: (tx: unknown) => unknown) => callback({
    googleAdsOAuthCredential: {
      findUnique: async () => state.credential,
      upsert: async ({ create }: { create: Record<string, unknown> }) => { state.credential = { id: 1, ...create }; return state.credential; },
      update: async ({ data }: { data: Record<string, unknown> }) => { state.credential = { ...state.credential, ...data }; return state.credential; },
      deleteMany: async () => { state.credential = null; return { count: 1 }; },
    },
  }),
}));
vi.mock('../src/services/adminAudit.service.js', () => ({ recordAdminAudit: async (...args: unknown[]) => { state.audit.push(args); } }));
vi.mock('../src/services/googleAds/googleAds.settings.js', () => ({
  getGoogleAdsSettings: async () => ({ accountCustomerId: '1234567890' }),
  normalizeCustomerId: (value: string) => value.replace(/-/g, ''),
  recordGoogleAdsVerification: async (...args: unknown[]) => { state.verification.push(args); },
}));

const oauth = await import('../src/services/googleAds/googleAds.oauth.js');

describe('Google Ads OAuth disconnection and recovery', () => {
  beforeEach(() => {
    state.credential = null; state.audit = []; state.verification = [];
    Object.assign(process.env, {
      GOOGLE_ADS_CLIENT_ID: 'client-id', GOOGLE_ADS_CLIENT_SECRET: 'client-secret',
      GOOGLE_ADS_DEVELOPER_TOKEN: 'developer-token', GOOGLE_ADS_OAUTH_REDIRECT_URI: 'https://api.example.com/api/v1/admin/google-ads/oauth/callback',
      GOOGLE_ADS_TOKEN_ENCRYPTION_KEY: 'test-google-ads-encryption-key-32-chars', GOOGLE_ADS_OAUTH_STATE_SECRET: 'test-google-ads-state-secret-32-chars',
    });
  });
  it('deletes access on disconnect and recovers through encrypted OAuth reconnection', async () => {
    const start = await oauth.createGoogleAdsAuthorizationUrl(7);
    const stateValue = new URL(start.url).searchParams.get('state')!;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') return new Response(JSON.stringify({
        access_token: 'new-access-secret', refresh_token: 'new-refresh-secret', expires_in: 3600,
        scope: 'https://www.googleapis.com/auth/adwords',
      }), { status: 200 });
      if (url.startsWith('https://oauth2.googleapis.com/revoke')) return new Response('{}', { status: 200 });
      if (url.includes('googleAds:searchStream')) return new Response(JSON.stringify([]), { status: 200 });
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    await oauth.completeGoogleAdsOAuth('single-use-google-code', stateValue);
    expect((await oauth.getGoogleAdsConnectionStatus()).connected).toBe(true);
    expect(JSON.stringify(state.credential)).not.toContain('new-refresh-secret');
    expect(JSON.stringify(state.credential)).not.toContain('new-access-secret');

    await oauth.disconnectGoogleAds(7);
    expect(state.credential).toBeNull();
    expect((await oauth.getGoogleAdsConnectionStatus()).connected).toBe(false);
    expect(await oauth.getGoogleAdsReport({ from: '2026-11-01', to: '2026-11-10' })).toMatchObject({ available: false, reason: 'NOT_CONNECTED' });

    const restarted = await oauth.createGoogleAdsAuthorizationUrl(7);
    await oauth.completeGoogleAdsOAuth('second-single-use-code', new URL(restarted.url).searchParams.get('state')!);
    expect((await oauth.getGoogleAdsConnectionStatus()).connected).toBe(true);
    expect(await oauth.getGoogleAdsReport({ from: '2026-11-01', to: '2026-11-10' })).toMatchObject({ available: true, source: 'google_ads_api', daily: [] });
    expect(state.audit).toHaveLength(5);
    expect(state.audit.filter((row) => row[1] === 'google_ads_oauth_connected')).toHaveLength(2);
    vi.unstubAllGlobals();
  });

  it('uses Google REST lowerCamelCase click-upload fields without logging credentials', async () => {
    state.credential = {
      id: 1, encrypted_payload: oauth.sealGoogleAdsTokens({
        refreshToken: 'refresh-secret', accessToken: 'access-secret', expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      }), customer_id: '1234567890', scopes: ['https://www.googleapis.com/auth/adwords'],
      token_expires_at: new Date(), connected_by: 7, connected_at: new Date(), refreshed_at: null, last_error_code: null,
    };
    let request: RequestInit | undefined;
    vi.stubGlobal('fetch', vi.fn(async (_url: RequestInfo | URL, init: RequestInit) => {
      request = init;
      return new Response(JSON.stringify({}), { status: 200 });
    }));
    await oauth.uploadGoogleAdsClickConversion({
      customerId: '1234567890', conversionActionResource: 'customers/1234567890/conversionActions/42',
      transactionId: 'WMPC-100', occurredAt: new Date('2026-11-10T12:00:00.000Z'), value: 25.5, currency: 'USD', attribution: { gclid: 'valid-click-id' },
    });
    const body = JSON.parse(String(request?.body));
    expect(body).toEqual({
      conversions: [{ conversionAction: 'customers/1234567890/conversionActions/42', conversionDateTime: '2026-11-10 12:00:00.000+00:00', conversionValue: 25.5, currencyCode: 'USD', orderId: 'WMPC-100', gclid: 'valid-click-id' }],
      partialFailure: true, validateOnly: false,
    });
    expect(JSON.stringify(request?.headers)).not.toContain('refresh-secret');
    vi.unstubAllGlobals();
  });
});
