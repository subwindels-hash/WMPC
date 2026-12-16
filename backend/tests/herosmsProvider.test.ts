import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HerosmsFullConfig } from '../src/services/nigeria-providers/herosms.config.js';
import {
  checkHerosmsOtp,
  createHerosmsProvider,
  normalizeHerosmsStatus,
  releaseHerosmsNumber,
  searchHerosmsNumbers,
  testHerosmsConnection,
  validateHerosmsPurchase,
} from '../src/services/nigeria-providers/herosms.provider.js';
import type { PurchaseInput } from '../src/services/nigeria-providers/types.js';

const config: HerosmsFullConfig = {
  enabled: true,
  timeoutMs: 1000,
  configured: true,
  hasApiKey: true,
  apiKey: 'test-herosms-key',
};

function purchase(overrides: Partial<PurchaseInput> = {}): PurchaseInput {
  return {
    orderId: 41,
    requestId: 'NGSVC-41',
    requestedAt: new Date('2026-12-15T10:00:00Z'),
    serviceType: 'VIRTUAL_NUMBER',
    destination: '+2348000000000',
    productCode: 'tg',
    amount: 100,
    currency: 'NGN',
    metadata: { country: 'NG' },
    ...overrides,
  };
}

function response(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
}

describe('HeroSMS validation and status normalisation', () => {
  it('requires a HeroSMS service code, resolvable country and valid options', () => {
    expect(() => validateHerosmsPurchase(purchase())).not.toThrow();
    expect(() => validateHerosmsPurchase(purchase({ serviceType: 'AIRTIME' }))).toThrow(/does not support/);
    expect(() => validateHerosmsPurchase(purchase({ productCode: undefined, metadata: { country: 'NG' } }))).toThrow(/service code/i);
    expect(() => validateHerosmsPurchase(purchase({ productCode: 'whatsapp' }))).toThrow(/service code/i);
    expect(() => validateHerosmsPurchase(purchase({ metadata: {} }))).toThrow(/metadata\.country/);
    expect(() => validateHerosmsPurchase(purchase({ metadata: { country: 'ZZ' } }))).toThrow(/metadata\.country/);
    expect(() => validateHerosmsPurchase(purchase({ metadata: { countryId: 19 } }))).not.toThrow();
    expect(() => validateHerosmsPurchase(purchase({ metadata: { country: 'NG', verificationType: 'email' } }))).toThrow(/channel/i);
    expect(() => validateHerosmsPurchase(purchase({ metadata: { country: 'NG', maxPrice: -1 } }))).toThrow(/maxPrice/);
    expect(() => validateHerosmsPurchase(purchase({ metadata: { country: 'NG', operator: 'bad operator!' } }))).toThrow(/operator/i);
  });

  it('normalises both the numeric v1 statuses and the legacy text statuses', () => {
    expect(normalizeHerosmsStatus(4)).toMatchObject({ status: 'SUCCESS', kind: 'CODE_RECEIVED' });
    expect(normalizeHerosmsStatus(6)).toMatchObject({ status: 'SUCCESS', kind: 'COMPLETED' });
    expect(normalizeHerosmsStatus(8)).toMatchObject({ status: 'FAILED', kind: 'CANCELLED' });
    expect(normalizeHerosmsStatus(10)).toMatchObject({ status: 'FAILED', kind: 'REFUNDED' });
    expect(normalizeHerosmsStatus(1).status).toBe('PROCESSING');
    expect(normalizeHerosmsStatus(7).status).toBe('PROCESSING');
    expect(normalizeHerosmsStatus(99)).toMatchObject({ status: 'PROCESSING', kind: 'UNKNOWN' });

    expect(normalizeHerosmsStatus('STATUS_OK:123456')).toMatchObject({ status: 'SUCCESS', otpCode: '123456' });
    expect(normalizeHerosmsStatus('STATUS_WAIT_CODE').status).toBe('PROCESSING');
    expect(normalizeHerosmsStatus('STATUS_WAIT_RETRY:100001').status).toBe('PROCESSING');
    expect(normalizeHerosmsStatus('STATUS_WAIT_RESEND').status).toBe('PROCESSING');
    expect(normalizeHerosmsStatus('STATUS_CANCEL')).toMatchObject({ status: 'FAILED', kind: 'CANCELLED' });
    expect(normalizeHerosmsStatus('SOMETHING_ELSE')).toMatchObject({ status: 'PROCESSING', kind: 'UNKNOWN' });
  });
});

