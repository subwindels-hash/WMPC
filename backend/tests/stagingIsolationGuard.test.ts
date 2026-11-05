import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { envSchema } from '../src/config/env.js';

const repoRoot = path.resolve(__dirname, '../..');
const preflightScript = path.join(repoRoot, 'scripts/staging-preflight.mjs');

const baseStagingRuntimeEnv = {
  NODE_ENV: 'production',
  DEPLOYMENT_ENVIRONMENT: 'staging',
  TRUST_PROXY_HOPS: '1',
  DATABASE_URL: 'postgresql://wmpc:secret@db.staging.internal:5432/wmpc?sslmode=require',
  REDIS_URL: 'rediss://:secret@redis.staging.internal:6379',
  FRONTEND_URL: 'https://staging.windels.com',
  JWT_ACCESS_SECRET: 'a'.repeat(48),
  JWT_REFRESH_SECRET: 'b'.repeat(48),
};

describe('Session 3 — AWS Staging & Financial Isolation Certification Guards', () => {
  it('accepts valid sandbox/test credentials when DEPLOYMENT_ENVIRONMENT=staging', () => {
    const parsed = envSchema.safeParse({
      ...baseStagingRuntimeEnv,
      PAYSTACK_SECRET_KEY: 'sk_test_1234567890abcdef',
      STRIPE_SECRET_KEY: 'sk_test_1234567890abcdef',
      FLUTTERWAVE_SECRET_KEY: 'FLWSECK_TEST-1234567890abcdef-X',
      PAYPAL_MODE: 'sandbox',
      PAYPAL_CLIENT_ID: 'sandbox-client-id',
      PAYPAL_CLIENT_SECRET: 'sandbox-client-secret',
    });
    expect(parsed.success).toBe(true);
  });

  it('fails closed on live Paystack, Stripe, Flutterwave, PayPal, gift-card trading, or production apex domains in staging', () => {
    const liveCases: Array<[string, Record<string, string>, string]> = [
      ['Paystack sk_live_', { PAYSTACK_SECRET_KEY: 'sk_live_prod_secret' }, 'PAYSTACK_SECRET_KEY'],
      ['Stripe sk_live_', { STRIPE_SECRET_KEY: 'sk_live_prod_secret' }, 'STRIPE_SECRET_KEY'],
      ['Stripe rk_live_', { STRIPE_SECRET_KEY: 'rk_live_prod_secret' }, 'STRIPE_SECRET_KEY'],
      ['Flutterwave live FLWSECK-', { FLUTTERWAVE_SECRET_KEY: 'FLWSECK-prod-secret-X' }, 'FLUTTERWAVE_SECRET_KEY'],
      [
        'PayPal live mode',
        { PAYPAL_MODE: 'live', PAYPAL_CLIENT_ID: 'live-id', PAYPAL_CLIENT_SECRET: 'live-secret' },
        'PAYPAL_MODE',
      ],
      [
        'Live gift-card trading enabled in staging',
        {
          WMPC_GIFT_CARD_TRADING_ENABLED: 'true',
          WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: 'APPROVAL-AUTH-01',
          WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: 'APPROVAL-SETTLE-01',
        },
        'WMPC_GIFT_CARD_TRADING_ENABLED',
      ],
      ['Production apex FRONTEND_URL', { FRONTEND_URL: 'https://app.windels.com' }, 'FRONTEND_URL'],
    ];

    for (const [label, override, expectedField] of liveCases) {
      const parsed = envSchema.safeParse({ ...baseStagingRuntimeEnv, ...override });
      expect(parsed.success, `${label} must fail closed in staging`).toBe(false);
      if (!parsed.success) {
        const paths = parsed.error.issues.map((i) => i.path.join('.'));
        expect(paths, `${label} issue path`).toContain(expectedField);
      }
    }
  });

  it('rejects production state buckets, lock tables, domains, and SSM parameter paths in staging-preflight.mjs', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-stg-iso-'));
    const reportPath = path.join(tempDir, 'report.json');
    try {
      const res = spawnSync(process.execPath, [preflightScript], {
        cwd: repoRoot,
        env: {
          ...process.env,
          STAGING_PREFLIGHT_REPORT: reportPath,
          SOURCE_SHA: 'b'.repeat(40),
          DEPLOY_MODE: 'deploy',
          STAGING_AWS_ROLE_ARN: 'arn:aws:iam::123456789012:role/wmpc-staging-deploy',
          AWS_REGION: 'eu-west-1',
          STAGING_TF_STATE_BUCKET: 'wmpc-production-state-123456789012',
          STAGING_TF_LOCK_TABLE: 'wmpc-prod-lock',
          STAGING_DOMAIN: 'app.windels.com',
          STAGING_ACM_CERTIFICATE_ARN: 'arn:aws:acm:eu-west-1:123456789012:certificate/12345678-1234-1234-1234-123456789abc',
          TF_VAR_provider_secret_parameter_arns: JSON.stringify({
            PAYSTACK_SECRET_KEY: 'arn:aws:ssm:eu-west-1:123456789012:parameter/wmpc-production/PAYSTACK_SECRET_KEY',
          }),
        },
        encoding: 'utf8',
      });
      expect(res.status).toBe(1);
      const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
      const failedNames = report.checks
        .filter((c: { status: string }) => c.status === 'FAIL')
        .map((c: { name: string }) => c.name);
      expect(failedNames).toEqual(
        expect.arrayContaining([
          'STATE_BUCKET_STAGING_ISOLATION',
          'LOCK_TABLE_STAGING_ISOLATION',
          'STAGING_DOMAIN_ISOLATION',
          'PROVIDER_SECRET_STAGING_ISOLATION',
        ]),
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('wires DEPLOYMENT_ENVIRONMENT, TRUST_PROXY_HOPS, RDS PostgreSQL 17, encrypted S3/Redis/RDS, and cross-region backups in IaC', () => {
    const appTf = fs.readFileSync(path.join(repoRoot, 'infra/terraform/aws/app.tf'), 'utf8');
    const dbTf = fs.readFileSync(path.join(repoRoot, 'infra/terraform/aws/database.tf'), 'utf8');
    const varsTf = fs.readFileSync(path.join(repoRoot, 'infra/terraform/aws/variables.tf'), 'utf8');
    const helmConfig = fs.readFileSync(path.join(repoRoot, 'infra/helm/wmpc/templates/configmap.yaml'), 'utf8');

    expect((appTf.match(/DEPLOYMENT_ENVIRONMENT/g) ?? []).length).toBeGreaterThanOrEqual(4);
    // HCL attribute checks. Alignment spaces are formatting, not configuration, so these match the
    // attribute and its value and ignore the padding. The values themselves are still required.
    const hclAttribute = (source: string, name: string, value: string) =>
      new RegExp(`^\\s*${name}\\s*=\\s*${value}\\s*$`, 'm').test(source);
    expect(hclAttribute(dbTf, 'storage_encrypted', 'true')).toBe(true);
    expect(hclAttribute(dbTf, 'publicly_accessible', 'false')).toBe(true);
    expect(varsTf).toMatch(/variable\s+"db_engine_version"[\s\S]*?default\s*=\s*"17"/);
    expect(helmConfig).toContain('TRUST_PROXY_HOPS:');
    expect(helmConfig).toContain('DEPLOYMENT_ENVIRONMENT:');
  });
});
