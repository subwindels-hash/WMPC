import { describe, it, expect } from 'vitest';
import { calculateTax } from '../src/services/operations.service.js';
import { isInclusivePricing, calculateTaxAmount } from '../src/services/taxIntelligence.service.js';

// ============================================================
// Session 18 Deep Batch 2 — repair tests (Step 161 tax seam)
// Pure helpers only, no DB. Re-verifies that the /operations
// tax helper agrees with the canonical tax engine after the
// duplicate-engine delegation (one pricing math, two surfaces).
// ============================================================

describe('operations: tax math agrees with the canonical tax engine', () => {
  it('exclusive tax: operations.calculateTax matches canonical', () => {
    const op = calculateTax(10000, 7.5, false);
    const canonical = isInclusivePricing(10000, 7.5, false);
    expect(op.tax).toBe(canonical.tax);
    expect(op.taxable).toBe(10000);
    expect(calculateTaxAmount(10000, 7.5, false)).toBe(750);
  });

  it('inclusive tax: both compute the same embedded tax', () => {
    const op = calculateTax(10000, 7.5, true);
    const canonical = isInclusivePricing(10000, 7.5, true);
    expect(op.tax).toBe(canonical.tax);
    expect(op.taxable).toBe(canonical.net);
    // gross = net + tax
    expect(Math.round((op.taxable + op.tax) * 100) / 100).toBe(10000);
  });

  it('zero rate and negative guard', () => {
    expect(calculateTax(5000, 0, false).tax).toBe(0);
    expect(calculateTax(0, 7.5, false).tax).toBe(0);
  });
});
