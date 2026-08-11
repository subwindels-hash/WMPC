import { describe, it, expect } from 'vitest';
import { anonymize, classifyData, maskField, privacyHash, pseudonymize, safeEqual } from '../src/services/dataGovernance.service.js';

describe('Data Governance privacy hashing', () => {
  it('uses deterministic SHA-256 hashes instead of weak rolling hashes', () => {
    const a = privacyHash('user@example.com');
    const b = privacyHash('user@example.com');
    const c = privacyHash('other@example.com');
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('produces stable pseudonyms', () => {
    expect(pseudonymize('12345')).toMatch(/^anon_[a-f0-9]{24}$/);
    expect(pseudonymize('12345')).toBe(pseudonymize('12345'));
  });

  it('anonymizes with full original hash', () => {
    const result = anonymize('customer-a');
    expect(result.original_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.anonymized.startsWith('anon_')).toBe(true);
  });

  it('masks email and phone sensibly', () => {
    expect(maskField('Ada Lovelace', 'partial')).toBe('Ad' + '*'.repeat(8) + 'ce');
    expect(maskField('ada@example.com', 'email')).toContain('@example.com');
    expect(maskField('+2348012345678', 'phone')).toContain('5678');
  });

  it('classifies PII fields', () => {
    expect(classifyData('email', 'user@example.com').pii_type).toBe('email');
    expect(classifyData('bank_account', '123456').classification).toBe('restricted');
  });

  it('compares hashes in constant time', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
  });
});
