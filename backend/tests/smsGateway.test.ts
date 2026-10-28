import { afterEach, describe, expect, it, vi } from 'vitest';
import { EudorSmsGateway, validateSmsProviderUrl } from '../src/services/sms/gateway.js';

const request = { reference: 'W0123456789ABCD', sender: 'WMPC', recipient: '+2348012345678', body: 'Hello', messageType: 'TRANSACTIONAL' as const, unicode: false };
const previous = process.env.SMS_EUDOR_ALLOWED_HOSTS;
afterEach(() => { process.env.SMS_EUDOR_ALLOWED_HOSTS = previous; vi.restoreAllMocks(); });
function gateway(fetcher: typeof fetch) {
  process.env.SMS_EUDOR_ALLOWED_HOSTS = 'sms.example.test';
  return new EudorSmsGateway({ baseUrl: 'https://sms.example.test', apiKey: 'test-only-secret', timeoutMs: 3000 }, fetcher);
}

describe('Eudor SMS gateway contract', () => {
  it('only accepts an explicitly allowlisted HTTPS origin', () => {
    expect(validateSmsProviderUrl('https://sms.example.test/', 'sms.example.test')).toBe('https://sms.example.test');
    for (const url of ['http://sms.example.test', 'https://127.0.0.1', 'https://sms.example.test/path', 'https://secret@sms.example.test', 'https://other.example.test']) {
      expect(() => validateSmsProviderUrl(url, 'sms.example.test')).toThrow();
    }
  });
  it('submits the documented request and calls acceptance acceptance, not delivery', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'success', ref_id: request.reference, request_id: 'sms-abc' }), { status: 200 }));
    const result = await gateway(fetcher as unknown as typeof fetch).submit(request);
    expect(result).toEqual({ outcome: 'ACCEPTED', requestId: 'sms-abc' });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe('https://sms.example.test/v1/sms/send');
    expect(JSON.parse(options.body)).toMatchObject({ ref_id: request.reference, sender_id: 'WMPC', recipient: request.recipient, message: 'Hello', unicode: false, delivery_report: true });
    expect(options.headers.Authorization).toBe('Bearer test-only-secret');
    expect(options.redirect).toBe('error');
    expect(JSON.stringify(result)).not.toContain('secret');
  });
  it('uses the promotional endpoint and recipients array', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'success', ref_id: request.reference, request_id: 'sms-def' }), { status: 200 }));
    await gateway(fetcher as unknown as typeof fetch).submit({ ...request, messageType: 'PROMOTIONAL' });
    expect(fetcher.mock.calls[0][0]).toContain('/v1/sms/promotional');
    expect(JSON.parse(fetcher.mock.calls[0][1].body).recipients).toEqual([request.recipient]);
  });
  it('refunds only the documented explicit invalid-recipient response, and treats ambiguous results as unknown without retry', async () => {
    const invalid = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'invalid_recipient' }), { status: 400 }));
    expect(await gateway(invalid as unknown as typeof fetch).submit(request)).toEqual({ outcome: 'REJECTED', reason: 'invalid_recipient' });
    for (const status of [401, 409, 429, 500]) {
      const fetcher = vi.fn().mockResolvedValue(new Response('{}', { status }));
      expect((await gateway(fetcher as unknown as typeof fetch).submit(request)).outcome).toBe('UNKNOWN');
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
    for (const refId of [undefined, 'different-request']) {
      const mismatched = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'success', ref_id: refId, request_id: 'sms-unrelated' }), { status: 200 }));
      expect((await gateway(mismatched as unknown as typeof fetch).submit(request)).outcome).toBe('UNKNOWN');
    }
    const timeout = vi.fn().mockRejectedValue(new Error('sensitive provider details'));
    const outcome = await gateway(timeout as unknown as typeof fetch).submit(request);
    expect(outcome).toEqual({ outcome: 'UNKNOWN', reason: 'transport_outcome_unknown' });
    expect(timeout).toHaveBeenCalledTimes(1);
  });
  it('polls authenticated status separately from submission', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'delivered' }), { status: 200 }));
    expect(await gateway(fetcher as unknown as typeof fetch).status('sms-abc', request.recipient)).toBe('DELIVERED');
    expect(fetcher.mock.calls[0][0]).toContain('/v1/sms/status/sms-abc/');
    expect(fetcher.mock.calls[0][1].headers.Authorization).toBe('Bearer test-only-secret');
    for (const data of [
      { request_id: 'another-request', recipient: request.recipient, status: 'delivered' },
      { request_id: 'sms-abc', recipient: '+2348099999999', status: 'delivered' },
    ]) {
      const mismatched = vi.fn().mockResolvedValue(new Response(JSON.stringify(data), { status: 200 }));
      expect(await gateway(mismatched as unknown as typeof fetch).status('sms-abc', request.recipient)).toBeNull();
    }
    const withoutPlus = vi.fn().mockResolvedValue(new Response(JSON.stringify({ request_id: 'sms-abc', recipient: '2348012345678', status: 'delivered' }), { status: 200 }));
    expect(await gateway(withoutPlus as unknown as typeof fetch).status('sms-abc', request.recipient)).toBe('DELIVERED');
  });
});
