import { describe, expect, it, vi } from 'vitest';
import type { AiraloFullConfig } from '../src/services/nigeria-providers/airalo.config.js';
import { createAiraloProvider, getAiraloInstructions, getAiraloUsage, listAiraloPackages, testAiraloConnection } from '../src/services/nigeria-providers/airalo.provider.js';
import type { PurchaseInput } from '../src/services/nigeria-providers/types.js';
const config: AiraloFullConfig = { enabled: true, environment: 'sandbox', timeoutMs: 1000, configured: true, hasClientId: true, hasClientSecret: true, baseUrl: 'https://partners-api.airalo.com', clientId: 'client', clientSecret: 'secret' };
function response(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }
function token() { return response({ data: { access_token: 'access', expires_in: 86400 } }); }
function input(overrides: Partial<PurchaseInput> = {}): PurchaseInput { return { orderId: 1, requestId: 'NGSVC-1', requestedAt: new Date(), serviceType: 'ESIM', destination: 'buyer@example.com', productCode: 'nigeria-7days-1gb', amount: 9.5, currency: 'USD', metadata: {}, ...overrides }; }
const packagePayload = { data: [{ country: 'NG', packages: [{ id: 'nigeria-7days-1gb', title: 'Nigeria 1 GB', price: 9.5, currency: 'USD', data: '1 GB', validity: 7, country: 'NG' }] }] };

describe('Airalo provider', () => {
  it('uses provider package price as authoritative quote and caches OAuth token', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockImplementation(async () => response(packagePayload));
    const provider = createAiraloProvider({ loadConfig: async () => config, fetchFn, now: () => new Date('2026-08-11') });
    expect(await provider.quotePurchase!(input())).toMatchObject({ faceValue: 9.5, currency: 'USD', productCode: 'nigeria-7days-1gb' });
    expect(await provider.quotePurchase!(input())).toMatchObject({ faceValue: 9.5 });
    expect(fetchFn.mock.calls.filter(call => String(call[0]).endsWith('/v2/token'))).toHaveLength(1);
  });

  it('submits eSIM order and returns encrypted fulfilment material', async () => {
    const order = { data: { id: 9666, code: '20230227-009666', sims: [{ iccid: '891000000000009125', lpa: 'lpa.airalo.com', matching_id: 'TEST', qrcode: 'LPA:1$lpa.airalo.com$TEST', qrcode_url: 'https://sandbox.airalo.com/qr', direct_apple_installation_url: 'https://esimsetup.apple.com/test' }] } };
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response(order));
    const provider = createAiraloProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(input());
    expect(result.status).toBe('SUCCESS'); expect(result.externalRef).toBe('9666');
    expect(result.fulfillment).toMatchObject({ iccid: '891000000000009125', matchingId: 'TEST' });
    const orderCall = fetchFn.mock.calls[1]; expect(orderCall[0]).toBe('https://partners-api.airalo.com/v2/orders'); expect(orderCall[1].headers.authorization).toBe('Bearer access');
  });

  it('supports top-up orders only with a valid ICCID', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ data: { id: 9, status: 'processing' } }));
    const provider = createAiraloProvider({ loadConfig: async () => config, fetchFn });
    expect(() => provider.validatePurchase!(input({ serviceType: 'DATA', destination: 'bad' }))).toThrow(/ICCID/);
    expect((await provider.purchase(input({ serviceType: 'DATA', destination: '891000000000009125' }))).status).toBe('PROCESSING');
    expect(fetchFn.mock.calls[1][0]).toContain('/v2/orders/topups');
  });

  it('treats HTTP rejection as failed and network uncertainty as processing', async () => {
    const rejected = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ message: 'limit' }, 422));
    expect((await createAiraloProvider({ loadConfig: async () => config, fetchFn: rejected }).purchase(input())).status).toBe('FAILED');
    const uncertain = vi.fn().mockResolvedValueOnce(token()).mockRejectedValueOnce(new Error('timeout'));
    expect(await createAiraloProvider({ loadConfig: async () => config, fetchFn: uncertain }).purchase(input())).toMatchObject({ status: 'PROCESSING', externalRef: 'AIRALO-UNCERTAIN-1' });
  });

  it('lists packages with optional country filtering', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response(packagePayload));
    const packages = await listAiraloPackages({ country: 'NG' }, { loadConfig: async () => config, fetchFn });
    expect(packages).toHaveLength(1); expect(packages[0]).toMatchObject({ label: 'Nigeria 1 GB', currency: 'USD' });
  });

  it('retrieves usage and installation instructions', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ data: { total: 1024, remaining: 512 } }))
      .mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ data: { instructions: { language: 'EN' } } }));
    const deps = { loadConfig: async () => config, fetchFn };
    expect(await getAiraloUsage('891000000000009125', deps)).toEqual({ total: 1024, remaining: 512 });
    expect(await getAiraloInstructions('891000000000009125', 'en', deps)).toEqual({ instructions: { language: 'EN' } });
  });

  it('tests balance and fails closed when disabled', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ data: { balance: 50, currency: 'USD' } }));
    expect((await testAiraloConnection({ loadConfig: async () => config, fetchFn })).connected).toBe(true);
    const provider = createAiraloProvider({ loadConfig: async () => ({ ...config, enabled: false }) });
    expect(await provider.isConfigured()).toBe(false); await expect(provider.quotePurchase!(input())).rejects.toThrow(/disabled|incomplete/i);
  });
});
