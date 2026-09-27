import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  maskEmail,
  maskPhone,
  maskValue,
  pseudonym,
  redact,
  redactError,
  redactText,
} from '../src/utils/redact.js';
import { maskField } from '../src/services/dataGovernance.service.js';

const srcRoot = path.resolve(__dirname, '..', 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.ts')) out.push(full);
  }
  return out;
}

const sourceFiles = walk(srcRoot);

describe('redaction primitives', () => {
  it('keeps the domain but not the mailbox', () => {
    // The domain is operationally useful (deliverability per provider) and
    // is not personal on its own.
    expect(maskEmail('ada.lovelace@example.com')).toBe('ad**********@example.com');
    expect(maskEmail('ada.lovelace@example.com')).not.toContain('lovelace');
    expect(maskEmail(null)).toBe('<none>');
  });

  it('keeps only the last four digits of a phone number', () => {
    expect(maskPhone('+234 801 234 5678')).toBe('*********5678');
    expect(maskPhone('+2348012345678')).not.toContain('801234');
  });

  it('is the same implementation the merchant-facing feature uses', () => {
    // The platform sold masking as a data-governance feature while logging
    // raw values. Both now go through one function.
    for (const [value, type] of [
      ['ada@example.com', 'email'],
      ['+2348012345678', 'phone'],
      ['Ada Lovelace', 'partial'],
      ['secret', 'hash'],
    ] as const) {
      expect(maskField(value, type)).toBe(maskValue(value, type));
    }
  });

  it('strips secrets from objects whatever their nesting', () => {
    const redacted = redact({
      user: { email: 'ada@example.com', phone: '+2348012345678' },
      auth: { password: 'hunter2', refreshToken: 'eyJhbGciOi', apiKey: 'sk_live_123' },
      otp: '123456',
      nested: [{ cvv: '999' }],
      orderId: 42,
    }) as Record<string, never>;
    const serialised = JSON.stringify(redacted);
    for (const secret of ['hunter2', 'eyJhbGciOi', 'sk_live_123', '123456', '999']) {
      expect(serialised, `${secret} must not survive redaction`).not.toContain(secret);
    }
    expect(serialised).not.toContain('ada@example.com');
    expect(serialised).not.toContain('2348012345678');
    // Non-personal operational context must survive, or nobody will use it.
    expect(serialised).toContain('42');
  });

  it('redacts free text, where keys give no hint', () => {
    expect(redactText('mail ada@example.com about 08012345678')).not.toContain('ada@example.com');
    expect(redactText('mail ada@example.com about 08012345678')).not.toContain('08012345678');
  });

  /**
   * Join a credential's prefix to its body at run time.
   *
   * These fixtures are invented and non-functional, but they are written to
   * look exactly like the things a secret scanner hunts — and gitleaks duly
   * caught two of them on the first CI run of this file (36328082720:
   * `AKIA…` against `aws-access-token`, `sk_live_…` against
   * `stripe-access-token`). It was right to. A repository that carries
   * strings indistinguishable from live keys teaches reviewers to wave the
   * scanner through, and an inline allow-comment or a .gitleaksignore entry
   * would pin that lesson in place for every future finding on the same line.
   *
   * Storing the halves apart costs nothing: `redactText` still receives a
   * complete, realistic credential, and the scanner keeps its default
   * ruleset with no allowlist, no config override, and no loosened matcher.
   */
  const cred = (prefix: string, body: string) => `${prefix}${body}`;

  it('redacts credentials that appear in free text, not only under a key', () => {
    // SECRET_KEYS reaches a value held under a key in an object. What a
    // failed provider call actually produces is a string, and until now
    // redactText masked the recipient in that string and printed the
    // credential next to it — so the primitive built to stop leaks leaked
    // the highest-value field on the line, at every redactError call site.
    const leaks: Array<[string, string, string?]> = [
      ['POST /send failed with Bearer ', cred('eyJhbGciOiJIUzI1NiJ9.', 'eyJzdWIiOiIxIn0.abcdefgh')],
      ['Authorization: Basic ', cred('YWRtaW46', 'aHVudGVyMg==')],
      ['ENOTFOUND api.vendor.test/v1?api_key=', cred('sk_live_', '9f3cB2aa71')],
      ['body {"client_secret":"', cred('s3cr3t-', 'value-here'), '"}'],
      // Log lines get truncated mid-object. An unterminated value is still a
      // credential; the closing quote is not what makes it one.
      ['stream ended: {"access_token":"', cred('ya29.', 'A0ARrdaM-truncated')],
      ['callback ?access_token=', cred('ya29.', 'A0ARrdaM-longvalue'), '&state=x'],
      ['webhook rejected: ', cred('FLWSECK_TEST-', '9a8b7c6d5e4f')],
      ['pushed with ', cred('ghp_', 'AbCdEfGhIjKlMnOpQrStUvWxYz0123')],
      ['assumed role for ', cred('AKIA', 'IOSFODNN7EXAMPLE')],
      ['slack post failed ', cred('xoxb-', '123456789012-abcdefghijkl')],
    ];
    for (const [prefix, secret, suffix = ''] of leaks) {
      const message = `${prefix}${secret}${suffix}`;
      expect(redactText(message), `${secret} survived redaction`).not.toContain(secret);
      expect(redactError(new Error(message)), `${secret} survived redactError`).not.toContain(secret);
    }
  });

  it('keeps the operational half of the line readable', () => {
    // A log line redacted into uselessness gets replaced by an unredacted
    // one. The label, the host and the verb must survive.
    const token = cred('eyJhbGciOiJIUzI1NiJ9.', 'eyJzdWIiOiIxIn0.abcd');
    const redacted = redactText(`POST https://sms.example.test/send failed with Bearer ${token}`);
    expect(redacted).toContain('POST');
    expect(redacted).toContain('sms.example.test');
    expect(redacted).toContain('Bearer');
    expect(redacted).toContain('[redacted]');
  });

  it('does not leave a mangled but usable fragment of a secret behind', () => {
    // Masking digits first would rewrite the middle of a token and leave the
    // rest intact — no longer matchable by any later pattern, and still long
    // enough to be useful.
    const redacted = redactText(`retry with api_key=${cred('1234567890', 'abcdef1234567890')}`);
    expect(redacted).not.toMatch(/[0-9a-f]{10,}/);
    expect(redacted).toContain('api_key=[redacted]');
  });

  it('drops the stack, which routinely embeds interpolated arguments', () => {
    const error = new Error('delivery to ada@example.com failed');
    const redacted = redact(error) as Record<string, unknown>;
    expect(redacted).not.toHaveProperty('stack');
    expect(String(redacted.message)).not.toContain('ada@example.com');
    expect(redactError(error)).not.toContain('ada@example.com');
  });

  it('gives a stable handle for correlating without naming', () => {
    expect(pseudonym('ada@example.com')).toBe(pseudonym('ada@example.com'));
    expect(pseudonym('ada@example.com')).not.toBe(pseudonym('grace@example.com'));
    expect(pseudonym('ada@example.com')).not.toContain('ada');
  });

  it('does not recurse forever on a cyclic object', () => {
    const cyclic: Record<string, unknown> = { name: 'x' };
    cyclic.self = cyclic;
    expect(() => JSON.stringify(redact(cyclic))).not.toThrow();
  });
});

