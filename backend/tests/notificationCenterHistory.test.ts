import { describe, it, expect } from 'vitest';
import { deliveryRetryBackoff, isQuietHours, shouldDeliverPriority } from '../src/services/notificationCenter.service.js';

describe('Notification Center history/priority helpers', () => {
  it('calculates quiet hours including overnight windows', () => {
    expect(isQuietHours(new Date('2026-01-01T23:00:00'), { start: '22:00', end: '07:00' })).toBe(true);
    expect(isQuietHours(new Date('2026-01-01T12:00:00'), { start: '22:00', end: '07:00' })).toBe(false);
  });

  it('respects priority thresholds', () => {
    expect(shouldDeliverPriority('MEDIUM', 'HIGH')).toBe(true);
    expect(shouldDeliverPriority('MEDIUM', 'LOW')).toBe(false);
    expect(shouldDeliverPriority('LOW', 'URGENT')).toBe(true);
  });

  it('computes exponential backoff with jitter', () => {
    const backoff = deliveryRetryBackoff(2, 1000);
    expect(backoff).toBeGreaterThanOrEqual(4000);
    expect(backoff).toBeLessThanOrEqual(4500);
  });
});
