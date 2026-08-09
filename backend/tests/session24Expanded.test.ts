import { describe, it, expect } from 'vitest';
import { READINESS_DIMENSIONS, globalReadinessScore, globalCoverage, crossCuttingGap, certificationReadiness, weakestLinkGate } from '../src/services/globalReadiness.service.js';

// Session 24 Part XX Batch 2 — Global Readiness cross-cutting helpers (no DB)

describe('Global readiness (Part XX cross-cutting)', () => {
  it('READINESS_DIMENSIONS covers the 10 Part XX steps', () => {
    expect(READINESS_DIMENSIONS).toHaveLength(10);
    expect(READINESS_DIMENSIONS).toEqual(expect.arrayContaining(['data_mesh', 'reliability', 'accessibility', 'i18n', 'esg', 'decision_mgmt', 'documentation', 'certification', 'maturity', 'governance']));
  });
  it('globalReadinessScore overall/status/weakest/strongest', () => {
    expect(globalReadinessScore({})).toEqual({ overall: 0, status: 'NOT_READY', weakest: null, strongest: null });
    const r = globalReadinessScore({ a: 95, b: 91, c: 96 });
    expect(r.overall).toBe(94);
    expect(r.status).toBe('READY');
    expect(r.weakest).toBe('b');
    expect(r.strongest).toBe('c');
    const p = globalReadinessScore({ a: 80, b: 60 });
    expect(p.status).toBe('PARTIAL');
    expect(globalReadinessScore({ a: 50 }).status).toBe('NOT_READY');
  });
  it('globalCoverage + crossCuttingGap', () => {
    expect(globalCoverage(12, 9)).toEqual({ pct: 75, supported: 9, missing: 3 });
    expect(globalCoverage(0, 0).pct).toBe(100);
    expect(crossCuttingGap(['wcag', 'dr', 'docs'], ['wcag', 'docs'])).toEqual({ complete: false, missing: ['dr'], pct: 67 });
    expect(crossCuttingGap(['a'], ['a']).complete).toBe(true);
  });
  it('certificationReadiness + weakestLinkGate', () => {
    expect(certificationReadiness([{ status: 'CERTIFIED' }, { status: 'CERTIFIED' }])).toEqual({ certified: 2, pending: 0, pct: 100, ready: true });
    expect(certificationReadiness([{ status: 'CERTIFIED' }, { status: 'PENDING' }]).ready).toBe(false);
    expect(weakestLinkGate({ a: 90, b: 65 }, 70)).toEqual({ pass: false, failing: ['b'] });
    expect(weakestLinkGate({ a: 90, b: 80 }).pass).toBe(true);
  });
});
