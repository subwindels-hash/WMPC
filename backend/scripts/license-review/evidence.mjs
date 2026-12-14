// Both the launcher and the release review verify the expected workload, not
// just a success flag. No request bodies, logs or arbitrary strings are copied.
import { z } from 'zod';
const yes = z.literal(true),
  ms = z.number().int().nonnegative().max(600000);
const exact = (values) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, z.literal(value)]));
export const disasterMetrics = z.strictObject({
  ...exact({
    workers: 4,
    sessions: 4,
    rounds: 240,
    attempts: 960,
    writes: 24,
    replays: 936,
    tenants: 2,
    applications: 25,
    snapshotEvents: 53,
    revocationsReplayed: 2,
    recoveredEvents: 55,
    missingEvents: 0,
  }),
  p95Ms: ms,
  loadMs: ms,
  restoreMs: ms,
  parentsMatched: yes,
});
export const continuityMetrics = z.strictObject({
  ...exact({ tenants: 2, committedEvents: 10, lostEvents: 0 }),
  detectedMs: ms,
  interruptionMs: ms,
  fenced: yes,
  lagRefused: yes,
  revocationPreserved: yes,
  authorityRechecked: yes,
  formerPrimaryReadOnly: yes,
  reconciled: yes,
});
export const recoveryMetrics = z.strictObject({
  ...exact({
    tenants: 2,
    applications: 8,
    events: 21,
    concurrentWriters: 8,
    staleWriters: 4,
    workerRestarts: 2,
  }),
  restored: yes,
  reconciled: yes,
  expiredDenied: yes,
  authorityLossDenied: yes,
  lockTimeoutRecovered: yes,
});
const lab = exact({ environment: 'SANDBOX', productionAuthorized: false });
const scenario = (name, extra = {}) =>
  z.strictObject({ ...lab, reset: yes, passed: z.tuple([z.literal(name)]), ...extra });
export const languages = ['typescript', 'python', 'php', 'java', 'dotnet'];
const client = z.strictObject({
  language: z.enum(languages),
  protocol: yes,
  httpsLifecycle: yes,
  reset: yes,
  diagnostics: z.tuple([]),
});
const enterpriseMetrics = {
  ...exact({
    tenants: 3,
    agreements: 2,
    ownership: 6,
    handovers: 1,
    orders: 5,
    debits: 5,
    credits: 1,
    allocations: 1,
  }),
  checkpointMatched: yes,
  accessVerified: yes,
  missingRejected: yes,
  duplicateRejected: yes,
  sourceRemoved: yes,
  backupMs: ms.positive(),
  restoreMs: ms.positive(),
  recoveryMs: ms.positive(),
};
const replayMetrics = (profile, extra = {}) =>
  z
    .strictObject({
      ...enterpriseMetrics,
      ...exact({
        profile,
        reservations: 2,
        revocations: 1,
        gapBytes: 0,
        recoveryBudgetMs: 60000,
      }),
      ...extra,
      interrupted: yes,
      retryMatched: yes,
      tailExcluded: yes,
      revocationEnforced: yes,
      interruptedMs: ms.positive(),
    })
    .refine((r) => r.recoveryMs >= r.interruptedMs + r.restoreMs && r.recoveryMs <= r.recoveryBudgetMs);
const encryptedMetrics = {
  ...exact({ cipher: 'AES-256-GCM', versions: 2, promotions: 1 }),
  baseAuthenticated: yes,
  walAuthenticated: yes,
  missingKeyRejected: yes,
  wrongKeyRejected: yes,
  expiredKeyRejected: yes,
  retiredWriteRejected: yes,
  baseTamperRejected: yes,
  walTamperRejected: yes,
  pathSwapRejected: yes,
  previousKeyRecovered: yes,
};
const raceMetrics = (profile, extra = {}) =>
  replayMetrics(profile, {
    ...encryptedMetrics,
    ...exact({
      liveTakeoverRejected: true,
      ownerTerminated: true,
      losingTargetStopped: true,
      staleRejected: true,
      duplicateRejectedAtGate: true,
      revocationsChecked: true,
      supervisors: 2,
      pausedTargets: 2,
      firstOwners: 1,
      finalEpoch: 2,
    }),
    takeoverMs: ms.positive(),
    ...extra,
  }).refine((r) => r.takeoverMs <= r.restoreMs);
