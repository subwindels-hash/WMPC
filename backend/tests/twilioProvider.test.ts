import { describe, expect, it, vi } from 'vitest';
import type { TwilioFullConfig } from '../src/services/nigeria-providers/twilio.config.js';
import {
  checkTwilioOtp,
  createTwilioProvider,
  normalizeTwilioResponse,
  releaseTwilioNumber,
  searchTwilioNumbers,
  testTwilioConnection,
  validateTwilioPurchase,
} from '../src/services/nigeria-providers/twilio.provider.js';
import type { PurchaseInput } from '../src/services/nigeria-providers/types.js';

const hex = 'a'.repeat(32);
const config: TwilioFullConfig = {
  enabled: true,
  timeoutMs: 1000,
  configured: true,
  hasAccountSid: true,
  hasAuthToken: true,
  accountSid: `AC${hex}`,
  authToken: 'auth-secret',
  senderNumber: '+15017122661',
  messagingServiceSid: `MG${hex}`,
  verifyServiceSid: `VA${hex}`,
  whatsappFrom: '+14155238886',
  voiceFrom: '+15017122661',
  voiceAnswerUrl: 'https://example.com/twiml',
};

function purchase(overrides: Partial<PurchaseInput> = {}): PurchaseInput {
  return {
    orderId: 21,
    requestId: 'NGSVC-21',
    requestedAt: new Date('2026-08-11T10:00:00Z'),
    serviceType: 'SMS',
    destination: '+2348012345678',
    productCode: 'send',
    amount: 100,
    currency: 'NGN',
    metadata: { message: 'Hello from WMPC' },
    ...overrides,
  };
}

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function form(init: RequestInit): URLSearchParams {
  return new URLSearchParams(String(init.body));
}

describe('Twilio validation and status normalization', () => {
  it('requires E.164 destinations and bounded message bodies', () => {
    expect(() => validateTwilioPurchase(purchase())).not.toThrow();
    expect(() => validateTwilioPurchase(purchase({ destination: '08012345678' }))).toThrow(/E\.164/);
    expect(() => validateTwilioPurchase(purchase({ metadata: {} }))).toThrow(/message/i);
  });

  it('validates OTP channels and supported services', () => {
    expect(() => validateTwilioPurchase(purchase({ serviceType: 'OTP', productCode: 'whatsapp', metadata: {} }))).not.toThrow();
    expect(() => validateTwilioPurchase(purchase({ serviceType: 'OTP', productCode: 'email', metadata: {} }))).toThrow(/channel/i);
    expect(() => validateTwilioPurchase(purchase({ serviceType: 'AIRTIME' }))).toThrow(/does not support/i);
  });

  it('normalizes terminal and in-flight Twilio states', () => {
    expect(normalizeTwilioResponse({ sid: `SM${hex}`, status: 'delivered' }, 'x').status).toBe('SUCCESS');
    expect(normalizeTwilioResponse({ sid: `SM${hex}`, status: 'queued' }, 'x').status).toBe('PROCESSING');
    expect(normalizeTwilioResponse({ sid: `SM${hex}`, status: 'undelivered' }, 'x').status).toBe('FAILED');
    expect(normalizeTwilioResponse({ sid: `CA${hex}`, status: 'completed' }, 'x').status).toBe('SUCCESS');
    expect(normalizeTwilioResponse({ sid: `CA${hex}`, status: 'no-answer' }, 'x').status).toBe('FAILED');
  });

  it('extracts purchased phone numbers for encrypted fulfilment', () => {
    const result = normalizeTwilioResponse({ sid: `PN${hex}`, status: 'in-use', phone_number: '+15005550006' }, 'x');
    expect(result.status).toBe('SUCCESS');
    expect(result.fulfillment).toEqual({ providerResourceId: `PN${hex}`, phoneNumber: '+15005550006', status: 'in-use' });
  });
});

