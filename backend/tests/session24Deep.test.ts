import { describe, it, expect } from 'vitest';
import { globalReadinessScore, weakestLinkGate, globalCoverage, certificationReadiness } from '../src/services/globalReadiness.service.js';
import { approvalRequired } from '../src/services/governanceCharter.service.js';
import { levelName, overallMaturity, gapAnalysis } from '../src/services/maturityModel.service.js';

// ============================================================
// Session 24 — Deep Audit repair tests (Steps 261–270)
// Pure helpers only, no DB. Locks the Global Readiness gates
// (the Part XX cross-cutting score + weakest-link production
// gate) and the governance-charter/maturity helpers after the
// S24 tracker audit.
// ============================================================

describe('global readiness: Part XX cross-cutting score (Steps 261–270)', () => {
  it('globalReadinessScore averages dimensions + status bands', () => {
    const r = globalReadinessScore({ a: 95, b: 91, c: 96 });
    expect(r.overall).toBe(94);
    expect(r.status).toBe('READY');
    expect(r.weakest).toBe('b');
    expect(r.strongest).toBe('c');
  });

  it('weakestLinkGate fails any dimension below threshold', () => {
    expect(weakestLinkGate({ a: 90, b: 85 }, 70).pass).toBe(true);
    const r = weakestLinkGate({ a: 90, b: 60 }, 70);
    expect(r.pass).toBe(false);
    expect(r.failing).toEqual(['b']);
  });

  it('globalCoverage computes supported/missing', () => {
    expect(globalCoverage(54, 12)).toEqual({ pct: 22, supported: 12, missing: 42 });
    expect(globalCoverage(54, 54).pct).toBe(100);
  });

  it('certificationReadiness requires all certs certified', () => {
    expect(certificationReadiness([{ status: 'CERTIFIED' }, { status: 'CERTIFIED' }]).ready).toBe(true);
    expect(certificationReadiness([{ status: 'CERTIFIED' }, { status: 'PENDING' }]).ready).toBe(false);
  });
});

describe('governance charter: approval routing (Step 270)', () => {
  it('routes bodies by change surface + quorum', () => {
    const ai = approvalRequired({ touchesArchitecture: true, usesAi: true, touchesSecurity: false, touchesData: false, affectsCompliance: false });
    expect(ai.bodies).toContain('architecture_board');
    expect(ai.bodies).toContain('ai_governance_council');
    const big = approvalRequired({ touchesArchitecture: true, usesAi: true, touchesSecurity: true, touchesData: false, affectsCompliance: false });
    expect(big.bodies).toContain('cab');
    expect(big.quorum).toBe(2);
  });

  it('single-surface changes need quorum 1', () => {
    const s = approvalRequired({ touchesArchitecture: true, usesAi: false, touchesSecurity: false, touchesData: false, affectsCompliance: false });
    expect(s.quorum).toBe(1);
  });
});

describe('maturity model: L1–L5 (Step 269)', () => {
  it('levelName maps 1–5', () => {
    expect(levelName(1)).toMatch(/Initial/i);
    expect(levelName(5)).toMatch(/Optimized/i);
  });

  it('overallMaturity averages across dimensions', () => {
    expect(overallMaturity({ a: 3, b: 5 })).toBe(4);
  });

  it('gapAnalysis reports per-dimension gaps', () => {
    const g = gapAnalysis({ a: 2 }, { a: 5 });
    expect(g[0]).toEqual({ dimension: 'a', current: 2, target: 5, gap: 3 });
  });
});
