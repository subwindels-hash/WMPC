import crypto from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { VonageFullConfig } from '../src/services/nigeria-providers/vonage.config.js';
import {
  checkVonageOtp,
  createVonageJwt,
  createVonageProvider,
  releaseVonageNumber,
  searchVonageNumbers,
  testVonageConnection,
  validateVonagePurchase,
} from '../src/services/nigeria-providers/vonage.provider.js';
import type { PurchaseInput } from '../src/services/nigeria-providers/types.js';

const keys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const privateKey = keys.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
const publicKey = keys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
const config: VonageFullConfig = {
  enabled: true, timeoutMs: 1000, senderId: 'WMPC', brand: 'WMPC',
  applicationId: 'aaaaaaaa-bbbb-cccc-dddd-0123456789ab', voiceFrom: '447700900000',
  voiceAnswerUrl: 'https://example.com/ncco', configured: true, voiceConfigured: true,
  hasApiKey: true, hasApiSecret: true, hasPrivateKey: true, hasSignatureSecret: false,
  apiKey: 'api-key', apiSecret: 'api-secret', privateKey,
};

function purchase(overrides: Partial<PurchaseInput> = {}): PurchaseInput {
  return {
    orderId: 32, requestId: 'NGSVC-32', requestedAt: new Date('2026-08-11T10:00:00Z'),
    serviceType: 'SMS', destination: '+2348012345678', productCode: 'send', amount: 100,
    currency: 'NGN', metadata: { message: 'Hello from WMPC' }, ...overrides,
  };
}
function response(body: unknown, status = 200): Response { return new Response(JSON.stringify(body), { status }); }
function body(init: RequestInit) { return new URLSearchParams(String(init.body)); }

