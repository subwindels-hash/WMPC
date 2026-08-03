import { describe, it, expect, beforeAll } from 'vitest';
import { generateSecret, verifyTotp } from '../src/services/twoFactor.service.js';
import { generateSync } from 'otplib';

describe('two-factor authentication (TOTP)', () => {
  let secret: string;
  let otpauthUrl: string;

  beforeAll(() => {
    const result = generateSecret('test@windels.com');
    secret = result.secret;
    otpauthUrl = result.otpauthUrl;
  });

  it('generates a secret and otpauth URL', () => {
    expect(secret).toBeTruthy();
    expect(otpauthUrl).toContain('otpauth://totp/');
    expect(otpauthUrl).toContain('WMPC');
  });

  it('accepts a valid TOTP code', () => {
    const token = generateSync({ secret });
    expect(verifyTotp(secret, token)).toBe(true);
  });

  it('rejects an invalid code', () => {
    expect(verifyTotp(secret, '000000')).toBe(false);
  });

  it('rejects malformed tokens', () => {
    expect(verifyTotp(secret, 'abc')).toBe(false);
    expect(verifyTotp(secret, '')).toBe(false);
  });
});
