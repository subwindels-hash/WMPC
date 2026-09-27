#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';

const inputPath = path.resolve(process.env.STAGING_EVIDENCE_INPUT || 'staging-evidence-input.json');
const outputPath = path.resolve(process.env.STAGING_EVIDENCE_REPORT || 'staging-deployment-evidence.json');
const failures = [];

function assert(condition, code, message) {
  if (!condition) failures.push({ code, message });
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

let input = {};
try {
  input = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
} catch (error) {
  failures.push({ code: 'INPUT_INVALID', message: error instanceof Error ? error.message : 'Evidence input is invalid' });
}

const sha = typeof input.sourceSha === 'string' ? input.sourceSha : '';
assert(/^[0-9a-f]{40}$/i.test(sha), 'SOURCE_SHA_INVALID', 'sourceSha must be a full Git commit SHA');
assert(['deploy', 'rollback'].includes(input.mode), 'MODE_INVALID', 'mode must be deploy or rollback');
assert(/^\d{12}$/.test(String(input.aws?.accountId || '')), 'AWS_ACCOUNT_INVALID', 'AWS account ID is required');
assert(/^[a-z]{2}(?:-gov)?-[a-z]+-\d$/.test(input.aws?.region || ''), 'AWS_REGION_INVALID', 'AWS region is required');
assert(/^https:\/\/[a-z0-9.-]+$/i.test(input.stagingUrl || ''), 'STAGING_URL_INVALID', 'stagingUrl must use HTTPS');
assert(/^\d+$/.test(String(input.workflow?.runId || '')), 'WORKFLOW_RUN_INVALID', 'workflow run ID is required');
assert(/^\d+$/.test(String(input.workflow?.runAttempt || '')), 'WORKFLOW_ATTEMPT_INVALID', 'workflow run attempt is required');
assert(/^[\w.-]+\/[\w.-]+$/.test(input.workflow?.repository || ''), 'REPOSITORY_INVALID', 'repository must be owner/name');

const images = Array.isArray(input.images) ? input.images : [];
assert(images.length === 2, 'IMAGE_COUNT_INVALID', 'backend and frontend image evidence are required');
for (const component of ['backend', 'frontend']) {
  const image = images.find((entry) => entry?.component === component);
  assert(Boolean(image), `IMAGE_${component.toUpperCase()}_MISSING`, `${component} image evidence is required`);
  if (image) {
    assert(typeof image.uri === 'string' && image.uri.endsWith(`:sha-${sha}`), `IMAGE_${component.toUpperCase()}_TAG_INVALID`, `${component} image must use the source SHA tag`);
    assert(/^sha256:[0-9a-f]{64}$/i.test(image.digest || ''), `IMAGE_${component.toUpperCase()}_DIGEST_INVALID`, `${component} digest is required`);
  }
}

const services = Array.isArray(input.services) ? input.services : [];
for (const name of ['wmpc-staging-backend', 'wmpc-staging-frontend', 'wmpc-staging-worker']) {
  const service = services.find((entry) => entry?.name === name);
  assert(Boolean(service), `SERVICE_${name.toUpperCase().replaceAll('-', '_')}_MISSING`, `${name} evidence is required`);
  if (service) {
    assert(Number(service.desiredCount) > 0, 'SERVICE_DESIRED_COUNT_INVALID', `${name} desired count must be positive`);
    assert(Number(service.runningCount) === Number(service.desiredCount), 'SERVICE_NOT_STABLE', `${name} running count must equal desired count`);
    assert(Number(service.pendingCount) === 0, 'SERVICE_PENDING_TASKS', `${name} must have no pending tasks`);
    assert(service.rolloutState === 'COMPLETED', 'SERVICE_ROLLOUT_INCOMPLETE', `${name} rollout must be complete`);
    assert(typeof service.taskDefinition === 'string' && service.taskDefinition.includes(':task-definition/'), 'SERVICE_TASK_DEFINITION_INVALID', `${name} task definition ARN is required`);
  }
}

for (const taskName of ['migration', 'seed']) {
  const task = input.tasks?.[taskName];
  assert(isObject(task), `TASK_${taskName.toUpperCase()}_MISSING`, `${taskName} task evidence is required`);
  if (isObject(task)) {
    assert(typeof task.arn === 'string' && task.arn.includes(':task/'), `TASK_${taskName.toUpperCase()}_ARN_INVALID`, `${taskName} task ARN is required`);
    assert(Number(task.exitCode) === 0, `TASK_${taskName.toUpperCase()}_FAILED`, `${taskName} task must exit successfully`);
  }
}

assert(input.smoke?.passed === true, 'SMOKE_FAILED', 'staging smoke must pass');
assert(input.smoke?.securityHeaders === true, 'SECURITY_HEADERS_UNPROVEN', 'security headers must be verified');
assert(input.smoke?.apiRouting === true, 'API_ROUTING_UNPROVEN', 'API routing must be verified');

const forbiddenKey = /(password|secret|token|authorization|cookie|database.?url|redis.?url|private.?key)/i;
function findForbiddenKeys(value, trail = []) {
  if (Array.isArray(value)) return value.flatMap((entry, index) => findForbiddenKeys(entry, [...trail, String(index)]));
  if (!isObject(value)) return [];
  return Object.entries(value).flatMap(([key, child]) => [
    ...(forbiddenKey.test(key) ? [[...trail, key].join('.')] : []),
    ...findForbiddenKeys(child, [...trail, key]),
  ]);
}
const forbiddenKeys = findForbiddenKeys(input);
assert(forbiddenKeys.length === 0, 'SENSITIVE_FIELD_PRESENT', `sensitive field names are forbidden: ${forbiddenKeys.join(', ')}`);

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  evidenceStatus: failures.length === 0 ? 'HOSTED_STAGING_DEPLOYMENT_OBSERVED' : 'DEPLOYMENT_EVIDENCE_INVALID',
  productionAuthorized: false,
  note: 'A valid staging deployment evidence bundle does not authorize production or complete later directive phases.',
  sourceSha: /^[0-9a-f]{40}$/i.test(sha) ? sha : null,
  mode: ['deploy', 'rollback'].includes(input.mode) ? input.mode : null,
  workflow: isObject(input.workflow) ? input.workflow : null,
  aws: isObject(input.aws) ? input.aws : null,
  stagingUrl: typeof input.stagingUrl === 'string' ? input.stagingUrl : null,
  images,
  services,
  tasks: isObject(input.tasks) ? input.tasks : null,
  smoke: isObject(input.smoke) ? input.smoke : null,
  terraform: {
    stateBucket: input.terraform?.stateBucket || null,
    lockTable: input.terraform?.lockTable || null,
    workspace: input.terraform?.workspace || null,
  },
  failures,
};

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Staging deployment evidence: ${report.evidenceStatus}; report=${outputPath}`);
for (const failure of failures) console.error(`FAIL ${failure.code}: ${failure.message}`);
if (failures.length > 0) process.exitCode = 1;
