import { describe, it, expect } from 'vitest';
import { evaluateCondition } from '../src/services/ecosystem.service.js';
import { footerYear, footerLayout } from '../src/services/themeStudio.service.js';

// ============================================================
// Session 17 Deep Batch 2 — repair tests (Steps 154–158)
// Pure helpers only, no DB. Re-verifies the /ecosystem pure
// contract after the duplicate-engine delegation (the ecosystem
// service now delegates to the canonical App Store / Tenant /
// Business Rule engines; evaluateCondition remains the pure
// operator-set helper) and the v4.8 Global Branding Footer
// year/layout helpers.
// ============================================================

describe('ecosystem: condition evaluation (pure contract retained)', () => {
  const facts = { orderTotal: 5000, status: 'PAID', country: 'NG', tags: ['vip', 'loyal'] };

  it('eq / ne', () => {
    expect(evaluateCondition({ field: 'status', operator: 'eq', value: 'PAID' }, facts)).toBe(true);
    expect(evaluateCondition({ field: 'status', operator: 'ne', value: 'PENDING' }, facts)).toBe(true);
  });

  it('gt / lt / gte / lte', () => {
    expect(evaluateCondition({ field: 'orderTotal', operator: 'gt', value: 1000 }, facts)).toBe(true);
    expect(evaluateCondition({ field: 'orderTotal', operator: 'lt', value: 1000 }, facts)).toBe(false);
    expect(evaluateCondition({ field: 'orderTotal', operator: 'gte', value: 5000 }, facts)).toBe(true);
    expect(evaluateCondition({ field: 'orderTotal', operator: 'lte', value: 4999 }, facts)).toBe(false);
  });

  it('in / contains / unknown operator', () => {
    expect(evaluateCondition({ field: 'country', operator: 'in', value: ['NG', 'GH'] }, facts)).toBe(true);
    expect(evaluateCondition({ field: 'country', operator: 'contains', value: 'N' }, facts)).toBe(true);
    expect(evaluateCondition({ field: 'orderTotal', operator: 'bogus', value: 1 }, facts)).toBe(false);
  });
});

describe('v4.8: Global Branding Footer helpers', () => {
  it('computes the current year dynamically (never hardcoded)', () => {
    expect(footerYear()).toBe(new Date().getFullYear());
    expect(footerYear()).toBeGreaterThanOrEqual(2026);
  });

  it('chooses stacked layout for narrow widths, horizontal for wide', () => {
    expect(footerLayout(320)).toBe('stacked');
    expect(footerLayout(375)).toBe('stacked');
    expect(footerLayout(768)).toBe('horizontal');
    expect(footerLayout(1280)).toBe('horizontal');
  });

  it('handles the 768px boundary consistently', () => {
    expect(footerLayout(767)).toBe('stacked'); // narrow
    expect(footerLayout(768)).toBe('horizontal'); // tablet+
  });
});
