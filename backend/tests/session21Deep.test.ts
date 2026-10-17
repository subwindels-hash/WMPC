import { describe, it, expect } from 'vitest';
import { qualityGateCheck, releaseGateStatus, perfBudgetStatus } from '../src/services/engineeringBlueprint.service.js';
import { CANONICAL_DELIVERY_REPOSITORIES, getCanonicalRepositoryManifest, releaseReadiness, repoCoverage, devsecopsGate } from '../src/services/deliveryFramework.service.js';

// ============================================================
// Session 21 — Deep Audit repair tests (Steps 201–220)
// Pure helpers only, no DB. Re-verifies the Engineering Blueprint
// gate helpers + the Delivery Framework release gate that the
// release-gate script (criterion 12) depends on, after the
// ENGINEERING_STANDARDS.md doc refresh.
// ============================================================

describe('engineering blueprint: quality gates (Steps 207/218)', () => {
  it('qualityGateCheck reports failures + percentage', () => {
    expect(qualityGateCheck([{ name: 'tsc', passed: true }, { name: 'lint', passed: false }]))
      .toEqual({ allPassed: false, failed: ['lint'], pct: 50 });
    expect(qualityGateCheck([]).allPassed).toBe(true);
  });

  it('releaseGateStatus blocks on any failing gate', () => {
    const r = releaseGateStatus([{ name: 'perf', passed: false }]);
    expect(r.releasable).toBe(false);
    expect(r.blockers).toEqual(['perf']);
  });

  it('perfBudgetStatus maps PASS/WARN/FAIL bands', () => {
    expect(perfBudgetStatus(90, 100)).toBe('PASS');
    expect(perfBudgetStatus(110, 100)).toBe('WARN');
    expect(perfBudgetStatus(150, 100)).toBe('FAIL');
  });
});

describe('delivery framework: release readiness (Steps 221–240 core)', () => {
  it('releaseReadiness is ready only when all criteria pass', () => {
    const all = releaseReadiness([{ criterion: 'a', passed: true }, { criterion: 'b', passed: true }]);
    expect(all.ready).toBe(true);
    expect(all.failed).toEqual([]);
    const blocked = releaseReadiness([{ criterion: 'a', passed: true }, { criterion: 'b', passed: false }]);
    expect(blocked.ready).toBe(false);
    expect(blocked.failed).toEqual(['b']);
    expect(blocked.pct).toBe(50);
  });

  it('repoCoverage computes populated/draft/stale percentages', () => {
    const c = repoCoverage([{ status: 'POPULATED' }, { status: 'DRAFT' }, { status: 'STALE' }]);
    expect(c.populated).toBe(1);
    expect(c.draft).toBe(1);
    expect(c.stale).toBe(1);
    expect(c.pct).toBe(33);
    expect(CANONICAL_DELIVERY_REPOSITORIES).toHaveLength(20);
    expect(repoCoverage([...CANONICAL_DELIVERY_REPOSITORIES]).pct).toBe(100);
    for (const step of [226, 231, 236]) {
      const m = getCanonicalRepositoryManifest(step);
      expect(m?.status).toBe('POPULATED');
      expect(m?.artifactCount).toBeGreaterThan(0);
    }
  });

  it('devsecopsGate passes only when every stage is green', () => {
    expect(devsecopsGate([{ name: 'code', gate_passed: true }, { name: 'deploy', gate_passed: true }]).passed).toBe(true);
    expect(devsecopsGate([{ name: 'code', gate_passed: true }, { name: 'deploy', gate_passed: false }]).passed).toBe(false);
  });
});