describe('Twilio create operations', () => {
  it('sends SMS with Basic auth and form encoding', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `SM${hex}`, status: 'queued' }));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    expect((await provider.purchase(purchase())).status).toBe('PROCESSING');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toContain(`/Accounts/${config.accountSid}/Messages.json`);
    expect(init.headers.authorization).toBe(`Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64')}`);
    expect(form(init).get('To')).toBe('+2348012345678');
    expect(form(init).get('Body')).toBe('Hello from WMPC');
    expect(form(init).get('MessagingServiceSid')).toBe(config.messagingServiceSid);
  });

  it('formats WhatsApp channel addresses', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `SM${hex}`, status: 'queued' }));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    await provider.purchase(purchase({ serviceType: 'WHATSAPP' }));
    const params = form(fetchFn.mock.calls[0][1]);
    expect(params.get('To')).toBe('whatsapp:+2348012345678');
    expect(params.get('From')).toBe(`whatsapp:${config.whatsappFrom}`);
  });

  it('starts OTP through Verify v2', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `VE${hex}`, status: 'pending' }));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase({ serviceType: 'OTP', productCode: 'sms', metadata: {} }));
    expect(result.status).toBe('PROCESSING');
    expect(fetchFn.mock.calls[0][0]).toContain(`/Services/${config.verifyServiceSid}/Verifications`);
    expect(form(fetchFn.mock.calls[0][1]).get('Channel')).toBe('sms');
  });

  it('creates outbound calls only with admin-owned voice configuration', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `CA${hex}`, status: 'queued' }));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    await provider.purchase(purchase({ serviceType: 'VOIP', metadata: {} }));
    const params = form(fetchFn.mock.calls[0][1]);
    expect(params.get('From')).toBe(config.voiceFrom);
    expect(params.get('Url')).toBe(config.voiceAnswerUrl);
  });

  it('provisions an explicitly selected available number', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `PN${hex}`, phone_number: '+15005550006' }));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase({ serviceType: 'VIRTUAL_NUMBER', destination: '+15005550006', metadata: {} }));
    expect(result.status).toBe('SUCCESS');
    expect(form(fetchFn.mock.calls[0][1]).get('PhoneNumber')).toBe('+15005550006');
  });

  it('treats rejected HTTP responses as definitive failures', async () => {
    const fetchFn = vi.fn(async () => response({ code: 21211, message: 'Invalid To number' }, 400));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('FAILED');
    expect(result.message).toMatch(/invalid/i);
  });

  it('holds interrupted create requests for reconciliation instead of refund/retry', async () => {
    const fetchFn = vi.fn(async () => { throw new Error('socket reset'); });
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    const result = await provider.purchase(purchase());
    expect(result.status).toBe('PROCESSING');
    expect(result.externalRef).toBe('TWILIO-UNCERTAIN-21');
    expect(result.message).toMatch(/reconciliation/i);
  });
});

describe('Twilio follow-up and number lifecycle', () => {
  it('polls message and call resources by SID prefix', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `SM${hex}`, status: 'delivered' }));
    const provider = createTwilioProvider({ loadConfig: async () => config, fetchFn });
    expect((await provider.checkStatus(`SM${hex}`)).status).toBe('SUCCESS');
    expect(fetchFn.mock.calls[0][0]).toContain(`/Messages/SM${hex}.json`);
  });

  it('checks an OTP code through VerificationCheck', async () => {
    const fetchFn = vi.fn(async () => response({ sid: `VE${hex}`, status: 'approved' }));
    expect((await checkTwilioOtp('+2348012345678', '123456', { loadConfig: async () => config, fetchFn })).approved).toBe(true);
    expect(form(fetchFn.mock.calls[0][1]).get('Code')).toBe('123456');
  });

  it('searches the generally available phone-number catalog', async () => {
    const numbers = [{ phone_number: '+15005550006' }];
    const fetchFn = vi.fn(async () => response({ available_phone_numbers: numbers }));
    expect(await searchTwilioNumbers({ country: 'US', type: 'Local', contains: '500', limit: 5 }, { loadConfig: async () => config, fetchFn })).toEqual(numbers);
    expect(fetchFn.mock.calls[0][0]).toContain('/AvailablePhoneNumbers/US/Local.json?');
    expect(fetchFn.mock.calls[0][0]).toContain('Contains=500');
  });

  it('releases a number with DELETE and supports account health checks', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(response({ sid: config.accountSid, status: 'active' }));
    await releaseTwilioNumber(`PN${hex}`, { loadConfig: async () => config, fetchFn });
    expect(fetchFn.mock.calls[0][1].method).toBe('DELETE');
    expect((await testTwilioConnection({ loadConfig: async () => config, fetchFn })).connected).toBe(true);
  });

  it('fails closed when credentials are disabled', async () => {
    const provider = createTwilioProvider({ loadConfig: async () => ({ ...config, enabled: false }) });
    expect(await provider.isConfigured()).toBe(false);
    await expect(provider.purchase(purchase())).rejects.toThrow(/disabled|incomplete/i);
  });
});
