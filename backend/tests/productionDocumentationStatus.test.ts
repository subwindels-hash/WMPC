import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const status = JSON.parse(read('docs/ops/production-status.json')) as {
  schemaVersion: number;
  asOf: string;
  releaseStatus: string;
  currentDirectivePhase: number;
  currentPhaseName: string;
  lastVerifiedCommit: string;
  hostedCi: { runId: number; url: string; result: string; browserJourneys: number };
  verifiedInventory: Record<string, number>;
  phases: Array<{ number: number; name: string; status: string }>;
  releaseBlockers: Array<{ id: string; owner: string; action: string; requiredEvidence: string }>;
};

describe('current production documentation status', () => {
  it('is explicit that Phase 2 and NOT production-certified are the current state', () => {
    expect(status.schemaVersion).toBe(1);
    expect(status.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isFinite(Date.parse(status.asOf))).toBe(true);
    expect(status.releaseStatus).toBe('NOT_PRODUCTION_CERTIFIED');
    expect(status.currentDirectivePhase).toBe(2);
    expect(status.currentPhaseName).toMatch(/real staging infrastructure/i);
    expect(status.phases.map((phase) => phase.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(status.phases[0].status).toBe('COMPLETE');
    expect(status.phases[1].status).not.toBe('COMPLETE');
  });

  it('links the latest green hosted evidence without treating it as staging certification', () => {
    expect(status.lastVerifiedCommit).toMatch(/^[0-9a-f]{7,12}$/);
    expect(status.hostedCi).toMatchObject({ runId: 36276839836, result: 'SUCCESS', browserJourneys: 8 });
    expect(status.hostedCi.url).toBe(`https://github.com/subwindels-hash/WMPC/actions/runs/${status.hostedCi.runId}`);
    const report = read('docs/ops/production-readiness-status-2026-09-27.md');
    expect(report).toContain('Phase 2 — Build and validate real staging infrastructure');
    expect(report).toContain('NOT PRODUCTION CERTIFIED');
    expect(report).toContain(String(status.hostedCi.runId));
    expect(report).toMatch(/do(?:es)? not certify hosted production infrastructure/i);
  });

  it('records actionable owners and required evidence for every release blocker', () => {
    expect(status.releaseBlockers.map((blocker) => blocker.id)).toEqual([
      'gift-card-buyback-provider', 'delivery-provider-access', 'hosted-staging', 'provider-certification', 'hosted-disaster-recovery', 'accessibility-compliance', 'github-actions-billing',
    ]);
    for (const blocker of status.releaseBlockers) {
      expect(blocker.owner.length).toBeGreaterThan(3);
      expect(blocker.action.length).toBeGreaterThan(20);
      expect(blocker.requiredEvidence.length).toBeGreaterThan(20);
    }
  });

  it('verifies the inventory against its sources instead of a copy of itself', () => {
    // This test used to assert `status.verifiedInventory` equalled a
    // hardcoded copy of the same nine numbers. That detects an edit; it
    // cannot detect a number being wrong, and two of them were:
    // frontendTestsPassed said 90 when the suite ran 120, and
    // frontendStaticPages said 304 when the build produced 310. Both guards
    // stayed green for two phases. The numbers are now computed from the
    // artifacts they describe.
    const output = execFileSync('node', [path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs')], {
      encoding: 'utf8',
    });
    expect(output).toContain('verifiedInventory checked against source');
  });

  it('refuses to call a number verified when nothing measured it', () => {
    // The release gate runs --strict. Without run output for the three
    // measured values, presenting them as verified must fail.
    expect(() =>
      execFileSync('node', [path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs'), '--strict'], {
        encoding: 'utf8',
        stdio: 'pipe',
      }),
    ).toThrow();
  });

  it('every inventory key has a verification source', () => {
    // A key with no way to check it is a claim, not an inventory item.
    const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs'), 'utf8');
    for (const key of Object.keys(status.verifiedInventory)) {
      expect(script, `${key} must be derivable or measurable`).toContain(key);
    }
  });

});
