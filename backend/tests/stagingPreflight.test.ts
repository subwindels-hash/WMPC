import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(__dirname, '../..');
const script = path.join(root, 'scripts/staging-preflight.mjs');
const sha = 'a'.repeat(40);

const validEnv = {
  SOURCE_SHA: sha,
  DEPLOY_MODE: 'deploy',
  STAGING_AWS_ROLE_ARN: 'arn:aws:iam::123456789012:role/wmpc-staging-deploy',
  AWS_REGION: 'eu-west-1',
  STAGING_TF_STATE_BUCKET: 'wmpc-staging-state-123456789012',
  STAGING_TF_LOCK_TABLE: 'wmpc-staging-terraform-lock',
  STAGING_DOMAIN: 'staging.example.com',
  STAGING_ACM_CERTIFICATE_ARN: 'arn:aws:acm:eu-west-1:123456789012:certificate/12345678-1234-1234-1234-123456789abc',
  STAGING_ROUTE53_ZONE_ID: 'Z1234567890ABC',
  TF_VAR_provider_secret_parameter_arns: JSON.stringify({
    PAYSTACK_SECRET_KEY: 'arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc/staging/paystack-secret',
  }),
};

describe('staging configuration preflight', () => {
  it('writes non-authorizing evidence for structurally valid configuration', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-staging-preflight-'));
    const reportPath = path.join(directory, 'report.json');

    execFileSync(process.execPath, [script], {
      cwd: root,
      env: { ...process.env, ...validEnv, STAGING_PREFLIGHT_REPORT: reportPath },
    });

    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    expect(report.releaseStatus).toBe('PREFLIGHT_CONFIGURATION_VALID');
    expect(report.deploymentAuthorized).toBe(false);
    expect(report.sourceSha).toBe(sha);
    expect(report.configuration).toMatchObject({
      accountId: '123456789012',
      region: 'eu-west-1',
      providerSecretCount: 1,
      route53Managed: true,
    });
    expect(report.summary.failed).toBe(0);
    expect(JSON.stringify(report)).not.toContain('arn:aws:ssm');
    expect(JSON.stringify(report)).not.toContain('/wmpc/staging/paystack-secret');
  });

  it('fails closed and records actionable failures for missing configuration', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-staging-preflight-'));
    const reportPath = path.join(directory, 'report.json');
    const result = spawnSync(process.execPath, [script], {
      cwd: root,
      env: { PATH: process.env.PATH || '', STAGING_PREFLIGHT_REPORT: reportPath },
      encoding: 'utf8',
    });

    expect(result.status).toBe(1);
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    expect(report.releaseStatus).toBe('PREFLIGHT_CONFIGURATION_INVALID');
    expect(report.deploymentAuthorized).toBe(false);
    expect(report.summary.failed).toBeGreaterThan(5);
    expect(report.checks).toContainEqual(expect.objectContaining({ name: 'STAGING_AWS_ROLE_ARN', status: 'FAIL' }));
  });

  it('rejects cross-account and cross-region provider/certificate configuration', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-staging-preflight-'));
    const reportPath = path.join(directory, 'report.json');
    const result = spawnSync(process.execPath, [script], {
      cwd: root,
      env: {
        ...process.env,
        ...validEnv,
        STAGING_PREFLIGHT_REPORT: reportPath,
        STAGING_ACM_CERTIFICATE_ARN: 'arn:aws:acm:us-east-1:999999999999:certificate/12345678-1234-1234-1234-123456789abc',
        TF_VAR_provider_secret_parameter_arns: JSON.stringify({
          PAYSTACK_SECRET_KEY: 'arn:aws:ssm:us-east-1:999999999999:parameter/wmpc/staging/paystack-secret',
        }),
      },
      encoding: 'utf8',
    });

    expect(result.status).toBe(1);
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    const failures = report.checks.filter((check: { status: string }) => check.status === 'FAIL').map((check: { name: string }) => check.name);
    expect(failures).toEqual(expect.arrayContaining(['AWS_ACCOUNT_CONSISTENCY', 'ACM_REGION_CONSISTENCY', 'PROVIDER_SECRET_SCOPE']));
  });

  it('is wired into staging CI before AWS authentication and deployment', () => {
    const workflow = fs.readFileSync(path.join(root, '.github/workflows/staging.yml'), 'utf8');
    expect(workflow).toContain('name: Validate staging configuration');
    expect(workflow).toContain('node scripts/staging-preflight.mjs');
    expect(workflow).toContain('staging-preflight-${{ env.SOURCE_SHA }}');
    expect(workflow).toContain('needs: preflight');
    expect(workflow.indexOf('node scripts/staging-preflight.mjs')).toBeLessThan(workflow.indexOf('Configure AWS through GitHub OIDC'));
  });
});