describe('HeroSMS provider operations', () => {
  it('buys a virtual-number activation through the v1 API with ApiKey auth and idempotency ref', async () => {
    const fetchFn = vi.fn(async () => response({
      data: [{ id: 635468024, status: 4, phone: '2348000000000', service: 'tg', country: 19, price: 0.5 }],
    }));
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('SUCCESS');
    expect(result.externalRef).toBe('635468024');
    expect(result.fulfillment).toMatchObject({ provider: 'HEROSMS', providerResourceId: '635468024', phoneNumber: '+2348000000000', service: 'tg', country: 19 });
    expect(String(fetchFn.mock.calls[0][0])).toBe('https://hero-sms.com/api/v1/activations');
    const init = fetchFn.mock.calls[0][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).authorization).toBe('ApiKey test-herosms-key');
    expect(JSON.parse(String(init.body))).toEqual({
      service: 'tg', country: 19, amount: 1, verificationType: 'sms', resellerUserId: 'NGSVC-41',
    });
  });

  it('creates an OTP activation and keeps it PROCESSING until the customer confirms the code', async () => {
    const fetchFn = vi.fn(async () => response({ data: [{ id: '3416693217', status: 1, phone: '2348000000001' }] }));
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase({
      serviceType: 'OTP', productCode: 'wa', metadata: { country: 'NG', operator: 'mtn', maxPrice: 0.5, verificationType: 'call' },
    }));
    expect(result).toMatchObject({ status: 'PROCESSING', externalRef: '3416693217' });
    expect(JSON.parse(String((fetchFn.mock.calls[0][1] as RequestInit).body))).toMatchObject({
      service: 'wa', country: 19, amount: 1, verificationType: 'call', operator: 'mtn', maxPrice: 0.5,
    });
  });

  it('reports a definite API rejection as FAILED with the provider payload retained', async () => {
    const fetchFn = vi.fn(async () => response({ title: 'NO_NUMBERS', details: 'Numbers Gone. Try Later' }, 422));
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('FAILED');
    expect(result.externalRef).toBe('HEROSMS-NGSVC-41');
    expect(result.message).toMatch(/No HeroSMS numbers/i);
    expect(result.raw).toMatchObject({ title: 'NO_NUMBERS' });
  });

  it('maps HTTP 402 to an insufficient-balance failure', async () => {
    const fetchFn = vi.fn(async () => response({ title: 'NO_BALANCE', details: 'Payment Required' }, 402));
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('FAILED');
    expect(result.message).toMatch(/balance/i);
  });

  it('holds an uncertain create for reconciliation instead of assuming failure', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('socket hang up'); });
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result).toMatchObject({ status: 'PROCESSING', externalRef: 'HEROSMS-UNCERTAIN-41', raw: { transportUncertain: true } });
  });

  it('fails closed when the provider is disabled or has no API key', async () => {
    const disabled = createHerosmsProvider({ loadConfig: async () => ({ ...config, enabled: false }) });
    expect(await disabled.isConfigured()).toBe(false);
    await expect(disabled.purchase(purchase())).rejects.toMatchObject({ statusCode: 503, code: 'HEROSMS_NOT_CONFIGURED' });
    const keyless = createHerosmsProvider({ loadConfig: async () => ({ ...config, configured: false, hasApiKey: false, apiKey: undefined }) });
    expect(await keyless.isConfigured()).toBe(false);
    await expect(keyless.purchase(purchase())).rejects.toMatchObject({ code: 'HEROSMS_NOT_CONFIGURED' });
  });

  it('polls the legacy status endpoint and settles by service type', async () => {
    const fetchFn = vi.fn(async () => response('STATUS_WAIT_CODE'));
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });

    expect((await provider.checkStatus('635468024', { serviceType: 'VIRTUAL_NUMBER' })).status).toBe('SUCCESS');
    const url = new URL(String(fetchFn.mock.calls[0][0]));
    expect(url.searchParams.get('api_key')).toBe('test-herosms-key');
    const otp = await provider.checkStatus('635468024', { serviceType: 'OTP' });
    expect(otp.status).toBe('PROCESSING');
    expect(otp.message).toMatch(/waiting for the code/i);
    expect(url.origin + url.pathname).toBe('https://hero-sms.com/stubs/handler_api.php');
    expect(url.searchParams.get('action')).toBe('getStatus');
    expect(url.searchParams.get('id')).toBe('635468024');

    fetchFn.mockImplementation(async () => response('STATUS_CANCEL'));
    expect((await provider.checkStatus('635468024', { serviceType: 'VIRTUAL_NUMBER' })).status).toBe('FAILED');
    fetchFn.mockImplementation(async () => response('STATUS_OK:123456'));
    const received = await provider.checkStatus('635468024', { serviceType: 'OTP' });
    expect(received.status).toBe('PROCESSING');
    expect(received.message).toMatch(/awaiting customer verification/i);
  });

  it('treats a missing activation as FAILED and an uncertain ref as PROCESSING', async () => {
    const fetchFn = vi.fn(async () => response('NO_ACTIVATION'));
    const provider = createHerosmsProvider({ loadConfig: async () => config, fetchFn });
    expect(await provider.checkStatus('635468024')).toMatchObject({ status: 'FAILED', message: expect.stringMatching(/not found/i) });
    expect(await provider.checkStatus('HEROSMS-UNCERTAIN-41')).toMatchObject({ status: 'PROCESSING' });
    expect(await provider.checkStatus('not-an-activation')).toMatchObject({ status: 'FAILED' });
  });
});

