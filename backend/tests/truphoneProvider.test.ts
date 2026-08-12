import { describe, expect, it, vi } from 'vitest';
import type { TruphoneFullConfig } from '../src/services/nigeria-providers/truphone.config.js';
import { createTruphoneProvider, getTruphoneUsage, listTruphonePackages, testTruphoneConnection } from '../src/services/nigeria-providers/truphone.provider.js';
import type { PurchaseInput } from '../src/services/nigeria-providers/types.js';
const config: TruphoneFullConfig = { enabled: true, timeoutMs: 1000, configured: true, hasClientId: true, hasClientSecret: true, hasWebhookUsername: false, hasWebhookPassword: false, activationMode: 'first_usage', apiBase: 'https://api.1global.com/connect', clientId: 'client', clientSecret: 'secret' };
function response(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status }); }
function token() { return response({ access_token: 'one-token', expires_in: 300 }); }
const offering = { id: 'prdoff_01HRD00B0K1EPRZ91XEFRYPPTVX', name: 'Nigeria 1 GB', prices: [{ type: 'one_time', unit_amount: 950, currency: 'EUR' }], validity: { unit: 'day', unit_count: 7 } };
function input(overrides: Partial<PurchaseInput> = {}): PurchaseInput { return { orderId: 5, requestId: 'NGSVC-5', requestedAt: new Date(), serviceType: 'ESIM', destination: 'john@example.com', productCode: offering.id, amount: 9.5, currency: 'EUR', metadata: { firstName: 'John', lastName: 'Doe', countryOfResidence: 'NG', purchaseLocation: 'NG' }, ...overrides }; }

describe('1GLOBAL Connect (Truphone) provider', () => {
  it('reads price in documented currency minor units', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response(offering));
    const provider = createTruphoneProvider({ loadConfig: async () => config, fetchFn });
    expect(await provider.quotePurchase!(input())).toMatchObject({ faceValue: 9.5, currency: 'EUR', productCode: offering.id });
  });

  it('validates subscriber information before wallet debit', async () => {
    const provider = createTruphoneProvider({ loadConfig: async () => config });
    expect(() => provider.validatePurchase!(input({ serviceType: 'DATA' }))).toThrow(/supports eSIM/i);
    await expect(provider.preflightPurchase!(input({ metadata: {} }))).rejects.toThrow(/firstName|requires/i);
  });

  it('creates a V3 activation order with correlation and first-usage mode', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ id: 'ord_01HV3KWPNRCT870WV3XG41UTG4', status: 'created' }, 201));
    const provider = createTruphoneProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(input()); expect(result.status).toBe('PROCESSING');
    const [, init] = fetchFn.mock.calls[1]; const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ type: 'activate_subscription', purchase_location: 'NG', sim_profile: { sim_type: 'esim' }, products: [{ activation_mode: 'first_usage', product_offering_id: offering.id }] });
    expect(init.headers['Correlation-Id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('extracts completed order eSIM credentials for encryption', async () => {
    const complete = { id: 'ord_01HV3KWPNRCT870WV3XG41UTG4', status: 'completed', _embedded: { subscription: { id: 'subs_01J9XJ11WTYFWFH5JD2YM1S18S', sim_profile: { iccid: '89882112345678900000' } } }, _links: { 'qr-code': { href: 'https://api.1global.com/qrcode/test' } } };
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response(complete));
    const provider = createTruphoneProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.checkStatus('ord_01HV3KWPNRCT870WV3XG41UTG4');
    expect(result.status).toBe('SUCCESS'); expect(result.fulfillment).toMatchObject({ iccid: '89882112345678900000', subscriptionId: 'subs_01J9XJ11WTYFWFH5JD2YM1S18S', qrCodeUrl: 'https://api.1global.com/qrcode/test' });
  });

  it('returns definitive HTTP failures and preserves network uncertainty', async () => {
    const rejected = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ detail: 'bad subscriber' }, 400));
    expect((await createTruphoneProvider({ loadConfig: async () => config, fetchFn: rejected }).purchase(input())).status).toBe('FAILED');
    const uncertain = vi.fn().mockResolvedValueOnce(token()).mockRejectedValueOnce(new Error('timeout'));
    expect(await createTruphoneProvider({ loadConfig: async () => config, fetchFn: uncertain }).purchase(input())).toMatchObject({ status: 'PROCESSING', externalRef: 'ONEGLOBAL-UNCERTAIN-5' });
  });

  it('lists product offerings and reads subscription usage products', async () => {
    const listFetch = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ _embedded: { 'product-offerings': [offering] } }));
    expect(await listTruphonePackages({}, { loadConfig: async () => config, fetchFn: listFetch })).toHaveLength(1);
    const usageFetch = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ _embedded: { products: [{ balances: [{ remaining: 500 }] }] } }));
    const usage = await getTruphoneUsage('subs_01J9XJ11WTYFWFH5JD2YM1S18S', { loadConfig: async () => config, fetchFn: usageFetch });
    expect(usage._embedded).toBeDefined();
  });

  it('tests catalog connection and fails closed when disabled', async () => {
    const fetchFn = vi.fn().mockResolvedValueOnce(token()).mockResolvedValueOnce(response({ _embedded: { 'product-offerings': [offering] } }));
    expect(await testTruphoneConnection({ loadConfig: async () => config, fetchFn })).toEqual({ connected: true, offeringCount: 1 });
    const provider = createTruphoneProvider({ loadConfig: async () => ({ ...config, enabled: false }) });
    expect(await provider.isConfigured()).toBe(false); await expect(provider.quotePurchase!(input())).rejects.toThrow(/disabled|incomplete/i);
  });
});
