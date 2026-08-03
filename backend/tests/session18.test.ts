import { describe, it, expect } from 'vitest';
import { calculateTax, hasPassed } from '../src/services/operations.service.js';

describe('tax intelligence: calculation', () => {
  it('exclusive tax: tax = amount * rate%', () => {
    const r = calculateTax(1000, 7.5, false);
    expect(r.tax).toBe(75);
    expect(r.taxable).toBe(1000);
  });
  it('inclusive tax: extracts tax from price-inclusive amount', () => {
    const r = calculateTax(1075, 7.5, true);
    expect(r.taxable).toBe(1000); // 1075 / 1.075 = 1000
    expect(r.tax).toBe(75); // 1075 - 1000
  });
  it('zero rate', () => {
    expect(calculateTax(1000, 0, false).tax).toBe(0);
  });
});

describe('certification: pass/fail', () => {
  it('passes at or above passing score', () => {
    expect(hasPassed(70, 70)).toBe(true);
    expect(hasPassed(100, 70)).toBe(true);
  });
  it('fails below passing score', () => {
    expect(hasPassed(69, 70)).toBe(false);
    expect(hasPassed(0, 70)).toBe(false);
  });
});
