import { describe, it, expect } from 'vitest';
import { agingBucket, riskScoreFor, promiseStatus, expectedRecovery, recoveryRate, collectionSuccessRate, forecastCollections, leakageSeverity, nextContactTiming, permissionGuard, routeToRevenueEmployee, recommendAction, executiveAnswer, REVENUE_EMPLOYEES, AI_MAY, AI_MUST_NOT } from '../src/services/revenueGuardian.service.js';

// Session 29 — AI Revenue Guardian pure helpers (no DB)

describe('revenue detection: aging + risk', () => {
  it('agingBucket boundaries', () => {
    expect(agingBucket(0)).toBe('CURRENT');
    expect(agingBucket(1)).toBe('1_30');
    expect(agingBucket(30)).toBe('1_30');
    expect(agingBucket(31)).toBe('31_60');
    expect(agingBucket(61)).toBe('61_90');
    expect(agingBucket(91)).toBe('91_120');
    expect(agingBucket(121)).toBe('120_PLUS');
  });
  it('riskScoreFor explainable + levels', () => {
    const r = riskScoreFor([
      { factor: 'overdue_invoices', weight: 0.35, score: 1, detail: '3 overdue invoices' },
      { factor: 'broken_promises', weight: 0.25, score: 1, detail: 'two broken promises' },
      { factor: 'avg_payment_delay', weight: 0.2, score: 0.8, detail: 'delay increased' },
    ]);
    expect(r.score).toBe(76);
    expect(r.level).toBe('CRITICAL');
    expect(r.primaryFactors.length).toBeGreaterThanOrEqual(2);
    expect(riskScoreFor([{ factor: 'a', weight: 0.5, score: 0.4, detail: '' }]).score).toBe(20);
    expect(riskScoreFor([{ factor: 'a', weight: 0.5, score: 1, detail: '' }]).level).toBe('MEDIUM');
    expect(riskScoreFor([])).toEqual({ score: 0, level: 'LOW', primaryFactors: [] });
  });
});

describe('AI recovery: promises + reminders + escalation', () => {
  it('promiseStatus fulfilled/broken/pending', () => {
    const now = new Date('2026-08-08');
    expect(promiseStatus(new Date('2026-08-10'), 5000, 5000, now)).toBe('FULFILLED');
    expect(promiseStatus(new Date('2026-08-01'), 0, 5000, now)).toBe('BROKEN');
    expect(promiseStatus(new Date('2026-08-15'), 0, 5000, now)).toBe('PENDING');
  });
  it('expectedRecovery labeled estimate', () => {
    const e = expectedRecovery(850000, 70);
    expect(e.min).toBeLessThan(e.max);
    expect(e.max).toBeLessThanOrEqual(850000);
    expect(e.note).toContain('estimate');
    expect(expectedRecovery(1000, 10).probability).toBeGreaterThan(expectedRecovery(1000, 90).probability);
  });
  it('recoveryRate + collectionSuccessRate', () => {
    expect(recoveryRate(500000, 1000000)).toBe(50);
    expect(recoveryRate(0, 0)).toBe(0);
    expect(collectionSuccessRate(10, 6)).toBe(60);
    expect(collectionSuccessRate(0, 0)).toBe(0);
  });
  it('forecastCollections + nextContactTiming', () => {
    expect(forecastCollections([1000, 2000, 3000], 10000)).toEqual({ expected: 2000, probability: 17 });
    expect(forecastCollections([], 10000).expected).toBe(3000);
    const now = new Date('2026-08-08T10:00:00');
    const one = nextContactTiming([{ at: new Date('2026-08-08T09:00:00') }], 'email', 2, now);
    expect(one.allowed).toBe(true);
    const two = nextContactTiming([{ at: new Date('2026-08-08T09:00:00') }, { at: new Date('2026-08-08T09:30:00') }], 'sms', 2, now);
    expect(two.allowed).toBe(false);
    expect(two.nextAt!.getDate()).toBe(9);
  });
});

