import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Email delivery through the REAL sendEmail/nodemailer transport path, proven
 * against the dev SMTP sink (scripts/dev-smtp-sink.mjs). This is the delivery
 * half of the email-verification module: the register→issue→redeem flow itself
 * is covered by emailVerification.db.test.ts / emailVerificationContract.test.ts,
 * and the sink also serves the live dev environment (see
 * docs/ops/email-delivery-closure-2026-12-20.md).
 *
 * env.ts parses process.env on first access, so SMTP_* / NODE_ENV are set
 * BEFORE utils/email.js is imported — the transporter the test exercises is
 * exactly the one production code builds.
 */
const captureFile = path.join(os.tmpdir(), `wmpc-smtp-capture-${process.pid}-${Date.now()}.jsonl`);

type SinkHandle = { port: number; close: () => Promise<void> };
type EmailModule = {
  sendEmail: (m: { to: string; subject: string; text: string; html?: string }) => Promise<boolean>;
  renderTemplate: (t: string, v: Record<string, string>) => string;
};

describe('email delivery via the SMTP transport (dev sink)', () => {
  let sink: SinkHandle;
  let email: EmailModule;

  beforeAll(async () => {
    process.env.SMTP_SINK_CAPTURE = captureFile;
    // @ts-expect-error -- plain ESM JS tool without type declarations
    const sinkModule = await import('../scripts/dev-smtp-sink.mjs');
    sink = await sinkModule.startSink({ host: '127.0.0.1', port: 0, captureFile });

    process.env.NODE_ENV = 'development'; // defeat sendEmail's test short-circuit
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = String(sink.port);
    process.env.SMTP_USER = '';
    process.env.SMTP_PASS = '';
    process.env.EMAIL_FROM = 'noreply@windels.com';

    email = (await import('../src/utils/email.js')) as unknown as EmailModule;
  }, 20000);

  afterAll(async () => {
    await sink.close();
    fs.rmSync(captureFile, { force: true });
    process.env.NODE_ENV = 'test';
  });

  const captured = () =>
    fs.readFileSync(captureFile, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));

  it('delivers a verification-shaped email end-to-end and the sink captures the token', async () => {
    const token = 'f'.repeat(16) + Math.random().toString(16).slice(2, 10);
    const link = `https://app.example.com/verify-email?token=${token}`;
    const body = email.renderTemplate('Confirm your account with token {{token}}: {{link}}', { token, link });

    const ok = await email.sendEmail({
      to: 'new.user@example.com',
      subject: 'Verify your email address',
      text: body,
      html: `<p>${body}</p>`,
    });
    expect(ok).toBe(true);

    const messages = captured();
    expect(messages).toHaveLength(1);
    expect(messages[0].from).toContain('noreply@windels.com');
    expect(messages[0].to).toContain('new.user@example.com');
    expect(messages[0].subject).toBe('Verify your email address');
    // multipart/alternative decoding must recover the token from both parts
    expect(messages[0].text).toContain(token);
    expect(messages[0].text).toContain(link);
    expect(messages[0].html).toContain(token);
  });

  it('captures multiple messages in order (resend path)', async () => {
    expect(await email.sendEmail({ to: 'a@example.com', subject: 'first', text: 'one' })).toBe(true);
    expect(await email.sendEmail({ to: 'b@example.com', subject: 'second', text: 'two' })).toBe(true);
    const subjects = captured().map((m) => m.subject);
    expect(subjects).toEqual(['Verify your email address', 'first', 'second']);
    expect(captured()[2].text).toContain('two');
  });

  it('sendEmail returns false (does not throw) when the transport is unreachable', async () => {
    const { vi } = await import('vitest');
    vi.resetModules(); // fresh module graph -> a fresh, uncached transporter
    process.env.SMTP_PORT = '1'; // nothing listens here
    const fresh = (await import('../src/utils/email.js')) as unknown as EmailModule;
    const ok = await fresh.sendEmail({ to: 'nobody@example.com', subject: 'x', text: 'y' });
    expect(ok).toBe(false);
    // restore a working transport for any later use
    process.env.SMTP_PORT = String(sink.port);
  }, 30000);
});
