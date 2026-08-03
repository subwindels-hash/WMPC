import { describe, it, expect } from 'vitest';
import { deriveFinancialMetrics, assertAdmin } from '../src/services/financialOverview.service.js';
import { createError } from '../src/middleware/errorHandler.js';

describe('financial overview: deriveFinancialMetrics', () => {
  it('computes net revenue from commission accrued', () => {
    const m = deriveFinancialMetrics({
      grossVolume: 100000,
      escrowHeld: 20000,
      escrowReleased: 75000,
      refunds: 5000,
      commissionsAccrued: 7500,
      commissionsPaid: 3000,
      orderCount: 50,
      paidOrderCount: 40,
    });
    expect(m.netRevenue).toBe(7500);
  });

  it('computes average order value over paid orders', () => {
    const m = deriveFinancialMetrics({
      grossVolume: 100000,
      escrowHeld: 0,
      escrowReleased: 0,
      refunds: 0,
      commissionsAccrued: 0,
      commissionsPaid: 0,
      orderCount: 50,
      paidOrderCount: 40,
    });
    expect(m.averageOrderValue).toBe(2500); // 100000 / 40
  });

  it('computes refund rate and guards divide-by-zero', () => {
    const withRefunds = deriveFinancialMetrics({
      grossVolume: 100000, escrowHeld: 0, escrowReleased: 0, refunds: 10000,
      commissionsAccrued: 0, commissionsPaid: 0, orderCount: 10, paidOrderCount: 10,
    });
    expect(withRefunds.refundRate).toBe(0.1);

    const empty = deriveFinancialMetrics({
      grossVolume: 0, escrowHeld: 0, escrowReleased: 0, refunds: 0,
      commissionsAccrued: 0, commissionsPaid: 0, orderCount: 0, paidOrderCount: 0,
    });
    expect(empty.averageOrderValue).toBe(0);
    expect(empty.refundRate).toBe(0);
  });

  it('rounds monetary values to 2 decimals', () => {
    const m = deriveFinancialMetrics({
      grossVolume: 100.005, escrowHeld: 0, escrowReleased: 0, refunds: 0,
      commissionsAccrued: 0, commissionsPaid: 0, orderCount: 1, paidOrderCount: 1,
    });
    expect(m.grossVolume).toBe(100.01);
  });
});

describe('financial overview: RBAC', () => {
  it('allows ADMIN and SUPER_ADMIN', () => {
    expect(() => assertAdmin('ADMIN')).not.toThrow();
    expect(() => assertAdmin('SUPER_ADMIN')).not.toThrow();
  });

  it('rejects non-admin roles with a 403', () => {
    try {
      assertAdmin('CUSTOMER');
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as ReturnType<typeof createError>).statusCode).toBe(403);
    }
    expect(() => assertAdmin('VENDOR')).toThrow();
  });
});