describe('financial integration: permissions + leakage', () => {
  it('permissionGuard AI may vs must-not', () => {
    expect(permissionGuard('AI', 'contact_customer', false).allowed).toBe(true);
    expect(permissionGuard('AI', 'record_promise', false).allowed).toBe(true);
    expect(permissionGuard('AI', 'release_escrow', false).allowed).toBe(false);
    expect(permissionGuard('AI', 'release_escrow', false).needsHumanApproval).toBe(true);
    expect(permissionGuard('AI', 'issue_refund', false).allowed).toBe(false);
    expect(permissionGuard('AI', 'change_ledger', false).allowed).toBe(false);
    expect(permissionGuard('HUMAN', 'issue_refund', true).needsHumanApproval).toBe(true);
    expect(permissionGuard('SYSTEM', 'x', false).allowed).toBe(true);
  });
  it('AI_MUST_NOT excludes all sensitive financial actions', () => {
    expect(AI_MUST_NOT).toEqual(expect.arrayContaining(['change_ledger', 'modify_payment', 'release_escrow', 'issue_refund', 'change_financial_record', 'override_credit_limit', 'change_permissions', 'settle_unauthorized']));
    expect(AI_MAY).toContain('escalate_case');
    expect(AI_MAY).not.toContain('issue_refund');
  });
  it('leakageSeverity', () => {
    expect(leakageSeverity(2000000, 'DUPLICATE_CREDIT')).toBe('CRITICAL');
    expect(leakageSeverity(2000000, 'UNPAID_ORDER')).toBe('HIGH');
    expect(leakageSeverity(150000, 'FAILED_PAYMENT')).toBe('MEDIUM');
    expect(leakageSeverity(5000, 'FAILED_PAYMENT')).toBe('LOW');
  });
});

describe('AI workforce: routing + recommendations + exec answers', () => {
  it('REVENUE_EMPLOYEES has 8 specialized roles', () => {
    expect(REVENUE_EMPLOYEES).toHaveLength(8);
    expect(REVENUE_EMPLOYEES.map(e => e.role)).toEqual(expect.arrayContaining(['invoice_reminder', 'collections', 'negotiation', 'customer_communication', 'credit_risk', 'revenue_forecast', 'debt_recovery', 'executive_reporting']));
  });
  it('routeToRevenueEmployee routes intents', () => {
    expect(routeToRevenueEmployee('invoice reminder please').role).toBe('invoice_reminder');
    expect(routeToRevenueEmployee('my payment is overdue').role).toBe('collections');
    expect(routeToRevenueEmployee('can I set up an installment plan').role).toBe('negotiation');
    expect(routeToRevenueEmployee('contact me on whatsapp').role).toBe('customer_communication');
    expect(routeToRevenueEmployee('what is my credit risk').role).toBe('credit_risk');
    expect(routeToRevenueEmployee('executive summary report').role).toBe('executive_reporting');
    expect(routeToRevenueEmployee('hello').role).toBeNull();
  });
  it('recommendAction with labeled estimates', () => {
    const r = recommendAction({ outstanding: 850000, riskLevel: 'HIGH', overdueDays: 45, promisesBroken: 1 });
    expect(r.recommendedAction).toContain('installment arrangement');
    expect(r.isEstimate).toBe(true);
    expect(r.expectedRecoveryMax).toBeLessThanOrEqual(850000);
    const crit = recommendAction({ outstanding: 100000, riskLevel: 'CRITICAL', overdueDays: 90, promisesBroken: 2 });
    expect(crit.recommendedAction).toContain('Escalate');
  });
  it('executiveAnswer cites business records', () => {
    const data = { outstanding: 5000000, overdue: 2000000, atRisk: 1500000, aiRecovered: 800000, expectedCollection: 1200000, topCustomers: [{ name: 'Acme Ltd', amount: 900000 }] };
    expect(executiveAnswer('how much revenue is at risk?', data).answer).toContain('1,500,000');
    expect(executiveAnswer('which customers owe us the most?', data).answer).toContain('Acme Ltd');
    expect(executiveAnswer('how much did AI recover this month?', data).answer).toContain('800,000');
    expect(executiveAnswer('what is our expected collection', data).answer).toContain('estimate');
    expect(executiveAnswer('x', data).cited.length).toBeGreaterThan(0);
  });
});
