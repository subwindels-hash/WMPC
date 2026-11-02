#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const env = process.env;
const reportPath = path.resolve(env.STAGING_PREFLIGHT_REPORT || 'staging-preflight-report.json');
const checks = [];

function check(name, ok, message) {
  checks.push({ name, status: ok ? 'PASS' : 'FAIL', message });
}

function required(name) {
  const value = (env[name] || '').trim();
  check(name, value.length > 0, value ? 'configured' : 'missing required configuration');
  return value;
}

const sourceSha = required('SOURCE_SHA');
const mode = required('DEPLOY_MODE');
const roleArn = required('STAGING_AWS_ROLE_ARN');
const region = required('AWS_REGION');
const stateBucket = required('STAGING_TF_STATE_BUCKET');
const lockTable = required('STAGING_TF_LOCK_TABLE');
const domain = required('STAGING_DOMAIN');
const certificateArn = required('STAGING_ACM_CERTIFICATE_ARN');
const route53ZoneId = (env.STAGING_ROUTE53_ZONE_ID || '').trim();
const providerArnJson = (env.TF_VAR_provider_secret_parameter_arns || '{}').trim();

check('SOURCE_SHA_FORMAT', /^[0-9a-f]{40}$/i.test(sourceSha), 'must be a full 40-character Git commit SHA');
check('DEPLOY_MODE_VALUE', ['deploy', 'rollback'].includes(mode), 'must be deploy or rollback');
check('AWS_REGION_FORMAT', /^[a-z]{2}(?:-gov)?-[a-z]+-\d$/.test(region), 'must be an AWS region identifier');
check('STATE_BUCKET_FORMAT', /^(?=.{3,63}$)(?!\d+\.\d+\.\d+\.\d+$)[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(stateBucket), 'must be a valid S3 bucket name');
check(
  'STATE_BUCKET_STAGING_ISOLATION',
  stateBucket.length > 0 && !/(?:^|[-._])(?:prod|production|live)(?:$|[-._])/i.test(stateBucket),
  'staging Terraform state bucket must never reference production/live state buckets',
);
check('LOCK_TABLE_FORMAT', /^[A-Za-z0-9_.-]{3,255}$/.test(lockTable), 'must be a valid DynamoDB table name');
check(
  'LOCK_TABLE_STAGING_ISOLATION',
  lockTable.length > 0 && !/(?:^|[-._])(?:prod|production|live)(?:$|[-._])/i.test(lockTable),
  'staging DynamoDB lock table must never reference production/live lock tables',
);
check('STAGING_DOMAIN_FORMAT', /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain), 'must be a DNS hostname');
check(
  'STAGING_DOMAIN_ISOLATION',
  domain.length > 0 &&
    !['windels.com', 'www.windels.com', 'app.windels.com', 'api.windels.com', 'windelslife.com', 'www.windelslife.com'].includes(domain.toLowerCase()) &&
    /(?:^|[.-])(?:staging|stg|sandbox|preview|test|dev)(?:[.-]|$)/i.test(domain),
  'staging domain must carry an explicit non-production hostname label (staging/stg/sandbox/preview/test/dev) and must never target production hosts',
);

const roleMatch = roleArn.match(/^arn:(aws(?:-[a-z]+)?):iam::(\d{12}):role\/(.+)$/);
check('AWS_ROLE_ARN_FORMAT', Boolean(roleMatch), 'must be an IAM role ARN');

const certificateMatch = certificateArn.match(/^arn:(aws(?:-[a-z]+)?):acm:([^:]+):(\d{12}):certificate\/[0-9a-f-]+$/i);
check('ACM_CERTIFICATE_ARN_FORMAT', Boolean(certificateMatch), 'must be an ACM certificate ARN');
if (roleMatch && certificateMatch) {
  check('AWS_ACCOUNT_CONSISTENCY', roleMatch[2] === certificateMatch[3], 'OIDC role and ACM certificate must belong to the same account');
  check('AWS_PARTITION_CONSISTENCY', roleMatch[1] === certificateMatch[1], 'OIDC role and ACM certificate must use the same AWS partition');
  check('ACM_REGION_CONSISTENCY', certificateMatch[2] === region, 'ACM certificate must be in the deployment region');
}