describe('HeroSMS OTP, search, release and health', () => {
  it('confirms the code received on the activation without leaking the SMS text', async () => {
    const fetchFn = vi.fn(async () => response({
      data: { id: '3416693217', smsCode: '482913', smsText: 'Your Telegram code is 482913', phoneFrom: 'Telegram', receivedAt: '2026-12-15T10:01:00Z' },
    }));
    const approved = await checkHerosmsOtp('3416693217', '482913', { loadConfig: async () => config, fetchFn });
    expect(approved.approved).toBe(true);
    expect(approved.response).toEqual({ smsCode: '482913', status: 'CODE_MATCHED', receivedAt: '2026-12-15T10:01:00Z' });
    expect(JSON.stringify(approved.response)).not.toContain('Telegram');
    expect(String(fetchFn.mock.calls[0][0])).toBe('https://hero-sms.com/api/v1/activations/3416693217/otp/last');

    const mismatch = await checkHerosmsOtp('3416693217', '000000', { loadConfig: async () => config, fetchFn });
    expect(mismatch).toMatchObject({ approved: false, response: { status: 'CODE_MISMATCH' } });
  });

  it('reports a not-yet-received OTP as not approved, and validates the code shape', async () => {
    const fetchFn = vi.fn(async () => response({ title: 'NOT_FOUND', details: 'Not Found' }, 404));
    const waiting = await checkHerosmsOtp('3416693217', '123456', { loadConfig: async () => config, fetchFn });
    expect(waiting).toEqual({ approved: false, response: { smsCode: null, status: 'WAITING_FOR_CODE', receivedAt: null } });
    await expect(checkHerosmsOtp('3416693217', '12', { loadConfig: async () => config, fetchFn })).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_OTP_CODE' });
    await expect(checkHerosmsOtp('bad-ref', '123456', { loadConfig: async () => config, fetchFn })).rejects.toMatchObject({ code: 'INVALID_HEROSMS_ACTIVATION_ID' });
  });

  it('searches HeroSMS offers for a country and maps them to comparable rows', async () => {
    const offers = { data: { tg: { '19': { prices: { default: 0.15, retail: 0.15 }, counts: { total: 22598, physical: 12352 } } } } };
    const fetchFn = vi.fn(async () => response(offers));
    const rows = await searchHerosmsNumbers({ country: 'NG', services: 'tg', limit: 5 }, { loadConfig: async () => config, fetchFn });
    expect(rows).toEqual([{
      provider: 'HEROSMS', service_code: 'tg', country: 'NG', country_id: 19, verification_type: 'sms',
      price: 0.15, retail_price: 0.15, count: 22598, physical_count: 12352,
    }]);
    expect(String(fetchFn.mock.calls[0][0])).toBe('https://hero-sms.com/api/v1/activations/offers/sms?countries=19&services=tg');
    await expect(searchHerosmsNumbers({ country: 'ZZ' }, { loadConfig: async () => config, fetchFn })).rejects.toMatchObject({ statusCode: 400, code: 'HEROSMS_COUNTRY_UNSUPPORTED' });
    await expect(searchHerosmsNumbers({ country: 'NG', services: 'whatsapp' }, { loadConfig: async () => config, fetchFn })).rejects.toMatchObject({ code: 'HEROSMS_SERVICE_FILTER_INVALID' });
  });

  it('releases a number by cancelling the activation and fails closed on refusal', async () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }));
    await releaseHerosmsNumber('635468024', { loadConfig: async () => config, fetchFn });
    expect(String(fetchFn.mock.calls[0][0])).toBe('https://hero-sms.com/api/v1/activations/635468024');
    expect((fetchFn.mock.calls[0][1] as RequestInit).method).toBe('DELETE');

    const refusing = vi.fn(async () => response({ title: 'OTP_RECEIVED', details: 'Cannot terminate activation - OTP has been received on this number' }, 409));
    await expect(releaseHerosmsNumber('635468024', { loadConfig: async () => config, fetchFn: refusing })).rejects.toMatchObject({ statusCode: 502, code: 'HEROSMS_NUMBER_RELEASE_FAILED' });
    await expect(releaseHerosmsNumber('bad-ref', { loadConfig: async () => config, fetchFn })).rejects.toMatchObject({ code: 'INVALID_HEROSMS_ACTIVATION_ID' });
  });

  it('tests account credentials by reading the balance and maps BAD_KEY to an auth failure', async () => {
    const fetchFn = vi.fn(async () => response('ACCESS_BALANCE:12.5'));
    expect(await testHerosmsConnection({ loadConfig: async () => config, fetchFn })).toEqual({ connected: true, balance: 12.5 });
    const url = new URL(String(fetchFn.mock.calls[0][0]));
    expect(url.searchParams.get('action')).toBe('getBalance');
    expect(url.searchParams.get('api_key')).toBe('test-herosms-key');

    const rejecting = vi.fn(async () => response('BAD_KEY'));
    await expect(testHerosmsConnection({ loadConfig: async () => config, fetchFn: rejecting }))
      .rejects.toMatchObject({ statusCode: 502, code: 'HEROSMS_AUTH_FAILED' });
    await expect(testHerosmsConnection({ loadConfig: async () => ({ ...config, enabled: false }), fetchFn }))
      .rejects.toMatchObject({ statusCode: 503, code: 'HEROSMS_NOT_CONFIGURED' });
  });
});