describe('Vonage validation and JWT', () => {
  it('validates messages, channels and virtual-number country', () => {
    expect(() => validateVonagePurchase(purchase())).not.toThrow();
    expect(() => validateVonagePurchase(purchase({ metadata: {} }))).toThrow(/message/i);
    expect(() => validateVonagePurchase(purchase({ serviceType: 'OTP', productCode: 'email', metadata: {} }))).toThrow(/channel/i);
    expect(() => validateVonagePurchase(purchase({ serviceType: 'VIRTUAL_NUMBER', productCode: undefined, metadata: {} }))).toThrow(/country/i);
  });

  it('creates a short-lived RS256 application JWT', () => {
    const jwt = createVonageJwt(config, new Date('2026-08-11T10:00:00Z'));
    const [header, payload, signature] = jwt.split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toMatchObject({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toMatchObject({ application_id: config.applicationId, iat: 1786442400, exp: 1786442700 });
    expect(crypto.verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url'))).toBe(true);
  });
});

describe('Vonage provider operations', () => {
  it('sends SMS with Basic auth and form encoding', async () => {
    const fetchFn = vi.fn(async () => response({ messages: [{ status: '0', 'message-id': 'msg-1' }] }));
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('SUCCESS');
    expect(fetchFn.mock.calls[0][0]).toBe('https://rest.nexmo.com/sms/json');
    expect(fetchFn.mock.calls[0][1].headers.authorization).toBe(`Basic ${Buffer.from('api-key:api-secret').toString('base64')}`);
    expect(body(fetchFn.mock.calls[0][1]).get('text')).toBe('Hello from WMPC');
  });

  it('returns failed when Vonage rejects an SMS', async () => {
    const fetchFn = vi.fn(async () => response({ messages: [{ status: '3', 'error-text': 'Invalid number' }] }));
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn });
    expect((await provider.purchase(purchase())).status).toBe('FAILED');
  });

  it('starts Verify v2 OTP using a workflow', async () => {
    const fetchFn = vi.fn(async () => response({ request_id: 'verify-uuid' }, 202));
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase({ serviceType: 'OTP', productCode: 'voice', metadata: {} }));
    expect(result).toMatchObject({ status: 'PROCESSING', externalRef: 'verify-uuid' });
    const payload = JSON.parse(String(fetchFn.mock.calls[0][1].body));
    expect(payload.workflow).toEqual([{ channel: 'voice', to: '2348012345678' }]);
  });

  it('checks Verify v2 codes', async () => {
    const fetchFn = vi.fn(async () => response({ request_id: 'verify-uuid', status: 'completed' }));
    expect((await checkVonageOtp('verify-uuid', 'A234', { loadConfig: async () => config, fetchFn })).approved).toBe(true);
    expect(fetchFn.mock.calls[0][0]).toContain('/v2/verify/verify-uuid');
  });

  it('creates voice calls with a Bearer application JWT', async () => {
    const fetchFn = vi.fn(async () => response({ uuid: 'call-uuid', status: 'started' }, 201));
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn, now: () => new Date('2026-08-11T10:00:00Z') });
    expect(await provider.purchase(purchase({ serviceType: 'VOIP', metadata: {} }))).toMatchObject({ status: 'PROCESSING', externalRef: 'call-uuid' });
    expect(fetchFn.mock.calls[0][1].headers.authorization).toMatch(/^Bearer /);
    expect(JSON.parse(String(fetchFn.mock.calls[0][1].body))).toMatchObject({ from: { type: 'phone', number: '447700900000' } });
  });

  it('buys virtual numbers and returns encrypted-fulfilment data', async () => {
    const fetchFn = vi.fn(async () => response({ 'error-code': '200', 'error-code-label': 'success' }));
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase({ serviceType: 'VIRTUAL_NUMBER', destination: '+447700900001', productCode: 'GB', metadata: {} }));
    expect(result.status).toBe('SUCCESS');
    expect(result.externalRef).toBe('VONAGE-NUMBER-GB-447700900001');
    expect(result.fulfillment).toMatchObject({ phoneNumber: '+447700900001', country: 'GB' });
  });

  it('holds network-uncertain create operations for reconciliation', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('timeout'); });
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result).toMatchObject({ status: 'PROCESSING', externalRef: 'VONAGE-UNCERTAIN-32' });
  });

  it('polls voice call status', async () => {
    const fetchFn = vi.fn(async () => response({ uuid: 'call-uuid', status: 'completed' }));
    const provider = createVonageProvider({ loadConfig: async () => config, fetchFn });
    expect((await provider.checkStatus('call-uuid', { serviceType: 'VOIP' })).status).toBe('SUCCESS');
  });
});

describe('Vonage number lifecycle and health', () => {
  it('searches numbers with official query parameters', async () => {
    const numbers = [{ msisdn: '447700900001', cost: '1.25' }];
    const fetchFn = vi.fn(async () => response({ count: 1, numbers }));
    expect(await searchVonageNumbers({ country: 'GB', type: 'mobile-lvn', features: 'SMS,VOICE', pattern: '900', limit: 5 }, { loadConfig: async () => config, fetchFn })).toEqual(numbers);
    expect(fetchFn.mock.calls[0][0]).toContain('/number/search?country=GB');
  });

  it('cancels an owned number subscription', async () => {
    const fetchFn = vi.fn(async () => response({ 'error-code': '200', 'error-code-label': 'success' }));
    await releaseVonageNumber('VONAGE-NUMBER-GB-447700900001', { loadConfig: async () => config, fetchFn });
    expect(fetchFn.mock.calls[0][0]).toBe('https://rest.nexmo.com/number/cancel');
    expect(body(fetchFn.mock.calls[0][1]).get('msisdn')).toBe('447700900001');
  });

  it('tests account credentials without exposing them', async () => {
    const fetchFn = vi.fn(async () => response({ count: 2, numbers: [] }));
    expect(await testVonageConnection({ loadConfig: async () => config, fetchFn })).toEqual({ connected: true, count: 2 });
  });

  it('fails closed when disabled', async () => {
    const provider = createVonageProvider({ loadConfig: async () => ({ ...config, enabled: false }) });
    expect(await provider.isConfigured()).toBe(false);
    await expect(provider.purchase(purchase())).rejects.toThrow(/disabled|incomplete/i);
  });
});
