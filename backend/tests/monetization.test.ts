import { describe, it, expect } from 'vitest';
import { isWindowLive } from '../src/services/monetization.service.js';

describe('monetization: active window', () => {
  const mid = new Date('2026-08-05T00:00:00Z');
  const base = {
    start_at: new Date('2026-08-01T00:00:00Z'),
    end_at: new Date('2026-08-10T00:00:00Z'),
    is_active: true,
  };

  it('is live when active and within the window', () => {
    expect(isWindowLive(base, mid)).toBe(true);
  });

  it('is not live when inactive', () => {
    expect(isWindowLive({ ...base, is_active: false }, mid)).toBe(false);
  });

  it('is not live before start or after end', () => {
    expect(isWindowLive(base, new Date('2026-07-31T00:00:00Z'))).toBe(false);
    expect(isWindowLive(base, new Date('2026-08-11T00:00:00Z'))).toBe(false);
  });

  it('is live exactly at the boundaries', () => {
    expect(isWindowLive(base, new Date('2026-08-01T00:00:00Z'))).toBe(true);
    expect(isWindowLive(base, new Date('2026-08-10T00:00:00Z'))).toBe(true);
  });
});
