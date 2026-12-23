import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ sendMail: vi.fn() }));

vi.mock('nodemailer', () => ({
  default: { createTransport: vi.fn(() => ({ sendMail: mocks.sendMail })) },
}));

/**
 * The SMTP transport (`utils/email.ts`) is the delivery path behind every
 * mandatory verification email. These tests pin its contract without ever
 * touching a network: test environments short-circuit to `true`, a missing
 * sender reports not-delivered instead of throwing an envelope error, and a
 * transport rejection is reported as `false` (callers log and allow resend).
 *
 * `env` is a lazy-parsing Proxy with no set trap, so each scenario resets
 * the module registry, mutates `process.env`, and re-imports the transport.
 */
const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
const ORIGINAL_EMAIL_FROM = process.env.EMAIL_FROM;

function restore(key: string, value: string | undefined) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

afterEach(() => {
  restore('NODE_ENV', ORIGINAL_NODE_ENV);
  restore('EMAIL_FROM', ORIGINAL_EMAIL_FROM);
  mocks.sendMail.mockReset();
  vi.resetModules();
});

async function loadSendEmail() {
  vi.resetModules();
  const mod = await import('../src/utils/email.js');
  return mod.sendEmail;
}

describe('email transport (sendEmail)', () => {
  it('short-circuits to delivered in the test environment without touching SMTP', async () => {
    process.env.NODE_ENV = 'test';
    const sendEmail = await loadSendEmail();
    await expect(sendEmail({ to: 'user@example.test', subject: 'Verify', text: 'body' })).resolves.toBe(true);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });

  it('sends through the configured transporter with the EMAIL_FROM sender', async () => {
    process.env.NODE_ENV = 'development';
    process.env.EMAIL_FROM = 'noreply@windels.com';
    mocks.sendMail.mockResolvedValueOnce({ messageId: 'test-id' });
    const sendEmail = await loadSendEmail();
    await expect(sendEmail({ to: 'user@example.test', subject: 'Verify', text: 'body' })).resolves.toBe(true);
    expect(mocks.sendMail).toHaveBeenCalledTimes(1);
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      from: 'noreply@windels.com',
      to: 'user@example.test',
      subject: 'Verify',
    }));
  });

  it('reports not-delivered when the transport rejects', async () => {
    process.env.NODE_ENV = 'development';
    process.env.EMAIL_FROM = 'noreply@windels.com';
    mocks.sendMail.mockRejectedValueOnce(new Error('connect ECONNREFUSED 127.0.0.1:1025'));
    const sendEmail = await loadSendEmail();
    await expect(sendEmail({ to: 'user@example.test', subject: 'Verify', text: 'body' })).resolves.toBe(false);
  });

  it('reports not-delivered without calling SMTP when EMAIL_FROM is unset', async () => {
    process.env.NODE_ENV = 'development';
    delete process.env.EMAIL_FROM;
    const sendEmail = await loadSendEmail();
    await expect(sendEmail({ to: 'user@example.test', subject: 'Verify', text: 'body' })).resolves.toBe(false);
    expect(mocks.sendMail).not.toHaveBeenCalled();
  });
});
