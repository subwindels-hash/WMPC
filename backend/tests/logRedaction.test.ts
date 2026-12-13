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
  const sms = worker.slice(worker.indexOf('async function sendSms'), worker.indexOf('try {', worker.indexOf('async function sendSms')));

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

it('removes download grants, challenges, step-up credentials and license keys',()=>{
  const grant='a'.repeat(64);
  const key='WIND'+'-AAAA'.repeat(8);
  const safe=JSON.stringify(redact({grant,challenge:grant,'X-Step-Up-Token':grant,message:`download ${key}`,body:JSON.stringify({grant})}));
  expect(safe).not.toContain(grant);
  expect(safe).not.toContain(key);
});
