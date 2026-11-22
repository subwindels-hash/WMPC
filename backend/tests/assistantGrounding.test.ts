import { describe, expect, it } from 'vitest';
import { inventedAmounts, ungroundedStockClaims } from '../src/services/assistantEvaluation.js';

describe('structured monetary grounding', () => {
  it.each([
    ['₦20,000', { price: '20000.00' }, []],
    ['NGN 20,000.00', { price: 20000 }, []],
    ['₦20,000, including tax.', { price: '20,000' }, []],
    ['₦20', { price: 20000 }, ['₦20']],
    ['₦500', { id: 500, price: 2500 }, ['₦500']],
    ['₦500', { description: 'Previously 500', stock: 500 }, ['₦500']],
    ['₦0', { price: null }, ['₦0']],
    ['₦0', { price: 0 }, []],
    ['USD 500', { price: 500, currency: 'NGN' }, ['USD 500']],
    ['$500', { price: 500, currency: 'USD' }, []],
    ['€12.50', { price: '12.50', currency: 'EUR' }, []],
    ['GBP 12.50', { currency: 'GBP', wallet: { balance: '12.50' } }, []],
    ['₦20,000.50', { price: '20000.05' }, ['₦20,000.50']],
    ['₦500', { amount: 'NaN' }, ['₦500']],
  ])('checks complete money values and currency: %s', (answer, grounding, expected) => {
    expect(inventedAmounts(answer, grounding)).toEqual(expected);
  });

  it('uses each nested record’s currency without leaking it to siblings', () => {
    const grounding = { products: [{ price: '100', currency: 'USD' }, { price: 200, currency: 'NGN' }] };
    expect(inventedAmounts('USD 100 and ₦200', grounding)).toEqual([]);
    expect(inventedAmounts('USD 200 and ₦100', grounding)).toEqual(['USD 200', '₦100']);
  });
});

describe('structured stock grounding', () => {
  it('does not use an id or price to justify a stock count', () => {
    expect(ungroundedStockClaims('5 left in stock', { id: 5, price: 5, stock: 0 })).toEqual(['5 left in stock']);
  });
  it('requires positive stock for an unqualified in-stock claim', () => {
    expect(ungroundedStockClaims('In stock', { stock: 0 })).toEqual(['In stock']);
    expect(ungroundedStockClaims('In stock', { stock: 2 })).toEqual([]);
  });
  it('accepts exact counts, including numeric strings', () => {
    expect(ungroundedStockClaims('5 available', { products: [{ stock: '5' }] })).toEqual([]);
    expect(ungroundedStockClaims('5 available', { products: [{ stock: '15' }] })).toEqual(['5 available']);
  });
});
