import { describe, it, expect } from 'vitest';
import { repoCoverage, devsecopsGate, complianceEvidence, dxReadiness, evolutionCadence, referencePatternsValid } from '../src/services/deliveryFramework.service.js';

// ============================================================
// Session 22 — Deep Audit repair tests (Steps 221–240)
// Pure helpers only, no DB. Re-verifies the Delivery Framework
// gate helpers that DELIVERY_FRAMEWORK.md (the 20-repo mapping)
// and the release-gate script depend on, after the doc's stale
// counts were refreshed.
// ============================================================

describe('delivery framework: 20-repo coverage (Steps 221–240)', () => {
  it('repoCoverage computes populated/draft/stale and pct', () => {
    const c = repoCoverage([{ status: 'POPULATED' }, { status: 'DRAFT' }, { status: 'STALE' }, { status: 'POPULATED' }]);
    expect(c.populated).toBe(2);
    expect(c.draft).toBe(1);
    expect(c.stale).toBe(1);
    expect(c.pct).toBe(50);
  });

  it('devsecopsGate passes only when every stage is green', () => {
    expect(devsecopsGate([{ name: 'code', gate_passed: true }, { name: 'deploy', gate_passed: true }]).passed).toBe(true);
    const r = devsecopsGate([{ name: 'code', gate_passed: true }, { name: 'deploy', gate_passed: false }]);
    expect(r.passed).toBe(false);
    expect(r.blockers).toEqual(['deploy']);
  });

  it('complianceEvidence flags regulations below the item minimum', () => {
    const r = complianceEvidence([{ regulation: 'PCI-DSS', items: 3 }, { regulation: 'GDPR', items: 1 }], 3);
    expect(r.sufficient).toBe(false);
    expect(r.insufficient).toEqual(['GDPR']);
  });

  it('dxReadiness requires all four axes', () => {
    expect(dxReadiness({ sdkSamples: 5, mockServices: 5, cliTools: 5, docsPct: 90 }).ready).toBe(true);
    expect(dxReadiness({ sdkSamples: 1, mockServices: 0, cliTools: 0, docsPct: 10 }).ready).toBe(false);
  });

  it('evolutionCadence flags missing review types (COMPLETED counts)', () => {
    const r = evolutionCadence(
      [{ review_type: 'quarterly_architecture', status: 'COMPLETED' }],
      ['quarterly_architecture', 'annual_platform']
    );
    expect(r.onTrack).toBe(false);
    expect(r.missing).toEqual(['annual_platform']);
    expect(evolutionCadence(
      [{ review_type: 'annual_platform', status: 'COMPLETED' }],
      ['annual_platform']
    ).onTrack).toBe(true);
  });

  it('referencePatternsValid accepts the documented pattern set', () => {
    expect(referencePatternsValid(['clean_architecture', 'ddd', 'solid', '12_factor', 'event_driven', 'api_first']).ok).toBe(true);
    expect(referencePatternsValid(['clean_architecture', 'bogus']).ok).toBe(false);
  });
});
