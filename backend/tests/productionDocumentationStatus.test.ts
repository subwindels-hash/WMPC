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
    expect(status.asOf).toBe('2026-09-27');
    expect(status.releaseStatus).toBe('NOT_PRODUCTION_CERTIFIED');
    expect(status.currentDirectivePhase).toBe(2);
    expect(status.currentPhaseName).toMatch(/real staging infrastructure/i);
    expect(status.phases.map((phase) => phase.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(status.phases[0].status).toBe('COMPLETE');
    expect(status.phases[1].status).not.toBe('COMPLETE');
  });

  it('links the latest green hosted evidence without treating it as staging certification', () => {
    // The run id used to be asserted as the literal 36276839836. That froze
    // the evidence pointer to one specific run: refreshing it meant editing
    // the test that was supposed to be checking it, so the pointer stayed on
    // a push run from a feature branch that had since been merged and
    // deleted, while two newer green runs on main went uncited. Pinning a
    // literal is the same mistake the inventory block made — the guard
    // asserts a copy of the value rather than a property of it.
    //
    // What actually matters is checked instead: the id is a real run id, the
    // url is derived from it, the evidence is from `main` (a branch run
    // proves the branch, not the trunk), and the human-readable report cites
    // the same run.
    expect(status.lastVerifiedCommit).toMatch(/^[0-9a-f]{7,12}$/);
    expect(status.hostedCi.runId).toBeGreaterThan(0);
    expect(Number.isInteger(status.hostedCi.runId)).toBe(true);
    expect(status.hostedCi).toMatchObject({ result: 'SUCCESS', branch: 'main', event: 'push', browserJourneys: 8 });
    expect(status.hostedCi.url).toBe(`https://github.com/subwindels-hash/WMPC/actions/runs/${status.hostedCi.runId}`);

    const report = read('docs/ops/production-readiness-status-2026-09-27.md');
    expect(report).toContain('Phase 2 — Build and validate real staging infrastructure');
    expect(report).toContain('NOT PRODUCTION CERTIFIED');
    expect(report).toContain(String(status.hostedCi.runId));
    expect(report).toContain(`Verified commit: \`${status.lastVerifiedCommit}\``);
    expect(report).toMatch(/do(?:es)? not certify hosted production infrastructure/i);

    // Every document that names a run id must name the same one. Before this,
    // four documents cited the pointer and nothing checked they agreed.
    for (const file of ['PRODUCTION_READINESS.md', 'TEST_REPORT.md', 'SESSION_TRACKER.md']) {
      const cited = [...read(file).matchAll(/actions\/runs\/(\d+)|CI run `(\d+)`/g)].map((m) => m[1] ?? m[2]);
      for (const id of cited) {
        expect(id, `${file} cites run ${id} but the status pointer is ${status.hostedCi.runId}`).toBe(
          String(status.hostedCi.runId),
        );
      }
    }
  });

  it('records actionable owners and required evidence for every release blocker', () => {
    expect(status.releaseBlockers.map((blocker) => blocker.id)).toEqual([
      'hosted-staging', 'provider-certification', 'hosted-disaster-recovery', 'accessibility-compliance',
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

  it('checks every living document that restates an inventory number', () => {
    // Guarding production-status.json alone let the prose rot beside it: on
    // the same day the JSON carried 2463 / 120 / 311, the status report
    // published 2,369 / 90 / 304. A reader reaches the prose first, so the
    // prose is now matched too. This asserts the coverage exists rather than
    // re-deriving the numbers, which verify-inventory.mjs already does.
    const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs'), 'utf8');
    const prose = /const PROSE_CLAIMS = \[(.*?)^\];/sm.exec(script);
    expect(prose, 'PROSE_CLAIMS block not found').toBeTruthy();
    for (const file of ['README.md', 'docs/ops/production-readiness-status-2026-09-27.md', 'docs/ops/documentation-governance-runbook.md']) {
      expect(prose![1], `${file} restates inventory numbers and must be guarded`).toContain(file);
    }
  });

  it('every inventory key has a verification source', () => {
    // A key with no way to check it is a claim, not an inventory item.
    const script = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'verify-inventory.mjs'), 'utf8');
    for (const key of Object.keys(status.verifiedInventory)) {
      expect(script, `${key} must be derivable or measurable`).toContain(key);
    }
  });

});
