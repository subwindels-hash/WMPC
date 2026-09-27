import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Behavioural cover for `src/utils/sms.ts`.
 *
 * Phase 11 hardened SMS delivery and proved it with a test that read the
 * source of `notification.worker.ts` as a string. That guard was true and
 * useless at the same time: it could only see the copy of `sendSms` it named,
 * and `giftCardDelivery.service.ts` held a second copy that still returned
 * `true` with no provider configured. Its caller marked the distribution SENT
 * and wrote a lifecycle event, so a gift-card bearer code was recorded as
 * delivered to someone who was never sent it.
 *
 * These tests run the transport instead of reading it.
 */

const ORIGINAL = { ...process.env };

// config/env.ts enforces extra invariants in production (a proxy hop count,
// Redis). They are unrelated to SMS but must be satisfied for the module to
// load, so a production-mode test exercises the real validator rather than a
// bypass of it.
const PRODUCTION_BASELINE = { TRUST_PROXY_HOPS: '1', REDIS_URL: 'redis://localhost:6379' };

/** Import a fresh copy of the transport with a specific environment. */
async function loadSms(overrides: Record<string, string | undefined>) {
  vi.resetModules();
  process.env = { ...ORIGINAL };
  const merged = overrides.NODE_ENV === 'production' ? { ...PRODUCTION_BASELINE, ...overrides } : overrides;
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  return (await import('../src/utils/sms.js')).sendSms;
}

const PHONE = '+2348012345678';
const OTP_BODY = 'Your WMPC verification code is 481902. Card code: WMPC-7F31-A02C.';

let logged: string[] = [];

beforeEach(() => {
  logged = [];
  vi.spyOn(console, 'log').mockImplementation((...args: unknown[]) => { logged.push(args.join(' ')); });
  vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => { logged.push(args.join(' ')); });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  process.env = { ...ORIGINAL };
});

describe('SMS transport with no provider configured', () => {
  it('fails in production instead of reporting a send that never happened', async () => {
    const sendSms = await loadSms({ NODE_ENV: 'production', SMS_API_URL: undefined, SMS_API_KEY: undefined });
    await expect(sendSms(PHONE, OTP_BODY, 'giftcard-sms')).resolves.toBe(false);
    expect(logged.join('\n')).toContain('no provider configured');
  });

  it('sinks in development and returns true so local work is not blocked', async () => {
    const sendSms = await loadSms({ NODE_ENV: 'development', SMS_API_URL: undefined, SMS_API_KEY: undefined });
    await expect(sendSms(PHONE, OTP_BODY)).resolves.toBe(true);
  });

  it('never writes the message body or the full number to the log', async () => {
    const sendSms = await loadSms({ NODE_ENV: 'development', SMS_API_URL: undefined, SMS_API_KEY: undefined });
    await sendSms(PHONE, OTP_BODY);
    const output = logged.join('\n');
    expect(output).not.toContain('481902');        // one-time code
    expect(output).not.toContain('WMPC-7F31-A02C'); // gift-card bearer code
    expect(output).not.toContain('8012345678');     // subscriber number
    expect(output).toContain('5678');               // last four, for support
    expect(output).toContain(`${OTP_BODY.length} chars`);
  });

  it('names the calling subsystem so an operator knows what stopped sending', async () => {
    const sendSms = await loadSms({ NODE_ENV: 'production', SMS_API_URL: undefined, SMS_API_KEY: undefined });
    await sendSms(PHONE, OTP_BODY, 'giftcard-sms');
    expect(logged.join('\n')).toContain('[giftcard-sms]');
  });
});

describe('SMS transport with a provider configured', () => {
  const configured = {
    NODE_ENV: 'production',
    SMS_API_URL: 'https://sms.example.test/send',
    SMS_API_KEY: 'k'.repeat(24),
    SMS_SENDER: 'WMPC',
  };

  it('posts the message and reports the provider verdict', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    const sendSms = await loadSms(configured);

    await expect(sendSms(PHONE, OTP_BODY)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(configured.SMS_API_URL);
    expect((init as { headers: Record<string, string> }).headers.Authorization).toBe(`Bearer ${configured.SMS_API_KEY}`);
    expect(JSON.parse((init as { body: string }).body)).toEqual({ to: PHONE, from: 'WMPC', message: OTP_BODY });
  });

  it('reports a provider rejection as a failure, not a send', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
    const sendSms = await loadSms(configured);
    await expect(sendSms(PHONE, OTP_BODY)).resolves.toBe(false);
  });

  it('redacts the request when the transport throws', async () => {
    // A fetch rejection carries the request: URL, headers and body. Logging
    // the raw object publishes the bearer token and the recipient.
    const failure = new Error(`POST ${configured.SMS_API_URL} failed for ${PHONE} with Bearer ${configured.SMS_API_KEY}`);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(failure));
    const sendSms = await loadSms(configured);

    await expect(sendSms(PHONE, OTP_BODY)).resolves.toBe(false);
    const output = logged.join('\n');
    expect(output).toContain('send failed');
    expect(output).not.toContain('8012345678');
    expect(output).not.toContain(configured.SMS_API_KEY);
  });
});
