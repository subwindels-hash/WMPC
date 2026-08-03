import { describe, it, expect } from 'vitest';
import { bucketForUser, flagActiveFor, variantFor } from '../src/services/featureFlag.service.js';

describe('feature flags: bucketing', () => {
  it('is deterministic for the same key+user (0..99)', () => {
    const a = bucketForUser('my_flag', 42);
    const b = bucketForUser('my_flag', 42);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(100);
  });

  it('differs across users (good distribution)', () => {
    const buckets = new Set<number>();
    for (let id = 1; id <= 200; id++) buckets.add(bucketForUser('rollout', id));
    // 200 users should spread across many buckets.
    expect(buckets.size).toBeGreaterThan(50);
  });

  it('handles anonymous (null) users deterministically', () => {
    expect(bucketForUser('x', null)).toBe(bucketForUser('x', null));
    expect(bucketForUser('x', undefined)).toBe(bucketForUser('x', null));
  });
});

describe('feature flags: rollout resolution', () => {
  const base = (overrides: Partial<{ enabled: boolean; rollout_percentage: number; key: string }>) => ({
    key: 'k',
    enabled: true,
    rollout_percentage: 100,
    ...overrides,
  });

  it('disabled flag is off for everyone', () => {
    expect(flagActiveFor(base({ enabled: false, rollout_percentage: 100 }), 1)).toBe(false);
  });

  it('100% rollout is on for everyone', () => {
    expect(flagActiveFor(base({ rollout_percentage: 100 }), 1)).toBe(true);
  });

  it('0% rollout is off for everyone', () => {
    expect(flagActiveFor(base({ rollout_percentage: 0 }), 1)).toBe(false);
  });

  it('partial rollout respects the bucket threshold', () => {
    const flag = base({ rollout_percentage: 30 });
    let on = 0;
    for (let id = 1; id <= 1000; id++) if (flagActiveFor(flag, id)) on++;
    // ~30% of users, within a generous band (avoids flakiness).
    expect(on).toBeGreaterThan(200);
    expect(on).toBeLessThan(400);
  });
});

describe('feature flags: A/B variant', () => {
  it('returns null when no variants', () => {
    expect(variantFor({ key: 'k', ab_variants: null }, 1)).toBeNull();
  });

  it('returns one of the variants, stably', () => {
    const variants = ['A', 'B'];
    const flag = { key: 'ab', ab_variants: variants as unknown };
    const v1 = variantFor(flag, 7);
    const v2 = variantFor(flag, 7);
    expect(variants).toContain(v1);
    expect(v1).toBe(v2);
  });

  it('distributes across variants', () => {
    const variants = ['A', 'B', 'C'];
    const flag = { key: 'ab3', ab_variants: variants as unknown };
    const seen = new Set<string>();
    for (let id = 1; id <= 300; id++) seen.add(variantFor(flag, id)!);
    expect(seen.size).toBeGreaterThan(1);
  });
});
