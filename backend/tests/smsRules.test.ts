import { describe, expect, it } from 'vitest';
import { assertIdempotencyKey, calculateSmsSegments, canApplyPolledStatus, isPromotionalWindow, normalizeNigerianMobile,
  normalizeRecipients, normalizeSenderName, selectPriceRule } from '../src/services/sms/smsRules.js';

describe('SMS encoding, recipients and safe state rules', () => {
  it('counts GSM basic and extension septets, including concatenation boundaries', () => {
    expect(calculateSmsSegments('a'.repeat(160))).toMatchObject({ encoding: 'GSM-7', units: 160, segments: 1 });
    expect(calculateSmsSegments('a'.repeat(161))).toMatchObject({ encoding: 'GSM-7', units: 161, segments: 2 });
    expect(calculateSmsSegments('^'.repeat(80))).toMatchObject({ encoding: 'GSM-7', units: 160, segments: 1 });
    expect(calculateSmsSegments('a'.repeat(152) + '^' + 'a'.repeat(152))).toMatchObject({ units: 306, segments: 3 });
  });
  it('uses Unicode units and does not split a surrogate pair across a segment', () => {
    expect(calculateSmsSegments('₦')).toMatchObject({ encoding: 'UCS-2', units: 1, segments: 1 });
    expect(calculateSmsSegments('你'.repeat(70))).toMatchObject({ encoding: 'UCS-2', segments: 1 });
    expect(calculateSmsSegments('你'.repeat(71))).toMatchObject({ encoding: 'UCS-2', segments: 2 });
    expect(calculateSmsSegments('你'.repeat(66) + '🙂' + '你'.repeat(66))).toMatchObject({ units: 134, segments: 3 });
    expect(() => calculateSmsSegments('\ud800')).toThrow(/invalid Unicode/);
    expect(() => calculateSmsSegments(' ')).toThrow();
  });
  it('normalizes only Nigerian mobiles and deduplicates without inferring a carrier', () => {
    expect(normalizeNigerianMobile('080 1234 5678')).toBe('+2348012345678');
    expect(normalizeNigerianMobile('2348012345678')).toBe('+2348012345678');
    expect(() => normalizeNigerianMobile('+15551234567')).toThrow();
    expect(() => normalizeNigerianMobile('01234567890')).toThrow();
    expect(normalizeRecipients(['08012345678', '+2348012345678', '09012345678'])).toEqual({ recipients: ['+2348012345678', '+2349012345678'], duplicates: 1 });
  });
  it('validates sender IDs, idempotency keys and promotional hours', () => {
    expect(normalizeSenderName('My Brand')).toBe('My Brand');
    expect(() => normalizeSenderName('123')).toThrow();
    expect(() => normalizeSenderName('x'.repeat(12))).toThrow();
    expect(assertIdempotencyKey('campaign:123456')).toBe('campaign:123456');
    expect(() => assertIdempotencyKey('a b')).toThrow();
    expect(isPromotionalWindow(new Date('2026-10-28T07:00:00Z'))).toBe(true);
    expect(isPromotionalWindow(new Date('2026-10-28T18:59:59Z'))).toBe(true);
    expect(isPromotionalWindow(new Date('2026-10-28T19:00:00Z'))).toBe(false);
  });
  it('prefers eligible customer prices, then tiers, and does not regress terminal statuses', () => {
    const rules = [{ id: 1, user_id: null, min_monthly_segments: 0 }, { id: 2, user_id: null, min_monthly_segments: 500 }, { id: 3, user_id: 7, min_monthly_segments: 0 }];
    expect(selectPriceRule(rules, 7, 1000)?.id).toBe(3);
    expect(selectPriceRule(rules, 8, 1000)?.id).toBe(2);
    expect(selectPriceRule(rules, 8, 0)?.id).toBe(1);
    expect(canApplyPolledStatus('ACCEPTED', 'DELIVERED')).toBe(true);
    expect(canApplyPolledStatus('DELIVERED', 'FAILED')).toBe(false);
    expect(canApplyPolledStatus('SENT', 'ACCEPTED')).toBe(false);
  });
});
