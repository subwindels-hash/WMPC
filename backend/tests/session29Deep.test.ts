import { describe, it, expect } from 'vitest';
import {
  agingBucket,
  riskScoreFor,
  promiseStatus,
  permissionGuard,
  expectedRecovery,
  recoveryRate,
  leakageSeverity,
  nextContactTiming,
  recommendAction,
} from '../src/services/revenueGuardian.service.js';

// ============================================================
// Session 29 — Deep Batch 2 repair tests (AR & Revenue Guardian)
// Pure helpers only, no DB. Locks the AI-safety permission guard
// (AI_MUST_NOT hard-blocked), the promise/aging/risk decision
// tables, and the recovery-math contracts after the promise-
// monitor claim fix.
// ============================================================

describe('revenue guardian: AI safety permission guard', () => {
  it('hard-blocks AI from money-mutating actions (AI_MUST_NOT)', () => {
    expect(permissionGuard('AI', 'release_escrow', false).allowed).toBe(false);
    expect(permissionGuard('AI', 'issue_refund', false).allowed).toBe(false);
    expect(permissionGuard('AI', 'change_ledger', false).allowed).toBe(false);
    expect(permissionGuard('AI', 'settle_unauthorized', false).allowed).toBe(false);
    expect(permissionGuard('AI', 'release_escrow', false).needsHumanApproval).toBe(true);
  });

  it('allows only AI_MAY actions for AI actors', () => {
    expect(permissionGuard('AI', 'read_orders', false).allowed).toBe(true);
    expect(permissionGuard('AI', 'record_promise', false).allowed).toBe(true);
    expect(permissionGuard('AI', 'read_orders', true).needsHumanApproval).toBe(true);
    expect(permissionGuard('AI', 'random_action', false).allowed).toBe(false);
  });

  it('humans and system actors are allowed with their own approval semantics', () => {
    expect(permissionGuard('HUMAN', 'release_escrow', false).allowed).toBe(true);
    expect(permissionGuard('HUMAN', 'release_escrow', true).needsHumanApproval).toBe(true);
    expect(permissionGuard('SYSTEM', 'anything', false).allowed).toBe(true);
  });
});

describe('revenue guardian: aging + risk + promise decisions', () => {
  it('agingBucket maps overdue days to the 6 buckets', () => {
    expect(agingBucket(0)).toBe('CURRENT');
    expect(agingBucket(15)).toBe('1_30');
    expect(agingBucket(45)).toBe('31_60');
    expect(agingBucket(75)).toBe('61_90');
    expect(agingBucket(110)).toBe('91_120');
    expect(agingBucket(200)).toBe('120_PLUS');
  });

  it('riskScoreFor weights signals into a level + primary factors', () => {
    const r = riskScoreFor([{ factor: 'overdue', weight: 0.6, score: 1, detail: '120d overdue' }, { factor: 'outstanding', weight: 0.4, score: 1, detail: 'large' }]);
    expect(r.level).toBe('CRITICAL');
    expect(r.primaryFactors.length).toBeGreaterThan(0);
  });

  it('promiseStatus decides fulfilled/broken/pending by date + payment', () => {
    const now = new Date('2026-08-09');
    expect(promiseStatus(new Date('2026-08-10'), 5000, 5000, now)).toBe('FULFILLED');
    expect(promiseStatus(new Date('2026-08-01'), 0, 5000, now)).toBe('BROKEN');
    expect(promiseStatus(new Date('2026-08-20'), 0, 5000, now)).toBe('PENDING');
  });
});

describe('revenue guardian: recovery math', () => {
  it('expectedRecovery is a bounded estimate scaled by risk', () => {
    const r = expectedRecovery(10000, 90);
    expect(r.min).toBeLessThanOrEqual(r.max);
    expect(r.max).toBeLessThanOrEqual(10000);
    expect(r.probability).toBeGreaterThan(0);
    expect(r.note.length).toBeGreaterThan(0);
  });

  it('recoveryRate is the recovered share', () => {
    expect(recoveryRate(2500, 10000)).toBe(25);
    expect(recoveryRate(0, 10000)).toBe(0);
  });

  it('leakageSeverity escalates by amount with type-aware critical', () => {
    expect(leakageSeverity(50, 'OTHER')).toBe('LOW');
    expect(leakageSeverity(200000, 'OTHER')).toBe('MEDIUM');
    expect(leakageSeverity(900000, 'OTHER')).toBe('HIGH');
    expect(leakageSeverity(500000, 'DUPLICATE_CREDIT')).toBe('HIGH'); // type bump
    expect(leakageSeverity(5000000, 'MISSING_SETTLEMENT')).toBe('CRITICAL');
  });

  it('nextContactTiming respects the daily frequency limit', () => {
    const now = new Date('2026-08-09T12:00:00Z');
    const recent = [new Date('2026-08-09T09:00:00Z'), new Date('2026-08-09T10:00:00Z')];
    const r = nextContactTiming(recent.map((at) => ({ at })), 'EMAIL', 2, now);
    expect(r.allowed).toBe(false); // 2 already today
    const ok = nextContactTiming([{ at: new Date('2026-08-08T09:00:00Z') }], 'EMAIL', 2, now);
    expect(ok.allowed).toBe(true);
  });

  it('recommendAction produces a bounded estimate with confidence', () => {
    const r = recommendAction({ outstanding: 50000, riskLevel: 'HIGH', overdueDays: 60, promisesBroken: 1 });
    expect(r.expectedRecoveryMin).toBeLessThanOrEqual(r.expectedRecoveryMax);
    expect(r.confidence).toBeGreaterThan(0);
    expect(r.isEstimate).toBe(true);
  });
});