const coordinatorMetrics = exact({
  ownershipRecovered: true,
  staleAfterRestartRejected: true,
  ackReconciled: true,
  decisionPersisted: true,
  resumeStatements: 1,
});
const rollbackMetrics = {
  ...coordinatorMetrics,
  ...exact({
    coordinatorLosses: 3,
    witnessGeneration: 4,
    independentMatch: true,
    unconfirmedBlocked: true,
  }),
  refused: z.tuple(
    [
      'old-successor',
      'missing',
      'truncated',
      'reordered',
      'substituted',
      'offline',
      'old-confirmed',
      'old-promotable',
    ].map((value) => z.literal(value)),
  ),
  interruptions: z.tuple(['successor', 'confirmed'].map((value) => z.literal(value))),
};
const dualMetrics = {
  ...rollbackMetrics,
  ...exact({ witnessAuthenticated: true, disagreementBlocked: true, durableMatch: true }),
  witnessRefusals: z.tuple(
    ['wrong-key', 'missing', 'partial', 'corrupt', 'old-head', 'stale', 'conflict', 'pre-promotion'].map(
      (value) => z.literal(value),
    ),
  ),
  dualRestarts: z.tuple(['successor', 'intent', 'confirmed'].map((value) => z.literal(value))),
};
const anchorMetrics = {
  ...dualMetrics,
  ...exact({
    anchorGeneration: 4,
    anchorOfflineBlocked: true,
    localAgreementVerified: true,
    anchorMatched: true,
    coordinatorLosses: 5,
  }),
  pairedRejected: z.tuple(['elected', 'successor', 'intent'].map((value) => z.literal(value))),
  anchorInterruptions: z.tuple(['successor', 'confirmed'].map((value) => z.literal(value))),
};
const workerMetrics = {
  ...exact({ cipher: 'AES-256-GCM', versions: 2, promotions: 1 }),
  writerExited: yes,
  custodyOfflineRejected: yes,
  workerInterrupted: yes,
  partialRemoved: yes,
  revokedGrantRejected: yes,
  spentGrantRejected: yes,
  unauthorizedRejected: yes,
  custodyStopped: yes,
};
const custodyMetrics = {
  ...workerMetrics,
  serviceRestarts: z.literal(2),
  missingRecordRejected: yes,
  partialRecordRejected: yes,
  corruptRecordRejected: yes,
  wrongRootRejected: yes,
  missingRootRejected: yes,
  staleRecordRejected: yes,
  auditMatched: yes,
  recordRemoved: yes,
};
export const schemas = {
  baseline: z.strictObject({ migrations: z.number().int().positive().max(10000) }),
  sdk: z.strictObject({
    ...lab,
    profile: z.literal('installation-v1/local-https-1'),
    startedAt: z.iso.datetime(),
    localPass: yes,
    matrix: z
      .array(client)
      .length(5)
      .refine((rows) => new Set(rows.map((r) => r.language)).size === 5),
  }),
  enterprise: scenario('enterprise-restore', {
    enterprise: z
      .strictObject({ ...enterpriseMetrics, ...exact({ profile: 'enterprise-cold-v1', reservations: 3 }) })
      .refine((r) => r.recoveryMs >= r.restoreMs),
  }),
  pitr: scenario('enterprise-pitr', { pitr: replayMetrics('enterprise-pitr-v1') }),
  integrity: scenario('enterprise-integrity', {
    integrity: replayMetrics('enterprise-integrity-v1', {
      missingWalRejected: yes,
      corruptBaseRejected: yes,
      earlyPointRejected: yes,
      wrongCheckpointRejected: yes,
      spareVerified: yes,
      promotions: z.literal(1),
    }),
  }),
  encrypted: scenario('enterprise-encrypted', {
    encrypted: replayMetrics('enterprise-encrypted-v1', {
      ...encryptedMetrics,
    }),
  }),
  restart: scenario('enterprise-restart', {
    restart: replayMetrics('enterprise-restart-v1', {
      ...workerMetrics,
      events: z.tuple(
        ['seal', 'denied', 'offline', 'online', 'denied', 'open', 'denied', 'open'].map((value) =>
          z.literal(value),
        ),
      ),
    }),
  }),
  custody: scenario('enterprise-custody', {
    custody: replayMetrics('enterprise-custody-v1', {
      ...custodyMetrics,
      events: z.tuple(
        [
          'seal',
          'denied',
          'revoked',
          'checkpoint',
          'online',
          'revoked-denied',
          'open',
          'checkpoint',
          'online',
          'spent-denied',
          'open',
        ].map((value) => z.literal(value)),
      ),
    }),
  }),
  crash: scenario('enterprise-crash', {
    crash: replayMetrics('enterprise-crash-v1', {
      ...custodyMetrics,
      confirmedPreserved: yes,
      unconfirmedRejected: yes,
      retryCommitted: yes,
      revocationRechecked: yes,
      orphanCleanup: yes,
      interruptions: z.tuple(['partial', 'flushed', 'renamed', 'synced'].map((value) => z.literal(value))),
      events: z.tuple(
        [
          'seal',
          'denied',
          'revoked',
          'checkpoint',
          'online',
          'revoked-denied',
          'open',
          'checkpoint',
          'online',
          'revoked-denied',
          'spent-denied',
          'open',
        ].map((value) => z.literal(value)),
      ),
    }),
  }),
  race: scenario('enterprise-race', { race: raceMetrics('enterprise-race-v1') }),
  coordinator: scenario('enterprise-coordinator', {
    coordinator: raceMetrics('enterprise-coordinator-v1', {
      ...coordinatorMetrics,
      coordinatorLosses: z.literal(2),
    }),
  }),
  rollback: scenario('enterprise-rollback', {
    rollback: raceMetrics('enterprise-rollback-v1', rollbackMetrics),
  }),
  dual: scenario('enterprise-dual', { dual: raceMetrics('enterprise-dual-v1', dualMetrics) }),
  anchor: scenario('enterprise-anchor', {
    anchor: raceMetrics('enterprise-anchor-v1', anchorMetrics),
  }),
  cold: scenario('enterprise-cold', {
    cold: raceMetrics('enterprise-cold-v1', {
      ...anchorMetrics,
      ...exact({ coldVerified: true, coldRequestBlocked: true }),
      coldRestarts: z.tuple(['successor', 'confirmed'].map((value) => z.literal(value))),
      coldPendingRestarts: z.tuple(['successor', 'confirmed'].map((value) => z.literal(value))),
      coldFaults: z.tuple(
        ['wrong-key', 'missing', 'partial', 'head', 'stale-successor', 'stale-confirmed'].map((value) =>
          z.literal(value),
        ),
      ),
    }),
  }),
  governance: scenario('registry'),
  recovery: scenario('registry-resilience', {
    recovery: recoveryMetrics.extend(exact({ profile: 'registry-recovery-v1', snapshot: 'logical' })),
  }),
  disaster: scenario('registry-disaster', {
    disaster: disasterMetrics
      .extend({
        ...exact({ profile: 'registry-disaster-v1', clusters: 2 }),
        checkpointMatched: yes,
        recoveryMs: ms,
      })
      .refine((r) => r.recoveryMs >= r.restoreMs && r.loadMs > 0),
  }),
  continuity: scenario('registry-continuity', {
    continuity: continuityMetrics
      .extend({ profile: z.literal('registry-continuity-v1'), promotedMs: ms, rejoinMs: ms })
      .refine((r) => r.interruptionMs >= Math.max(r.detectedMs, r.promotedMs) && r.rejoinMs > 0),
  }),
};
export const tasks = {
  baseline: ['node_modules/tsx/dist/cli.mjs', 'scripts/generate-baseline-migration.ts', '--check'],
  sdk: ['scripts/license-conformance.mjs'],
  enterprise: ['scripts/license-sandbox.mjs', 'enterprise-restore'],
  pitr: ['scripts/license-sandbox.mjs', 'enterprise-pitr'],
  integrity: ['scripts/license-sandbox.mjs', 'enterprise-integrity'],
  encrypted: ['scripts/license-sandbox.mjs', 'enterprise-encrypted'],
  restart: ['scripts/license-sandbox.mjs', 'enterprise-restart'],
  custody: ['scripts/license-sandbox.mjs', 'enterprise-custody'],
  crash: ['scripts/license-sandbox.mjs', 'enterprise-crash'],
  race: ['scripts/license-sandbox.mjs', 'enterprise-race'],
  coordinator: ['scripts/license-sandbox.mjs', 'enterprise-coordinator'],
  rollback: ['scripts/license-sandbox.mjs', 'enterprise-rollback'],
  dual: ['scripts/license-sandbox.mjs', 'enterprise-dual'],
  anchor: ['scripts/license-sandbox.mjs', 'enterprise-anchor'],
  cold: ['scripts/license-sandbox.mjs', 'enterprise-cold'],
  governance: ['scripts/license-sandbox.mjs', 'registry'],
  recovery: ['scripts/license-sandbox.mjs', 'registry-resilience'],
  disaster: ['scripts/license-sandbox.mjs', 'registry-disaster'],
  continuity: ['scripts/license-sandbox.mjs', 'registry-continuity'],
};
