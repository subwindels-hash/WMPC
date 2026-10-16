import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createPool,
  pickGlyph,
  particleMotion,
  prefersReducedMotion,
  APPLAUSE_GLYPHS,
} from '@/lib/applauseParticles';

// ============================================================
// Reaction particle pool.
//
// The pool is the reason a viewer applauding twenty times a second does not
// allocate twenty DOM nodes a second. These tests pin that reuse actually
// happens, that the bound is real, and that the pool cannot leak.
// ============================================================

describe('createPool', () => {
  it('creates items lazily, not up front', () => {
    const factory = vi.fn(() => ({}));
    const pool = createPool(5, factory);
    expect(pool.created).toBe(0);
    expect(factory).not.toHaveBeenCalled();
    pool.acquire();
    expect(pool.created).toBe(1);
  });

  it('reuses a released item instead of allocating a new one', () => {
    const factory = vi.fn(() => ({ id: factory.mock.calls.length }));
    const pool = createPool(5, factory);

    const a = pool.acquire();
    pool.release(a!);
    const b = pool.acquire();

    expect(b).toBe(a); // same object, not a fresh allocation
    expect(pool.created).toBe(1);
    expect(factory).toHaveBeenCalledTimes(1);
  });

  it('returns null once the capacity is exhausted rather than growing', () => {
    const pool = createPool(3, () => ({}));
    expect(pool.acquire()).not.toBeNull();
    expect(pool.acquire()).not.toBeNull();
    expect(pool.acquire()).not.toBeNull();
    expect(pool.acquire()).toBeNull();
    expect(pool.created).toBe(3);
    expect(pool.capacity).toBe(3);
  });

  it('frees capacity again after a release', () => {
    const pool = createPool(1, () => ({}));
    const a = pool.acquire();
    expect(pool.acquire()).toBeNull();
    pool.release(a!);
    expect(pool.acquire()).toBe(a);
  });

  it('treats a double release as a no-op', () => {
    // Without this guard a node could end up in the free list twice and be
    // handed to two particles at once.
    const pool = createPool(2, () => ({}));
    const a = pool.acquire();
    pool.release(a!);
    pool.release(a!);
    expect(pool.active).toBe(0);
    const b = pool.acquire();
    const c = pool.acquire();
    expect(b).toBe(a);
    expect(c).not.toBe(a);
    expect(pool.acquire()).toBeNull();
  });

  it('ignores a release of an item it never issued', () => {
    const pool = createPool(2, () => ({}));
    pool.release({});
    expect(pool.active).toBe(0);
    expect(pool.created).toBe(0);
  });

  it('tracks active vs created separately', () => {
    const pool = createPool(4, () => ({}));
    const a = pool.acquire();
    const b = pool.acquire();
    expect(pool.active).toBe(2);
    expect(pool.created).toBe(2);
    pool.release(a!);
    expect(pool.active).toBe(1);
    expect(pool.created).toBe(2); // created never decreases
    pool.release(b!);
    expect(pool.active).toBe(0);
  });

  it('survives a capacity below one', () => {
    const pool = createPool(0, () => ({}));
    expect(pool.capacity).toBe(1);
    expect(pool.acquire()).not.toBeNull();
  });
});

describe('pickGlyph', () => {
  it('always returns one of the approved reaction glyphs', () => {
    for (let i = 0; i < 50; i++) {
      expect(APPLAUSE_GLYPHS).toContain(pickGlyph() as (typeof APPLAUSE_GLYPHS)[number]);
    }
  });

  it('is driven by the injected random source', () => {
    expect(pickGlyph(() => 0)).toBe(APPLAUSE_GLYPHS[0]);
  });
});

describe('particleMotion', () => {
  it('keeps drift inside the interaction area', () => {
    for (let i = 0; i < 100; i++) {
      const { driftPx } = particleMotion();
      expect(Math.abs(driftPx)).toBeLessThanOrEqual(48);
    }
  });

  it('varies duration and scale so a burst does not look like one sprite', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 20; i++) seen.add(particleMotion().durationMs);
    expect(seen.size).toBeGreaterThan(1);

    for (let i = 0; i < 50; i++) {
      const { durationMs, scale } = particleMotion();
      expect(durationMs).toBeGreaterThanOrEqual(900);
      expect(durationMs).toBeLessThanOrEqual(1600);
      expect(scale).toBeGreaterThanOrEqual(0.85);
      expect(scale).toBeLessThanOrEqual(1.35);
    }
  });

  it('is deterministic for a fixed random source', () => {
    expect(particleMotion(() => 0.5)).toEqual(particleMotion(() => 0.5));
  });
});

describe('prefersReducedMotion', () => {
  const original = window.matchMedia;

  beforeEach(() => {
    // jsdom ships no matchMedia by default; the component must not assume one.
  });

  afterEach(() => {
    window.matchMedia = original;
  });

  it('reads the media query when one exists', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    expect(prefersReducedMotion()).toBe(true);

    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
    expect(prefersReducedMotion()).toBe(false);
  });

  it('defaults to false when matchMedia is unavailable', () => {
    (window as unknown as { matchMedia?: unknown }).matchMedia = undefined;
    expect(prefersReducedMotion()).toBe(false);
  });

  it('defaults to false when the query throws', () => {
    window.matchMedia = (() => {
      throw new Error('nope');
    }) as unknown as typeof window.matchMedia;
    expect(prefersReducedMotion()).toBe(false);
  });
});
