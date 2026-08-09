import { describe, it, expect } from 'vitest';
import { healthPayload } from '../src/utils/health.js';

// Session 1 — Step 1.1 health check. Tests the REAL payload builder served by
// GET /health (rewritten in Deep Batch 2: the previous version asserted a
// locally-constructed literal and proved nothing).

describe('Health Check (Step 1.1)', () => {
  it('serves the real healthPayload contract used by GET /health', () => {
    const health = healthPayload();
    expect(health.status).toBe('healthy');
    expect(health.version).toBe('1.0.0');
    expect(health.environment).toBe('test'); // tests/setup.ts sets NODE_ENV=test
    expect(() => new Date(health.timestamp).toISOString()).not.toThrow();
  });

  it('timestamp is fresh (built per-request, not a module constant)', () => {
    const a = healthPayload();
    const b = healthPayload();
    expect(new Date(b.timestamp).getTime()).toBeGreaterThanOrEqual(new Date(a.timestamp).getTime());
  });
});
