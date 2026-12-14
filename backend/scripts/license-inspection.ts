import { z } from 'zod';
import { targets } from './license-targets.js';
import { rollback, discrepancies } from './license-rollback.js';
import { healthEvidence } from './license-health.js';

const sha = z.string().regex(/^[0-9a-f]{40}$/);
const stamp = z.iso.datetime();
const count = z.int().nonnegative();
const zero = z.literal(0);
const yes = z.literal(true);
const channels = z.enum(['WALLET', 'CHANGE', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE']);
const hosted = z.object({
  schemaVersion: z.literal(1),
  evidenceStatus: z.literal('HOSTED_STAGING_DEPLOYMENT_OBSERVED'),
  productionAuthorized: z.literal(false),
  mode: z.literal('deploy'),
  sourceSha: sha,
  generatedAt: stamp,
  stagingUrl: z.string(),
  failures: z.array(z.unknown()).length(0),
  smoke: z.object({ passed: yes, securityHeaders: yes, apiRouting: yes }),
  images: z
    .array(
      z.object({
        component: z.enum(['backend', 'frontend']),
        digest: z.string().regex(/^sha256:[a-f0-9]{64}$/),
        uri: z.string(),
      }),
    )
    .length(2),
});
const requiredChecks = {
  storage: ['put-get-delete', 'malware.clean', 'malware.eicar-rejected'],
  email: ['smtp-connect', 'delivery-accepted', 'bounce-webhook-evidence'],
  paystack: ['initialize', 'verify.pending', 'webhook.signature-and-duplicate', 'disputes.read', 'refund'],
  flutterwave: ['initialize', 'webhook.signature-and-duplicate', 'chargebacks.read', 'refund'],
  stripe: ['initialize-and-verify', 'webhook.signature-timestamp-and-duplicate', 'disputes.read', 'refund'],
};
const provider = z.object({
  schemaVersion: z.literal(1),
  provider: z.string(),
  sourceSha: sha,
  startedAt: stamp,
  endedAt: stamp,
  level: z.literal('full'),
  certificationVerdict: z.literal('SANDBOX_FULL_VERIFIED'),
  productionCertified: z.literal(false),
  counts: z.object({ passed: count, skipped: zero, failed: zero }),
  results: z.array(z.object({ check: z.string(), status: z.literal('passed'), durationMs: count })),
});
// Use completed operations, not attempts. A fast 429 is not a successful check.
const sample = z
  .strictObject({
    completed: z.int().positive(),
    errors: count,
    p50: z.number().positive(),
    p95: z.number().positive(),
    p99: z.number().positive(),
  })
  .refine((v) => v.p50 <= v.p95 && v.p95 <= v.p99 && v.errors * 1000 < v.completed + v.errors);
const window = z.strictObject({
  seconds: z.int().positive(),
  checks: sample,
  activations: sample,
  reports: z.int().positive(),
  rightsViolations: zero,
});
const workload = z.strictObject({
  licenses: z.int().min(targets.licenses),
  sellers: z.int().min(targets.sellers),
  replicas: z.int().min(targets.replicas),
  steady: window,
  burst: window,
});
const digest = z.string().regex(/^[a-f0-9]{64}$/);
export const run = z.strictObject({
  tenantId: z.int().positive().max(2147483647),
  productId: z.int().positive().max(2147483647),
  snapshots: z.strictObject({ config: digest, schema: digest, health: digest }),
  sourceSha: sha,
  stagingUrl: z.string(),
  channel: channels,
  startedAt: stamp,
  endedAt: stamp,
  lifecycle: z.strictObject({
    paymentConfirmed: yes,
    replay: yes,
    reversal: yes,
    pause: yes,
    tenantIsolation: yes,
    privateDelivery: yes,
    scannerOutage: yes,
    notificationRecovery: yes,
    restore: yes,
    alertDelivery: yes,
  }),
  workload,
});
const empty = z.array(z.unknown()).length(0);
const schema = z.strictObject({
  ok: yes,
  drift: empty,
  unfinished: zero,
  missingScopes: empty,
  missingGuards: empty,
});
const config = z.strictObject({ ok: yes, issues: empty, configuredRules: z.int().positive() });

type Target = {
  SOURCE_SHA?: string;
  STAGING_DOMAIN?: string;
  LICENSE_CHANNEL?: string;
  LICENSE_EVIDENCE_SHA256?: string;
};
export function inspect(
  load: (name: string) => { text: string; hash: string },
  env: Target,
  now: number,
  scope?: { tenantId: number; productId: number },
) {
  const blockers: string[] = [];
  const hashes: Record<string, string> = {};
  function read<T>(name: string, format: z.ZodType<T>): T | undefined {
    try {
      const { text, hash } = load(name);
      hashes[name] = hash;
      return format.parse(JSON.parse(text));
    } catch {
      blockers.push(name);
      return undefined;
    }
  }
  const expected = env.SOURCE_SHA,
    domain = env.STAGING_DOMAIN ?? '',
    url = `https://${domain}`;
  const selected = channels.safeParse(env.LICENSE_CHANNEL);
  if (
    !sha.safeParse(expected).success ||
    !selected.success ||
    !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(domain) ||
    !/(^|[.-])(staging|stg|sandbox|test|preview|dev)([.-]|$)/.test(domain) ||
    /(^|[.-])(production|prod|live)([.-]|$)/.test(domain)
  )
    blockers.push('target');
  const fresh = (value: string) => Date.parse(value) <= now && now - Date.parse(value) <= 7 * 86400000;
  const deployment = read('staging-deployment-evidence', hosted);
  if (
    deployment &&
    (deployment.sourceSha !== expected ||
      deployment.stagingUrl !== url ||
      !fresh(deployment.generatedAt) ||
      new Set(deployment.images.map((i) => i.component)).size !== 2 ||
      !deployment.images.every((i) => i.uri.endsWith(`:sha-${expected}`)))
  )
    blockers.push('deployment_identity');
  for (const name of Object.keys(requiredChecks) as (keyof typeof requiredChecks)[]) {
    if (name !== 'storage' && name !== 'email' && name !== selected.data?.toLowerCase()) continue;
    const report = read(name, provider);
    if (!report) continue;
    const checks = new Set(report.results.map((r) => r.check));
    if (
      report.provider !== name ||
      report.sourceSha !== expected ||
      !fresh(report.startedAt) ||
      !fresh(report.endedAt) ||
      Date.parse(report.startedAt) > Date.parse(report.endedAt) ||
      checks.size !== report.results.length ||
      checks.size !== report.counts.passed ||
      !requiredChecks[name].every((c) => checks.has(`${name}.${c}`))
    )
      blockers.push(name + '_coverage');
  }
  read('config', config);
  read('schema', schema);
  const snapshot = read('health', healthEvidence);
  const results = read('licensing-run', run);
  const drill = read('licensing-rollback', rollback);
  const issues = results && drill ? discrepancies(drill, results.startedAt, results.endedAt) : null;
  if (issues && drill) {
    if (drill.runSha256 !== hashes['licensing-run']) issues.push('run_binding');
    if (snapshot && drill.finance.length > snapshot.units) issues.push('sample_size');
    if (issues.length) blockers.push('rollback_mismatch');
  }
  if (results) {
    if (
      (snapshot && snapshot.tenantId !== results.tenantId) ||
      (scope && (results.tenantId !== scope.tenantId || results.productId !== scope.productId))
    )
      blockers.push('run_scope');
    if (Object.entries(results.snapshots).some(([name, value]) => hashes[name] !== value))
      blockers.push('snapshot_mismatch');
    const { steady, burst } = results.workload;
    if (
      results.sourceSha !== expected ||
      results.stagingUrl !== url ||
      results.channel !== selected.data ||
      !fresh(results.startedAt) ||
      !fresh(results.endedAt) ||
      (deployment && Date.parse(results.startedAt) < Date.parse(deployment.generatedAt)) ||
      Date.parse(results.endedAt) - Date.parse(results.startedAt) < (steady.seconds + burst.seconds) * 1000
    )
      blockers.push('run_identity_or_duration');
    if (steady.seconds < targets.steady.seconds || steady.checks.p95 > 200 || steady.activations.p95 > 400)
      blockers.push('steady_targets');
    if (burst.seconds < targets.burst.seconds) blockers.push('burst_duration');
    if (
      steady.checks.completed < targets.steady.checks * steady.seconds ||
      steady.activations.completed < targets.steady.activations * steady.seconds ||
      burst.checks.completed < targets.burst.checks * burst.seconds ||
      burst.activations.completed < targets.burst.activations * burst.seconds
    )
      blockers.push('completed_throughput');
  }
  const manifest = Object.keys(hashes)
    .sort()
    .map((name) => `${hashes[name]}  ${name}.json\n`)
    .join('');
  return {
    manifest,
    hashes,
    blockers,
    reconciliation: issues && drill ? { units: drill.finance.length, issues } : null,
  };
}
export function finish(review: ReturnType<typeof inspect>, bundleSha256: string, env: Target) {
  const { hashes, reconciliation } = review;
  const blockers = [...review.blockers];
  if (env.LICENSE_EVIDENCE_SHA256 !== bundleSha256) blockers.push('evidence_pin');
  return {
    bundleSha256,
    status: blockers.length ? 'BLOCKED' : 'READY_FOR_HUMAN_REVIEW',
    productionAuthorized: false,
    blockers,
    hashes,
    reconciliation,
  };
}
