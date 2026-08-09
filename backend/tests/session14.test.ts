import { describe, it, expect } from 'vitest';
import { installmentReference, payoffReference, generateInstallmentSchedule, outstandingBalance } from '../src/services/installment.service.js';
import { courseContentAllowed, canAccessLesson } from '../src/services/courseLesson.service.js';

// ============================================================
// Session 14 — Deep Batch 2 repair tests (Step 129)
// Pure helpers only, no DB. Covers the installment money-seam
// references (deterministic idempotency keys replacing the fabricated
// wallet_refs) and the course content-access gate.
// ============================================================

describe('installments: deterministic money references (Deep Batch 2)', () => {
  it('is deterministic per (plan, schedule) — the idempotency key', () => {
    expect(installmentReference(7, 42)).toBe('INST-7-42');
    expect(installmentReference(7, 42)).toBe(installmentReference(7, 42));
    expect(installmentReference(7, 42)).not.toBe(installmentReference(7, 43));
    expect(installmentReference(7, 42)).not.toBe(installmentReference(8, 42));
  });

  it('payoff reference is deterministic per plan and distinct from per-schedule refs', () => {
    expect(payoffReference(7)).toBe('INST-7-PAYOFF');
    expect(payoffReference(7)).not.toBe(installmentReference(7, 1));
    expect(payoffReference(7)).not.toBe(payoffReference(8));
  });
});

describe('installments: schedule math (re-verified)', () => {
  it('generates the correct last-installment remainder', () => {
    const sched = generateInstallmentSchedule({ totalAmount: 1000, depositAmount: 100, installments: 3, intervalDays: 30, startDate: new Date('2026-01-01') });
    expect(sched).toHaveLength(3);
    const total = sched.reduce((s, x) => s + x.amount, 0);
    expect(Math.round(total * 100) / 100).toBe(900);
    expect(sched[2].amount).toBeCloseTo(900 - 300 - 300, 2);
  });

  it('outstandingBalance sums only unpaid schedules', () => {
    const schedules = [
      { amount: 300, is_paid: true },
      { amount: 300, is_paid: false },
      { amount: 300, is_paid: false },
    ];
    expect(outstandingBalance(schedules)).toBe(600);
  });

  it('rejects invalid inputs', () => {
    expect(() => generateInstallmentSchedule({ totalAmount: 100, depositAmount: 0, installments: 0 })).toThrow();
    expect(() => generateInstallmentSchedule({ totalAmount: 100, depositAmount: 200, installments: 2 })).toThrow();
  });
});

describe('courses: content access gate (Deep Batch 2)', () => {
  it('full content only with access', () => {
    expect(courseContentAllowed(true)).toBe(true);
    expect(courseContentAllowed(false)).toBe(false);
  });

  it('lesson access still requires enrollment + previous completion for locked lessons', () => {
    expect(canAccessLesson(false, false, false)).toBe(false);
    expect(canAccessLesson(true, false, false)).toBe(true); // unlocked lesson
    expect(canAccessLesson(true, true, false)).toBe(false); // locked, previous not done
    expect(canAccessLesson(true, true, true)).toBe(true);
  });
});
