import { healthyCounts as counts } from './fixtures/licenseHealth.js';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { healthSnapshot } from '../scripts/license-health.js';
import { reviewEvidence } from '../scripts/license-evidence.js';

// Synthetic artifacts never leave the temporary test directory.
const now = Date.parse('2026-12-13T12:00:00Z');
const sourceSha = 'a'.repeat(40),
  stagingUrl = 'https://staging.example.test';
const env: NodeJS.ProcessEnv = {
  SOURCE_SHA: sourceSha,
  STAGING_DOMAIN: 'staging.example.test',
  LICENSE_CHANNEL: 'PAYSTACK',
};
const startedAt = '2026-12-13T11:00:00Z',
  endedAt = '2026-12-13T11:40:00Z';
let dir: string;
function put(name: string, value: unknown) {
  const bytes = JSON.stringify(value);
  writeFileSync(join(dir, name + '.json'), bytes);
  return createHash('sha256').update(bytes).digest('hex');
}
function report(provider: string, names: string[]) {
  return {
    schemaVersion: 1,
    startedAt,
    endedAt,
    sourceSha,
    level: 'full',
    certificationVerdict: 'SANDBOX_FULL_VERIFIED',
    productionCertified: false,
    provider,
    counts: { passed: names.length, failed: 0, skipped: 0 },
    results: names.map((name) => ({ check: provider + '.' + name, status: 'passed', durationMs: 20 })),
  };
}
const sample = (completed: number) => ({ completed, errors: 0, p50: 40, p95: 150, p99: 600 });
const window = (seconds: number, rate: number) => ({
  seconds,
  checks: sample(seconds * rate),
  activations: sample((seconds * rate) / 10),
  reports: 1,
  rightsViolations: 0,
});
function fixture() {
  put('staging-deployment-evidence', {
    schemaVersion: 1,
    sourceSha,
    stagingUrl,
    generatedAt: startedAt,
    evidenceStatus: 'HOSTED_STAGING_DEPLOYMENT_OBSERVED',
    productionAuthorized: false,
    mode: 'deploy',
    failures: [],
    smoke: { passed: true, securityHeaders: true, apiRouting: true },
    images: ['backend', 'frontend'].map((component) => ({
      component,
      uri: `${component}:sha-${sourceSha}`,
      digest: `sha256:${'b'.repeat(64)}`,
    })),
  });
  put(
    'paystack',
    report('paystack', [
      'initialize',
      'verify.pending',
      'webhook.signature-and-duplicate',
      'disputes.read',
      'refund',
    ]),
  );
  put('storage', report('storage', ['put-get-delete', 'malware.clean', 'malware.eicar-rejected']));
  put('email', report('email', ['smtp-connect', 'delivery-accepted', 'bounce-webhook-evidence']));
  const config = put('config', { ok: true, issues: [], configuredRules: 1 });
  const schema = put('schema', { ok: true, unfinished: 0, missingScopes: [], missingGuards: [], drift: [] });
  const health = put('health', healthSnapshot(counts));
  return {
    sourceSha,
    stagingUrl,
    startedAt,
    endedAt,
    tenantId: 1,
    productId: 85,
    channel: 'PAYSTACK',
    snapshots: { config, schema, health },
    lifecycle: {
      paymentConfirmed: true,
      replay: true,
      reversal: true,
      pause: true,
      tenantIsolation: true,
      privateDelivery: true,
      scannerOutage: true,
      notificationRecovery: true,
      restore: true,
      alertDelivery: true,
    },
    workload: {
      licenses: 1000000,
      sellers: 1000,
      replicas: 2,
      steady: window(1800, 500),
      burst: window(60, 1000),
    },
  };
}
let run: ReturnType<typeof fixture>;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'wmpc-evidence-'));
  delete env.LICENSE_EVIDENCE_SHA256;
  run = fixture();
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
function capture() {
  const finance = [0, 1].map((n) => ({
    unit: String(n).repeat(32),
    payer: 'a'.repeat(32),
    currency: 'NGN',
    chargedMinor: 1000,
    refundedMinor: n * 1000,
    debitCount: 1,
    refundCount: n,
  }));
  const identity = finance.map(({ unit, payer }, i) => ({
    unit,
    holder: i ? payer : 'b'.repeat(32),
    epoch: i ? 1 : 2,
  }));
  const units = finance.map((r, i) => ({
    ...r,
    ...identity[i],
    currentHolders: 1,
    formerAccess: false,
    useAllowed: i === 0,
  }));
  return {
    profile: 'personal-base-rollback-v1',
    runSha256: put('licensing-run', run),
    finance,
    identity,
    paused: { at: '2026-12-13T11:32:00Z', units },
    restored: { at: '2026-12-13T11:36:00Z', units: structuredClone(units).reverse() },
    oldWriterFenced: true,
    newChargesWhilePaused: 0,
    pendingSettlements: 0,
  };
}
function pin() {
  const lines = readdirSync(dir)
    .sort()
    .map(
      (file) =>
        createHash('sha256')
          .update(readFileSync(join(dir, file)))
          .digest('hex') +
        '  ' +
        file +
        '\n',
    );
  env.LICENSE_EVIDENCE_SHA256 = createHash('sha256').update(lines.join('')).digest('hex');
}
function review(drill = capture()) {
  put('licensing-rollback', drill);
  pin();
  return reviewEvidence(dir, env, now);
}
it('requires an independent pin and detects a changed but otherwise valid provider report', () => {
  expect(review().blockers).toEqual([]);
  expect(reviewEvidence(dir, { ...env, LICENSE_EVIDENCE_SHA256: undefined }, now).blockers).toEqual([
    'evidence_pin',
  ]);
  put('storage', report('storage', ['malware.clean', 'put-get-delete', 'malware.eicar-rejected']));
  expect(reviewEvidence(dir, env, now).blockers).toEqual(['evidence_pin']);
  rmSync(join(dir, 'licensing-rollback.json'));
  expect(reviewEvidence(dir, env, now).blockers).toContain('licensing-rollback');
});
it.each<[string, (d: ReturnType<typeof capture>) => void]>([
  ['wrong run', (d) => (d.runSha256 = '0'.repeat(64))],
  ['duplicate unit', (d) => (d.finance[1] = d.finance[0])],
  ['duplicate debit', (d) => d.restored.units[0].debitCount++],
  ['partial reversal', (d) => d.finance[1].refundedMinor--],
  ['currency substitution', (d) => (d.paused.units[0].currency = 'USD')],
  [
    'offsetting differences',
    (d) => {
      d.restored.units[0].chargedMinor++;
      d.restored.units[1].chargedMinor--;
    },
  ],
  ['restored payer changed', (d) => (d.restored.units[1].payer = d.identity[0].holder)],
  ['transfer lost', (d) => (d.restored.units[1].epoch = 1)],
  ['prior holder still active', (d) => (d.paused.units[0].formerAccess = true)],
  ['refunded access reopened', (d) => (d.restored.units[0].useAllowed = true)],
  ['wrong checkpoint order', (d) => (d.paused.at = d.restored.at)],
  ['writer not fenced', (d) => (d.oldWriterFenced = false)],
  ['unsettled payment', (d) => d.pendingSettlements++],
])('blocks rollback with %s even when re-pinned', (_, change) => {
  const d = capture();
  change(d);
  const result = review(d);
  expect(result.status).toBe('BLOCKED');
  expect(result.blockers).not.toContain('evidence_pin');
  expect(JSON.stringify(result)).not.toContain(d.finance[0].payer);
});
it('does not accept a rollback cohort larger than the tenant snapshot', () => {
  run.snapshots.health = put('health', healthSnapshot({ ...counts, units: 1 }));
  expect(review().blockers).toEqual(['rollback_mismatch']);
});
it('supports an original-owner wallet cohort without authorizing transfer or requiring a gateway file', () => {
  rmSync(join(dir, 'paystack.json'));
  run.channel = 'WALLET';
  const d = capture();
  for (const row of [d.identity[0], d.paused.units[0], d.restored.units[1]]) {
    row.epoch = 1;
    row.holder = d.finance[0].payer;
  }
  put('licensing-rollback', d);
  pin();
  expect(reviewEvidence(dir, { ...env, LICENSE_CHANNEL: 'WALLET' }, now).blockers).toEqual([]);
});
it('only recommends human review; never authorizes production', () => {
  expect(review()).toMatchObject({
    status: 'READY_FOR_HUMAN_REVIEW',
    productionAuthorized: false,
    blockers: [],
  });
});
it('does not accept local samples, missing checks, connectivity-only or stale reports', () => {
  put('storage', report('storage', ['put-get-delete', 'malware.clean', 'malware.clean']));
  put('email', { ...report('email', []), level: 'connectivity' });
  rmSync(join(dir, 'paystack.json'));
  expect(reviewEvidence(dir, env, now + 8 * 86400000).blockers).toEqual(
    expect.arrayContaining(['deployment_identity', 'storage_coverage', 'email', 'paystack', 'licensing-run']),
  );
});
it('requires exact deployment identity, a supported channel and staging domain', () => {
  review();
  for (const mismatch of [
    { LICENSE_CHANNEL: 'PAYPAL' },
    { STAGING_DOMAIN: 'production.example.test' },
    { SOURCE_SHA: 'c'.repeat(40) },
  ]) {
    expect(reviewEvidence(dir, { ...env, ...mismatch }, now).status).toBe('BLOCKED');
  }
});
it('rejects replacement snapshots, incorrect channel results or a run before deployment', () => {
  put('config', { ok: true, issues: [], configuredRules: 2 });
  run.channel = 'WALLET';
  run.startedAt = '2026-12-13T10:59:00Z';
  expect(review().blockers).toEqual(['snapshot_mismatch', 'run_identity_or_duration']);
});
it('requires a full minute of burst completions even when the rate and total elapsed time pass', () => {
  run.workload.burst = window(59, 1100);
  expect(review().blockers).toEqual(['burst_duration']);
  run.workload.burst = window(60, 1000);
  expect(review().blockers).toEqual([]);
});
it('rejects slow steady checks and bursts with too few successful operations', () => {
  run.workload.steady.checks.p95 = 201;
  run.workload.burst.activations.completed--;
  expect(review().blockers).toEqual(['steady_targets', 'completed_throughput']);
});
it('does not count throttles as throughput, permit rights violations or ignore lifecycle failures', () => {
  run.workload.steady.checks.errors = 1000;
  expect(review().status).toBe('BLOCKED');
  run.workload.steady.checks.errors = 0;
  run.workload.burst.rightsViolations = 1;
  expect(review().status).toBe('BLOCKED');
  run.workload.burst.rightsViolations = 0;
  run.lifecycle.privateDelivery = false;
  expect(review().status).toBe('BLOCKED');
});
it('never echoes provider details, untrusted report fields or parse exceptions', () => {
  put('email', { detail: 'recipient@example.test' });
  writeFileSync(join(dir, 'schema.json'), 'broken recipient@example.test');
  const result = review();
  expect(result.status).toBe('BLOCKED');
  expect(JSON.stringify(result)).not.toContain('recipient@example.test');
});