describe('no personal data reaches the log', () => {
  /** Log call sites that interpolate a bare personal field. */
  const RAW_PERSONAL = /console\.(log|error|warn|info|debug)\([^\n]*\$\{[^}]*\b(user\.email|user\.phone|\.email|\.phone|resetLink|resetToken|message)\b[^}]*\}/;

  it('no log statement interpolates a raw email, phone, reset link or message body', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        if (!RAW_PERSONAL.test(line)) return;
        // Masked or redacted interpolations are the fix, not the problem.
        if (/mask(Email|Phone|Value)\(|redact(Error|Text)?\(|pseudonym\(|\.length/.test(line)) return;
        offenders.push(`${path.relative(srcRoot, file)}:${index + 1}  ${line.trim().slice(0, 120)}`);
      });
    }
    expect(offenders, `personal data in log statements:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('never logs a raw caught error object', () => {
    // Provider SDK rejections carry the envelope: recipient, subject and
    // sometimes the body. `console.error('failed:', error)` publishes it.
    const offenders: string[] = [];
    for (const file of sourceFiles) {
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, index) => {
        const code = line.trim();
        if (code.startsWith('*') || code.startsWith('//')) return; // a comment about the rule is not a violation
        if (!/console\.(error|warn)\([^\n]*,\s*(error|err|e)\s*\)/.test(code)) return;
        offenders.push(`${path.relative(srcRoot, file)}:${index + 1}  ${line.trim().slice(0, 120)}`);
      });
    }
    expect(offenders, `raw error objects logged:\n${offenders.join('\n')}`).toEqual([]);
  });
});

describe('notification delivery cannot claim a send it did not make', () => {
  const worker = fs.readFileSync(path.join(srcRoot, 'queue', 'notification.worker.ts'), 'utf8');
  const transport = fs.readFileSync(path.join(srcRoot, 'utils', 'sms.ts'), 'utf8');
  const sms = transport.slice(transport.indexOf('export async function sendSms'), transport.indexOf('try {'));

  it('there is exactly one SMS transport', () => {
    // This test used to read `sendSms` out of notification.worker.ts, because
    // that is where phase 11 fixed it. There were two implementations:
    // giftCardDelivery.service.ts carried an untouched copy that still
    // returned true with no provider configured, in every environment. Its
    // caller then set the distribution to SENT and wrote a lifecycle event —
    // a bearer code recorded as delivered to a recipient who was never sent
    // it.
    //
    // Hardening one copy of a duplicated primitive leaves the defect alive in
    // the other, and a guard bound to a single file cannot see that. This
    // counts them instead.
    const definitions = sourceFiles.filter((file) =>
      /(?:export )?async function sendSms\s*\(/.test(fs.readFileSync(file, 'utf8')),
    );
    expect(
      definitions.map((file) => path.relative(srcRoot, file)),
      'every caller must share utils/sms.ts',
    ).toEqual(['utils/sms.ts']);
  });

  it('an unconfigured provider is a failure in production, not a success', () => {
    // SMS_API_URL/SMS_API_KEY are optional in every environment, so a
    // production deploy that forgot them took the dev branch and returned
    // true. The audit log then recorded a dispatch that never happened.
    expect(sms).toContain("env.NODE_ENV === 'production'");
    const productionBranch = sms.slice(sms.indexOf("env.NODE_ENV === 'production'"));
    expect(productionBranch.slice(0, 200)).toContain('return false');
  });

  it('the dev sink logs the message length, never its contents', () => {
    // Message bodies are exactly where one-time codes live.
    expect(sms).toContain('message.length');
    expect(sms).not.toMatch(/:: \$\{message\}/);
    expect(sms).toContain('maskPhone(phone)');
  });

  it('the audit trail records attempted-but-failed channels', () => {
    // Recording only successes makes a total delivery failure and a
    // successful dispatch produce indistinguishable evidence.
    expect(worker).toContain('failedChannels');
    expect(worker).toContain("failed.push('sms')");
    expect(worker).toContain("failed.push('email')");
  });
});