check('ROUTE53_ZONE_ID_FORMAT', route53ZoneId === '' || /^Z[A-Z0-9]{5,31}$/.test(route53ZoneId), 'optional value must be a Route53 hosted-zone ID');

let providerArns = {};
try {
  providerArns = JSON.parse(providerArnJson);
  check('PROVIDER_SECRET_MAP_JSON', providerArns !== null && !Array.isArray(providerArns) && typeof providerArns === 'object', 'must be a JSON object');
} catch {
  check('PROVIDER_SECRET_MAP_JSON', false, 'must be valid JSON');
}

if (providerArns && !Array.isArray(providerArns) && typeof providerArns === 'object') {
  const entries = Object.entries(providerArns);
  const namesValid = entries.every(([name]) => /^[A-Z][A-Z0-9_]*$/.test(name));
  check('PROVIDER_SECRET_NAMES', namesValid, 'keys must be uppercase runtime environment names');

  const valuesValid = entries.every(([, arn]) => typeof arn === 'string' && /^arn:aws(?:-[a-z]+)?:ssm:[^:]+:\d{12}:parameter\/.+/.test(arn));
  check('PROVIDER_SECRET_ARNS', valuesValid, 'values must be SSM parameter ARNs');

  if (roleMatch) {
    const scopeValid = entries.every(([, arn]) => {
      if (typeof arn !== 'string') return false;
      const match = arn.match(/^arn:(aws(?:-[a-z]+)?):ssm:([^:]+):(\d{12}):parameter\/.+/);
      return Boolean(match && match[1] === roleMatch[1] && match[2] === region && match[3] === roleMatch[2]);
    });
    check('PROVIDER_SECRET_SCOPE', scopeValid, 'SSM parameters must use the deployment partition, region and account');
  }

  const stagingPathSafe = entries.every(([, arn]) => {
    if (typeof arn !== 'string') return false;
    const paramPath = arn.split(':parameter/')[1] ?? '';
    return !/(?:^|\/|[-_])(?:prod|production|live)(?:$|\/|[-_])/i.test(paramPath);
  });
  check(
    'PROVIDER_SECRET_STAGING_ISOLATION',
    stagingPathSafe,
    'staging SSM parameter paths must never point to production or live secret namespaces (/prod/, /production/, /live/, /wmpc-production/)',
  );
}

const failed = checks.filter((item) => item.status === 'FAIL');
const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  releaseStatus: failed.length === 0 ? 'PREFLIGHT_CONFIGURATION_VALID' : 'PREFLIGHT_CONFIGURATION_INVALID',
  deploymentAuthorized: false,
  note: 'Configuration validation does not prove that AWS resources exist or authorize production deployment.',
  sourceSha: /^[0-9a-f]{40}$/i.test(sourceSha) ? sourceSha : null,
  mode: ['deploy', 'rollback'].includes(mode) ? mode : null,
  configuration: {
    region: region || null,
    accountId: roleMatch?.[2] || null,
    stateBucket: stateBucket || null,
    lockTable: lockTable || null,
    domain: domain || null,
    route53Managed: route53ZoneId !== '',
    providerSecretCount: providerArns && typeof providerArns === 'object' && !Array.isArray(providerArns) ? Object.keys(providerArns).length : 0,
  },
  checks,
  summary: { passed: checks.length - failed.length, failed: failed.length, total: checks.length },
};

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Staging preflight: ${report.summary.passed}/${report.summary.total} checks passed; report=${reportPath}`);
for (const failure of failed) console.error(`FAIL ${failure.name}: ${failure.message}`);
if (failed.length > 0) process.exitCode = 1;
