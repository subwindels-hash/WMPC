import { describe, it, expect } from 'vitest';
import { hasConflict, validateSubmission, encryptSecret, decryptSecret } from '../src/services/intelligence.service.js';

describe('scheduling: conflict detection', () => {
  const e1 = { start: new Date('2026-08-03T10:00Z'), end: new Date('2026-08-03T11:00Z') };
  it('detects overlapping events', () => {
    expect(hasConflict(e1, { start: new Date('2026-08-03T10:30Z'), end: new Date('2026-08-03T11:30Z') })).toBe(true);
  });
  it('no conflict for back-to-back', () => {
    expect(hasConflict(e1, { start: new Date('2026-08-03T11:00Z'), end: new Date('2026-08-03T12:00Z') })).toBe(false);
  });
  it('no conflict for non-adjacent', () => {
    expect(hasConflict(e1, { start: new Date('2026-08-03T14:00Z'), end: new Date('2026-08-03T15:00Z') })).toBe(false);
  });
});

describe('forms: submission validation', () => {
  const fields = [{ name: 'email', required: true }, { name: 'phone', required: false }, { name: 'name', required: true }];
  it('passes when all required fields present', () => {
    expect(validateSubmission(fields, { email: 'a@b.com', name: 'Ada' }).ok).toBe(true);
  });
  it('fails when a required field is missing', () => {
    const r = validateSubmission(fields, { email: 'a@b.com' });
    expect(r.ok).toBe(false);
    expect(r.missing).toContain('name');
  });
  it('passes when optional field missing', () => {
    expect(validateSubmission(fields, { email: 'a@b.com', name: 'Ada' }).ok).toBe(true);
  });
});

describe('secrets: encrypt/decrypt roundtrip', () => {
  const key = 'test-master-key-for-unit-tests-only';
  it('encrypts and decrypts correctly', () => {
    const enc = encryptSecret('my-secret-password-123', key);
    expect(enc).not.toBe('my-secret-password-123');
    expect(decryptSecret(enc, key)).toBe('my-secret-password-123');
  });
  it('fails with wrong key', () => {
    const enc = encryptSecret('secret', key);
    expect(() => decryptSecret(enc, 'wrong-key-12345678901234567890123456789012')).toThrow();
  });
});
