import { describe, it, expect } from 'vitest';
import { repoCoverage, devsecopsGate, releaseReadiness, RELEASE_CRITERIA, complianceEvidence, dxReadiness, evolutionCadence, referencePatternsValid } from '../src/services/deliveryFramework.service.js';

// Session 22 Part XVIII — pure-helper verification for Steps 221–240 (no DB)

describe('Step 221–240 delivery framework', () => {
  it('repoCoverage counts statuses', () => {
    expect(repoCoverage([{ status: 'POPULATED' }, { status: 'POPULATED' }, { status: 'DRAFT' }, { status: 'STALE' }])).toEqual({ populated: 2, draft: 1, stale: 1, pct: 50 });
    expect(repoCoverage([]).pct).toBe(0);
  });
  it('devsecopsGate blocks on failing stages', () => {
    expect(devsecopsGate([{ name: 'code', gate_passed: true }, { name: 'build', gate_passed: true }])).toEqual({ passed: true, blockers: [], pct: 100 });
    expect(devsecopsGate([{ name: 'test', gate_passed: false }]).blockers).toEqual(['test']);
  });
  it('releaseReadiness 12-criteria gate', () => {
    const all = RELEASE_CRITERIA.map(criterion => ({ criterion, passed: true }));
    expect(releaseReadiness(all).ready).toBe(true);
    expect(releaseReadiness(all).pct).toBe(100);
    const partial = RELEASE_CRITERIA.map((criterion, i) => ({ criterion, passed: i < 10 }));
    const r = releaseReadiness(partial);
    expect(r.ready).toBe(false);
    expect(r.pct).toBe(83);
    expect(r.failed.length).toBe(2);
  });
  it('complianceEvidence sufficiency', () => {
    expect(complianceEvidence([{ regulation: 'PCI', items: 5 }, { regulation: 'NDPR', items: 4 }]).sufficient).toBe(true);
    expect(complianceEvidence([{ regulation: 'SOC2', items: 1 }], 3).insufficient).toEqual(['SOC2']);
  });
  it('dxReadiness score', () => {
    expect(dxReadiness({ sdkSamples: 3, mockServices: 2, cliTools: 1, docsPct: 90 }).score).toBe(100); // capped at 100
    expect(dxReadiness({ sdkSamples: 0, mockServices: 0, cliTools: 0, docsPct: 0 }).ready).toBe(false);
    expect(dxReadiness({ sdkSamples: 4, mockServices: 3, cliTools: 2, docsPct: 100 }).ready).toBe(true);
  });
  it('evolutionCadence + referencePatternsValid', () => {
    expect(evolutionCadence([{ review_type: 'technology_radar', status: 'COMPLETED' }], ['technology_radar', 'security_posture'])).toEqual({ onTrack: false, missing: ['security_posture'] });
    expect(evolutionCadence([{ review_type: 'a', status: 'COMPLETED' }], ['a']).onTrack).toBe(true);
    expect(referencePatternsValid(['ddd', '12_factor']).ok).toBe(true);
    expect(referencePatternsValid(['nope']).invalid).toEqual(['nope']);
  });
});
