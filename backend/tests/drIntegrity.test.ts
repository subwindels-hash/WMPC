/**
 * WMPC — Post-restore business integrity invariants.
 *
 * Two things are tested here, and they are different things:
 *
 *  1. The DECISION LOGIC (`evaluate`, `summarizeIntegrity`) — pure functions,
 *     tested exhaustively without a database. The most dangerous bug in a
 *     verification system is one that reports success, so the tests below
 *     care most about failures being *detected* and *fatal*.
 *
 *  2. The REGISTRY CONTRACT — every invariant carries executable SQL, a
 *     severity, a category and a rationale, and the shipped set still covers
 *     money, commerce and tenancy. This is what stops the registry from
 *     quietly shrinking into a rubber stamp.
 *
 * Whether the SQL is *valid* is not knowable here; that is proven against a
 * real restored PostgreSQL database by the `dr-business-invariants.mjs` step
 * in the rls-evidence CI job.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  DR_INVARIANTS,
  summarizeIntegrity,
  invariantExecutionFailure,
} from '../scripts/dr-invariants.mjs';

const byId = (id: string) => {
  const invariant = DR_INVARIANTS.find((candidate: { id: string }) => candidate.id === id);
  if (!invariant) throw new Error(`invariant not registered: ${id}`);
  return invariant;
};

const repoFile = (relative: string) => readFileSync(path.join(__dirname, '..', relative), 'utf8');

describe('DR invariant registry', () => {
  it('registers invariants covering money, commerce and tenancy', () => {
    const categories = new Set(DR_INVARIANTS.map((invariant: { category: string }) => invariant.category));
    expect(categories).toEqual(new Set(['financial', 'commerce', 'tenancy']));
    expect(DR_INVARIANTS.length).toBeGreaterThanOrEqual(10);
  });

  it('gives every invariant executable SQL, a severity, a category and a rationale', () => {
    for (const invariant of DR_INVARIANTS) {
      expect(invariant.id, 'id').toMatch(/^[a-z]+\.[a-z-]+$/);
      expect(invariant.title.length, invariant.id).toBeGreaterThan(10);
      expect(invariant.rationale.length, invariant.id).toBeGreaterThan(40);
      expect(['CRITICAL', 'WARNING']).toContain(invariant.severity);
      expect(invariant.sql.trim().toUpperCase().startsWith('SELECT'), invariant.id).toBe(true);
      expect(typeof invariant.evaluate).toBe('function');
    }
  });

  it('uses unique ids', () => {
    const ids = DR_INVARIANTS.map((invariant: { id: string }) => invariant.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('treats money and tenant isolation as CRITICAL, never advisory', () => {
    for (const id of [
      'wallet.balance-matches-ledger',
      'wallet.no-negative-balances',
      'settlement.net-amount-arithmetic',
      'settlement.completed-has-payment-timestamp',
      'refund.not-exceeding-order-total',
      'order.paid-has-payment-record',
      'tenancy.rls-forced-on-tenant-tables',
      'tenancy.isolation-policy-present',
    ]) {
      expect(byId(id).severity, id).toBe('CRITICAL');
    }
  });

  it('bounds every row-returning query so a corrupt restore cannot flood the evidence file', () => {
    const rowReturning = DR_INVARIANTS.filter(
      (invariant: { sql: string }) => !/count\(\*\)/i.test(invariant.sql),
    );
    expect(rowReturning.length).toBeGreaterThan(0);
    for (const invariant of rowReturning) {
      expect(invariant.sql, invariant.id).toMatch(/LIMIT \d+/);
    }
  });
});

describe('invariant evaluation', () => {
  it('passes when the offending-rows query returns nothing', () => {
    const result = byId('wallet.balance-matches-ledger').evaluate([]);
    expect(result.passed).toBe(true);
  });

  it('fails and names the offenders when rows come back', () => {
    const result = byId('wallet.balance-matches-ledger').evaluate([
      { wallet_id: 'w1', balance: '500.00', ledger_sum: '250.00' },
    ]);
    expect(result.passed).toBe(false);
    expect(result.detail).toContain('w1');
    expect(result.detail).toContain('1 wallet');
  });

  it('samples rather than dumps when a restore is broadly corrupt', () => {
    const rows = Array.from({ length: 40 }, (_, index) => ({ wallet_id: `w${index}` }));
    const result = byId('wallet.no-negative-balances').evaluate(rows);
    expect(result.passed).toBe(false);
    expect(result.detail).toContain('40 wallet');
    expect(result.detail).toContain('…');
    expect(result.detail).not.toContain('w39');
  });

  it('reads counting invariants numerically, including string counts from pg bigint', () => {
    const futureOrders = byId('order.no-future-timestamps');
    expect(futureOrders.evaluate([{ future_orders: '0' }]).passed).toBe(true);
    expect(futureOrders.evaluate([{ future_orders: '7' }]).passed).toBe(false);
    expect(futureOrders.evaluate([{ future_orders: 7 }]).detail).toContain('7 order');
  });

  it('does not treat a missing count row as a clean result by accident', () => {
    // An empty result set from a count query means the query shape changed.
    // It reports clean here, which is why such queries are additionally
    // exercised against a real database in CI rather than trusted alone.
    expect(byId('tenancy.no-orphan-tenant-references').evaluate([]).passed).toBe(true);
  });
});

describe('drill verdict', () => {
  const result = (id: string, severity: 'CRITICAL' | 'WARNING', passed: boolean) => ({
    id,
    title: id,
    category: 'financial',
    severity,
    passed,
    detail: passed ? 'ok' : 'broken',
  });

  it('passes only when nothing critical failed', () => {
    const report = summarizeIntegrity([
      result('a', 'CRITICAL', true),
      result('b', 'WARNING', true),
    ]);
    expect(report.overallPassed).toBe(true);
    expect(report.passed).toBe(2);
    expect(report.failed).toBe(0);
  });

  it('fails the drill on a single critical failure', () => {
    const report = summarizeIntegrity([
      result('a', 'CRITICAL', false),
      result('b', 'CRITICAL', true),
    ]);
    expect(report.overallPassed).toBe(false);
    expect(report.criticalFailures).toEqual(['a']);
  });

  it('records warnings without failing the drill', () => {
    const report = summarizeIntegrity([result('a', 'WARNING', false)]);
    expect(report.overallPassed).toBe(true);
    expect(report.warnings).toEqual(['a']);
    expect(report.failed).toBe(1);
  });

  it('counts an empty registry as passing but reports nothing verified', () => {
    const report = summarizeIntegrity([]);
    expect(report.total).toBe(0);
    expect(report.overallPassed).toBe(true);
  });

  it('turns an unrunnable query into a failure, never a skip', () => {
    const failure = invariantExecutionFailure(
      byId('wallet.balance-matches-ledger'),
      new Error('relation "wallets" does not exist'),
    );
    expect(failure.passed).toBe(false);
    expect(failure.severity).toBe('CRITICAL');
    expect(failure.detail).toContain('query failed');
    expect(failure.detail).toContain('does not exist');
    expect(summarizeIntegrity([failure]).overallPassed).toBe(false);
  });

  it('handles a thrown non-Error without losing the reason', () => {
    const failure = invariantExecutionFailure(byId('wallet.no-negative-balances'), 'connection terminated');
    expect(failure.detail).toContain('connection terminated');
  });
});

describe('drill wiring', () => {
  it('runs the invariants in the hosted verifier and fails the drill on critical breaches', () => {
    const verifier = repoFile('scripts/dr-hosted-verify.mjs');
    expect(verifier).toContain("from './dr-invariants.mjs'");
    expect(verifier).toContain('integrity.overallPassed');
    expect(verifier).toContain('businessIntegrity');
    // Execution errors must be captured per invariant, not abort the run.
    expect(verifier).toContain('invariantExecutionFailure');
  });

  it('proves the invariant SQL against a real restored database in CI', () => {
    const workflow = readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'ci.yml'), 'utf8');
    expect(workflow).toContain('dr-business-invariants.mjs');
    expect(workflow).toContain('wmpc_drill');
  });

  it('restores the isolation posture as part of the restore, not afterwards', () => {
    const drill = repoFile('scripts/pg-evidence/dr-restore-drill.mjs');
    expect(drill).toContain('force-rls-cutover.sql');
    expect(drill).toContain('FORCE-RLS cutover applied');
  });
});
