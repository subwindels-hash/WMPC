import fs from 'node:fs';
import path from 'node:path';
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
      'hosted-staging', 'provider-certification', 'hosted-disaster-recovery', 'accessibility-compliance',
    ]);
    for (const blocker of status.releaseBlockers) {
      expect(blocker.owner.length).toBeGreaterThan(3);
      expect(blocker.action.length).toBeGreaterThan(20);
      expect(blocker.requiredEvidence.length).toBeGreaterThan(20);
    }
  });

  it('pins the generated and tested inventory from the evidence run', () => {
    expect(status.verifiedInventory).toEqual({
      prismaModels: 718,
      prismaEnums: 79,
      openApiPaths: 1270,
      openApiOperations: 1651,
      graphQlQueries: 720,
      graphQlMutations: 931,
      backendTestsPassed: 2369,
      frontendTestsPassed: 90,
      frontendStaticPages: 304,
    });
  });
});
