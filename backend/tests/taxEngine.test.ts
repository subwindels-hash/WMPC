import { describe, it, expect } from 'vitest';
import { calculateCheckoutTax, calculateTaxAmount, isInclusivePricing, roundMoney } from '../src/services/taxIntelligence.service.js';

describe('Tax Engine checkout integration', () => {
  it('rounds money safely', () => {
    expect(roundMoney(10.005)).toBe(10.01);
    expect(roundMoney(undefined as unknown as number)).toBe(0);
  });

  it('calculates exclusive tax on discounted goods plus shipping', () => {
    const result = calculateCheckoutTax({ taxableAmount: 90, shippingAmount: 10, taxRate: 7.5, isInclusive: false });
    expect(result.taxAmount).toBe(7.5);
    expect(result.breakdown.lineTax).toBe(6.75);
    expect(result.breakdown.shippingTax).toBe(0.75);
    expect(result.inclusive).toBe(false);
  });

  it('extracts inclusive VAT without adding it on top', () => {
    const result = calculateCheckoutTax({ taxableAmount: 107.5, shippingAmount: 0, taxRate: 7.5, isInclusive: true });
    expect(result.taxAmount).toBe(7.5);
    expect(result.taxableAmount).toBe(107.5);
  });

  it('respects exemption rates', () => {
    const exempt = calculateCheckoutTax({ taxableAmount: 100, taxRate: 10, isInclusive: false, exemptionRate: 100 });
    expect(exempt.taxAmount).toBe(0);
    const partial = calculateCheckoutTax({ taxableAmount: 100, taxRate: 10, isInclusive: false, exemptionRate: 5 });
    expect(partial.taxRate).toBe(5);
    expect(partial.taxAmount).toBe(5);
  });

  it('can exclude shipping from customs/import/export tax types', () => {
    const result = calculateCheckoutTax({ taxableAmount: 100, shippingAmount: 50, taxRate: 10, isInclusive: false, shippingTaxable: false });
    expect(result.taxAmount).toBe(10);
  });

  it('keeps existing pure helpers stable', () => {
    expect(isInclusivePricing(107.5, 7.5, true)).toMatchObject({ net: 100, tax: 7.5, gross: 107.5 });
    expect(calculateTaxAmount(100, 10, false)).toBe(10);
  });
});
