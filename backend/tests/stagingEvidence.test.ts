import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const script = path.join(root, 'scripts/staging-evidence.mjs');
const sha = 'b'.repeat(40);

function validInput() {
  return {
    sourceSha: sha,
    mode: 'deploy',
    workflow: { runId: '123456789', runAttempt: '1', repository: 'subwindels-hash/WMPC' },
    aws: { accountId: '123456789012', region: 'eu-west-1' },
    stagingUrl: 'https://staging.example.com',
    images: ['backend', 'frontend'].map((component) => ({
      component,
      uri: `123456789012.dkr.ecr.eu-west-1.amazonaws.com/wmpc-staging/${component}:sha-${sha}`,
      digest: `sha256:${component === 'backend' ? 'a' : 'c'}`.padEnd(71, component === 'backend' ? 'a' : 'c'),
    })),
    services: ['backend', 'frontend', 'worker'].map((component) => ({
      name: `wmpc-staging-${component}`,
      taskDefinition: `arn:aws:ecs:eu-west-1:123456789012:task-definition/wmpc-staging-${component}:7`,
      desiredCount: 1,
      runningCount: 1,
      pendingCount: 0,
      rolloutState: 'COMPLETED',
    })),
    tasks: {
      migration: { arn: 'arn:aws:ecs:eu-west-1:123456789012:task/cluster/migration-id', exitCode: 0 },
      seed: { arn: 'arn:aws:ecs:eu-west-1:123456789012:task/cluster/seed-id', exitCode: 0 },
    },
    smoke: { passed: true, securityHeaders: true, apiRouting: true },
    terraform: { stateBucket: 'wmpc-state', lockTable: 'wmpc-lock', workspace: 'default' },
  };
}

function run(input: unknown) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-staging-evidence-'));
  const inputPath = path.join(directory, 'input.json');
  const reportPath = path.join(directory, 'report.json');
  fs.writeFileSync(inputPath, JSON.stringify(input));
  const result = spawnSync(process.execPath, [script], {
    cwd: root,
    env: { ...process.env, STAGING_EVIDENCE_INPUT: inputPath, STAGING_EVIDENCE_REPORT: reportPath },
    encoding: 'utf8',
  });
  return { result, report: JSON.parse(fs.readFileSync(reportPath, 'utf8')) };
}

describe('hosted staging deployment evidence', () => {
  it('accepts a complete immutable and healthy deployment observation', () => {
    const { result, report } = run(validInput());
    expect(result.status).toBe(0);
    expect(report.evidenceStatus).toBe('HOSTED_STAGING_DEPLOYMENT_OBSERVED');
    expect(report.productionAuthorized).toBe(false);
    expect(report.sourceSha).toBe(sha);
    expect(report.failures).toEqual([]);
  });

  it('fails closed for mutable images or unhealthy services', () => {
    const input = validInput();
    input.images[0].uri = input.images[0].uri.replace(`sha-${sha}`, 'latest');
    input.services[2].runningCount = 0;
    const { result, report } = run(input);
    expect(result.status).toBe(1);
    expect(report.evidenceStatus).toBe('DEPLOYMENT_EVIDENCE_INVALID');
    expect(report.failures.map((failure: { code: string }) => failure.code)).toEqual(
      expect.arrayContaining(['IMAGE_BACKEND_TAG_INVALID', 'SERVICE_NOT_STABLE']),
    );
  });

  it('rejects evidence payloads containing secret-bearing fields', () => {
    const input = { ...validInput(), accessToken: 'must-never-be-retained' };
    const { result, report } = run(input);
    expect(result.status).toBe(1);
    expect(report.failures).toContainEqual(expect.objectContaining({ code: 'SENSITIVE_FIELD_PRESENT' }));
    expect(JSON.stringify(report)).not.toContain('must-never-be-retained');
  });

  it('is executable directly and wired to retained staging workflow artifacts', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-staging-evidence-direct-'));
    const inputPath = path.join(directory, 'input.json');
    const reportPath = path.join(directory, 'report.json');
    fs.writeFileSync(inputPath, JSON.stringify(validInput()));
    execFileSync(process.execPath, [script], { env: { ...process.env, STAGING_EVIDENCE_INPUT: inputPath, STAGING_EVIDENCE_REPORT: reportPath } });

    const workflow = fs.readFileSync(path.join(root, '.github/workflows/staging.yml'), 'utf8');
    expect(workflow).toContain('node scripts/staging-evidence.mjs');
    expect(workflow).toContain('staging-deployment-evidence-${{ env.SOURCE_SHA }}');
    expect(workflow).toContain('retention-days: 90');
  });
});