it('accepts current operational holds and bounded notice lag without calling them failures', () => {
  const current = healthSnapshot({
    ...counts,
    organizationAccessHolds: 1,
    activeDisputeHolds: 3,
    disputeReviewsDue: 2,
    dueNotices: 1,
    oldestDueSeconds: 300,
    dueHooks: 1,
    expiredHookLeases: 1,
    oldestHookSeconds: 300,
    dueSupportCycles: 1,
    oldestSupportSeconds: 300,
    supportReviews: 1,
    grantConflicts15m: 9,
    downloadStarts15m: 1,
  });
  run.snapshots.health = put('health', current);
  expect(review().blockers).toEqual([]);
});

it.each([
  { expiredNoticeLeases: 1 },
  { expiredHookLeases: 1 },
  { dueHooks: 1, oldestHookSeconds: 301 },
  { deadHooks: 1 },
  { dueSupportCycles: 1, oldestSupportSeconds: 301 },
  { fileUnavailable15m: 1 },
  { deliveryBusy15m: 1 },
  { ownershipGaps: 1 },
  { pendingCancellations: 1 },
  { refundReviewUnits: 1 },
  { dueNotices: 1, oldestDueSeconds: 301 },
  { oldestDueSeconds: 1 },
  { disputeReviewsDue: 1 },
  { organizationAccessHolds: 11 },
  { oldestGapSeconds: 1 },
])('rechecks health even with matching digest and asserted ok: %o', (problem) => {
  const snapshot = healthSnapshot({ ...counts, ...problem });
  expect(snapshot.ok).toBe(false);
  run.snapshots.health = put('health', { ...snapshot, ok: true });
  expect(review().blockers).toEqual(['health']);
});

it('rejects empty staging tenants, old snapshots and unclassified metrics', () => {
  const current = healthSnapshot(counts);
  for (const change of [
    { units: 0 },
    { ownershipGaps: undefined },
    { refundReviewUnits: undefined },
    { newMetric: 0 },
  ]) {
    run.snapshots.health = put('health', { ...current, ...change });
    expect(review().blockers).toEqual(['health']);
  }
});

it('binds the run to the captured tenant and the requested canary product', () => {
  review();
  expect(reviewEvidence(dir, env, now, { tenantId: 1, productId: 85 }).blockers).toEqual([]);
  expect(reviewEvidence(dir, env, now, { tenantId: 1, productId: 86 }).blockers).toEqual(['run_scope']);
  run.tenantId = 2;
  expect(review().blockers).toEqual(['run_scope']);
});
