import { describe, it, expect } from 'vitest';
import { evaluateCondition } from '../src/services/ecosystem.service.js';

describe('business rule engine: condition evaluation', () => {
  const facts = { orderTotal: 5000, status: 'PAID', country: 'NG', tags: ['vip', 'loyal'] };

  it('eq operator', () => { expect(evaluateCondition({ field: 'status', operator: 'eq', value: 'PAID' }, facts)).toBe(true); });
  it('ne operator', () => { expect(evaluateCondition({ field: 'status', operator: 'ne', value: 'PENDING' }, facts)).toBe(true); });
  it('gt operator', () => { expect(evaluateCondition({ field: 'orderTotal', operator: 'gt', value: 1000 }, facts)).toBe(true); });
  it('lt operator fails correctly', () => { expect(evaluateCondition({ field: 'orderTotal', operator: 'lt', value: 1000 }, facts)).toBe(false); });
  it('gte at boundary', () => { expect(evaluateCondition({ field: 'orderTotal', operator: 'gte', value: 5000 }, facts)).toBe(true); });
  it('in operator', () => { expect(evaluateCondition({ field: 'country', operator: 'in', value: ['NG', 'GH'] }, facts)).toBe(true); });
  it('contains operator', () => {
    expect(evaluateCondition({ field: 'country', operator: 'contains', value: 'N' }, facts)).toBe(true);
  });
  it('unknown operator returns false', () => {
    expect(evaluateCondition({ field: 'orderTotal', operator: 'bogus', value: 1 }, facts)).toBe(false);
  });
});
