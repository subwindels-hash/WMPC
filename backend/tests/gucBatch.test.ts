// ============================================================
// buildGucBatch — single-round-trip tenant identity setup
//
// Pins the contract of the batched set_config statement that replaced six
// sequential round trips per transaction: one SELECT, twelve bind params,
// role switch first, every GUC present, values clamped and never inlined.
// ============================================================
import { describe, it, expect } from 'vitest';
import {
  buildGucBatch,
  buildGucBindings,
  GUC_KEYS,
  RUNTIME_ROLE_NAME,
  type RequestContext,
} from '../src/config/database.js';

const ctx: RequestContext = {
  tenantId: 4242,
  userId: 77,
  platformRole: 'SUPER_ADMIN',
  tenantRole: 'OWNER',
  serviceIdentity: 'gucBatch.test',
  requestId: undefined,
};

describe('buildGucBatch — single round-trip tenant identity', () => {
  it('emits exactly one SELECT statement', () => {
    const batch = buildGucBatch(ctx);
    expect(batch.sql.trim().startsWith('SELECT set_config(')).toBe(true);
    expect(batch.sql.match(/SELECT/gi)?.length).toBe(1);
  });

  it('binds twelve parameters (key+value per pair) with matching placeholders', () => {
    const batch = buildGucBatch(ctx);
    // role + 5 GUCs = 6 pairs × 2 params
    expect(batch.params).toHaveLength(12);
    const placeholders = batch.sql.match(/\$\d+/g) ?? [];
    expect(placeholders).toHaveLength(12);
    expect(new Set(placeholders).size).toBe(12);
    expect(placeholders).toEqual(
      Array.from({ length: 12 }, (_, i) => `$${i + 1}`),
    );
  });

  it('switches role first, then sets every GUC in canonical order', () => {
    const batch = buildGucBatch(ctx);
    expect(batch.params[0]).toBe('role');
    expect(batch.params[1]).toBe(RUNTIME_ROLE_NAME);
    for (let i = 0; i < GUC_KEYS.length; i += 1) {
      expect(batch.params[(i + 1) * 2]).toBe(GUC_KEYS[i]);
    }
  });

  it('uses the is_local flag on every set_config call', () => {
    const batch = buildGucBatch(ctx);
    const localFlags = batch.sql.match(/, true\)/g) ?? [];
    expect(localFlags).toHaveLength(6);
  });

  it('never concatenates values into the SQL text (injection-safe)', () => {
    const hostile: RequestContext = {
      ...ctx,
      serviceIdentity: "x'); DROP TABLE tenants; --",
      tenantRole: "OWNER', true); SELECT set_config('app.pwned','yes",
    };
    const batch = buildGucBatch(hostile);
    expect(batch.sql).not.toContain('DROP TABLE');
    expect(batch.sql).not.toContain('app.pwned');
    // Hostile strings travel only as bind parameters, never in SQL.
    expect(batch.params).toContain("x'); DROP TABLE tenants; --");
  });

  it('clamps values to 128 characters', () => {
    const longValue = 'a'.repeat(500);
    const batch = buildGucBatch({ ...ctx, serviceIdentity: longValue });
    const serviceParam = batch.params[batch.params.indexOf('app.service_identity') + 1];
    expect(serviceParam).toHaveLength(128);
  });

  it('renders missing identity fields as empty strings, not "null"', () => {
    const batch = buildGucBatch({
      tenantId: null,
      userId: null,
      platformRole: null,
      tenantRole: null,
      serviceIdentity: null,
      requestId: undefined,
    });
    // Values are the even-indexed params (1, 3, ...); role keeps its name.
    const values = batch.params.filter((_, i) => i % 2 === 1);
    expect(values[0]).toBe(RUNTIME_ROLE_NAME);
    for (const v of values.slice(1)) expect(v).toBe('');
  });

  it('covers the same GUC keys/values as the legacy per-GUC builder', () => {
    const batch = buildGucBatch(ctx);
    const legacy = buildGucBindings(ctx);
    for (let i = 0; i < GUC_KEYS.length; i += 1) {
      const legacyValue = legacy[i].params[1];
      const batchValue = batch.params[(i + 1) * 2 + 1];
      expect(batchValue).toBe(legacyValue);
    }
  });
});
