// ============================================================
// Floating-reaction particle pool.
//
// A viewer applauding rapidly can spawn dozens of particles a second. Creating
// a DOM node per particle and letting the GC collect them is exactly what
// makes a low-powered phone stutter mid-stream, so particles are pooled:
// a fixed set of nodes is created lazily, reused for the lifetime of the
// component, and dropped when it unmounts.
//
// The pool itself is generic and DOM-free so the reuse behaviour can be
// unit-tested without rendering anything.
// ============================================================

export interface Pool<T> {
  /** A free item, created on demand up to `capacity`. Null when exhausted. */
  acquire(): T | null;
  /** Return an item for reuse. Releasing twice is a no-op. */
  release(item: T): void;
  /** Items currently in use. */
  readonly active: number;
  /** Items created so far (in use + free). Never exceeds `capacity`. */
  readonly created: number;
  readonly capacity: number;
}

/**
 * Create a bounded object pool.
 *
 * Bounded on purpose: when every particle is mid-flight the pool returns
 * `null` and the caller skips the effect. Dropping one decorative particle is
 * invisible; growing without bound until the tab is killed is not.
 */
export function createPool<T>(capacity: number, factory: () => T): Pool<T> {
  const cap = Math.max(1, Math.floor(capacity));
  const free: T[] = [];
  const inUse = new Set<T>();
  let created = 0;

  return {
    get capacity() {
      return cap;
    },
    get active() {
      return inUse.size;
    },
    get created() {
      return created;
    },
    acquire() {
      const pooled = free.pop();
      if (pooled !== undefined) {
        inUse.add(pooled);
        return pooled;
      }
      if (created >= cap) return null;
      created += 1;
      const item = factory();
      inUse.add(item);
      return item;
    },
    release(item: T) {
      if (!inUse.delete(item)) return; // not ours, or already released
      free.push(item);
    },
  };
}

/** Reaction glyphs, weighted so claps dominate and hearts appear occasionally. */
export const APPLAUSE_GLYPHS = ['👏', '👏', '👏', '🙌', '❤️', '✨'] as const;

export function pickGlyph(random: () => number = Math.random): string {
  return APPLAUSE_GLYPHS[Math.floor(random() * APPLAUSE_GLYPHS.length) % APPLAUSE_GLYPHS.length];
}

/**
 * Horizontal drift + duration for one particle.
 *
 * Pure so the spread can be asserted: particles must stay inside the
 * interaction area (they are absolutely positioned over the button) and must
 * vary enough that a burst does not look like a single sprite moving.
 */
export function particleMotion(random: () => number = Math.random): {
  driftPx: number;
  durationMs: number;
  scale: number;
} {
  return {
    driftPx: Math.round((random() - 0.5) * 96), // ±48px
    durationMs: 900 + Math.round(random() * 700), // 900–1600ms
    scale: 0.85 + random() * 0.5, // 0.85–1.35
  };
}

/**
 * Does this viewer want reduced motion?
 *
 * Guarded for SSR/jsdom, where `matchMedia` may be absent.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}