describe('HeroSMS service and HTTP wiring', () => {
  it('routes OTP verification, number search and number release to the HeroSMS adapter', () => {
    const root = path.resolve(__dirname, '../..');
    const service = fs.readFileSync(path.join(root, 'backend/src/services/nigerianService.service.ts'), 'utf8');
    const controller = fs.readFileSync(path.join(root, 'backend/src/controllers/nigerianService.controller.ts'), 'utf8');
    const routes = fs.readFileSync(path.join(root, 'backend/src/routes/nigerianService.routes.ts'), 'utf8');
    expect(service).toContain('checkHerosmsOtp(order.external_ref, code)');
    expect(service).toContain("order.provider === 'HEROSMS'");
    expect(service).toContain('searchHerosmsNumbers({ country: input.country');
    expect(service).toContain('releaseHerosmsNumber(order.external_ref)');
    expect(service).not.toContain('createError(501');
    expect(controller).toContain("z.enum(['TWILIO', 'VONAGE', 'SANDBOX', 'HEROSMS'])");
    expect(controller).toContain('adminSaveHerosmsConfig');
    expect(routes).toContain("router.get('/admin/providers/herosms'");
    expect(routes).toContain("router.put('/admin/providers/herosms'");
    expect(routes).toContain("router.post('/admin/providers/herosms/test'");
  });
});
