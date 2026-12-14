import { witnessStore } from '../scripts/license-enterprise-witness-store.mjs';
import { reference, match, compareAnchor } from '../scripts/license-enterprise-anchor.mjs';
import { journal, decision } from '../scripts/license-enterprise-journal.mjs';
import { promotionFence } from '../scripts/license-enterprise-race.mjs';
import { saveRecord, loadRecord, nextState, digest } from '../scripts/license-enterprise-record.mjs';
import { randomBytes } from 'node:crypto';
import { restartVault } from '../scripts/license-enterprise-restart.mjs';
import { fingerprintTree, mediaStatus, promotionGate } from '../scripts/license-enterprise-integrity.mjs';
import { recoveryVault } from '../scripts/license-enterprise-encryption.mjs';
import {
  chmodSync,
  statSync,
  existsSync,
  readFileSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  mkdirSync,
  symlinkSync,
  linkSync,
  renameSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { it, expect, vi } from 'vitest';
import { assess, executive } from '../scripts/license-review/report.mjs';
import { languages } from '../scripts/license-review/evidence.mjs';
const now = Date.UTC(2026, 11, 13, 12),
  startedAt = new Date(now - 1000).toISOString(),
  source = 'a'.repeat(64);
const clear = { ok: true, failures: [] };
const evaluate = (data, freeze = clear) => assess(data, source, freeze, now);
const local = { environment: 'SANDBOX', productionAuthorized: false };
const run = (scenario) => ({ ...local, passed: [scenario], reset: true });
function valid() {
  const replay = {
    tenants: 3,
    agreements: 2,
    ownership: 6,
    handovers: 1,
    orders: 5,
    debits: 5,
    credits: 1,
    allocations: 1,
    reservations: 2,
    revocations: 1,
    gapBytes: 0,
    recoveryBudgetMs: 60000,
    interrupted: true,
    retryMatched: true,
    tailExcluded: true,
    revocationEnforced: true,
    interruptedMs: 2200,
    checkpointMatched: true,
    accessVerified: true,
    missingRejected: true,
    duplicateRejected: true,
    sourceRemoved: true,
    backupMs: 1900,
    restoreMs: 900,
    recoveryMs: 4000,
  };
  const rollback = {
    ...replay,
    profile: 'enterprise-rollback-v1',
    cipher: 'AES-256-GCM',
    versions: 2,
    baseAuthenticated: true,
    walAuthenticated: true,
    missingKeyRejected: true,
    wrongKeyRejected: true,
    expiredKeyRejected: true,
    retiredWriteRejected: true,
    baseTamperRejected: true,
    walTamperRejected: true,
    pathSwapRejected: true,
    previousKeyRecovered: true,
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
    takeoverMs: 200,
    witnessGeneration: 4,
    independentMatch: true,
    unconfirmedBlocked: true,
    refused: [
      'old-successor',
      'missing',
      'truncated',
      'reordered',
      'substituted',
      'offline',
      'old-confirmed',
      'old-promotable',
    ],
    interruptions: ['successor', 'confirmed'],
    coordinatorLosses: 3,
    ownershipRecovered: true,
    staleAfterRestartRejected: true,
    ackReconciled: true,
    decisionPersisted: true,
    resumeStatements: 1,
    promotions: 1,
  };
  const dual = {
    ...rollback,
    profile: 'enterprise-dual-v1',
    witnessAuthenticated: true,
    disagreementBlocked: true,
    durableMatch: true,
    witnessRefusals: [
      'wrong-key',
      'missing',
      'partial',
      'corrupt',
      'old-head',
      'stale',
      'conflict',
      'pre-promotion',
    ],
    dualRestarts: ['successor', 'intent', 'confirmed'],
  };
  const anchor = {
    ...dual,
    profile: 'enterprise-anchor-v1',
    anchorGeneration: 4,
    anchorOfflineBlocked: true,
    localAgreementVerified: true,
    anchorMatched: true,
    coordinatorLosses: 5,
    pairedRejected: ['elected', 'successor', 'intent'],
    anchorInterruptions: ['successor', 'confirmed'],
  };
  return {
    profile: 'licensing-inputs-v1',
    startedAt,
    source,
    results: {
      baseline: { migrations: 197 },
      sdk: {
        ...local,
        profile: 'installation-v1/local-https-1',
        startedAt,
        localPass: true,
        matrix: languages.map((language) => ({
          language,
          protocol: true,
          httpsLifecycle: true,
          reset: true,
          diagnostics: [],
        })),
      },
      enterprise: {
        ...run('enterprise-restore'),
        enterprise: {
          profile: 'enterprise-cold-v1',
          tenants: 3,
          agreements: 2,
          ownership: 6,
          handovers: 1,
          orders: 5,
          debits: 5,
          credits: 1,
          allocations: 1,
          reservations: 3,
          checkpointMatched: true,
          accessVerified: true,
          missingRejected: true,
          duplicateRejected: true,
          sourceRemoved: true,
          backupMs: 1900,
          restoreMs: 900,
          recoveryMs: 4000,
        },
      },
      pitr: { ...run('enterprise-pitr'), pitr: { ...replay, profile: 'enterprise-pitr-v1' } },
      integrity: {
        ...run('enterprise-integrity'),
        integrity: {
          ...replay,
          profile: 'enterprise-integrity-v1',
          missingWalRejected: true,
          corruptBaseRejected: true,
          earlyPointRejected: true,
          wrongCheckpointRejected: true,
          spareVerified: true,
          promotions: 1,
        },
      },
      encrypted: {
        ...run('enterprise-encrypted'),
        encrypted: {
          ...replay,
          profile: 'enterprise-encrypted-v1',
          cipher: 'AES-256-GCM',
          versions: 2,
          baseAuthenticated: true,
          walAuthenticated: true,
          missingKeyRejected: true,
          wrongKeyRejected: true,
          expiredKeyRejected: true,
          retiredWriteRejected: true,
          baseTamperRejected: true,
          walTamperRejected: true,
          pathSwapRejected: true,
          previousKeyRecovered: true,
          promotions: 1,
        },
      },
      race: {
        ...run('enterprise-race'),
        race: {
          ...replay,
          profile: 'enterprise-race-v1',
          cipher: 'AES-256-GCM',
          versions: 2,
          baseAuthenticated: true,
          walAuthenticated: true,
          missingKeyRejected: true,
          wrongKeyRejected: true,
          expiredKeyRejected: true,
          retiredWriteRejected: true,
          baseTamperRejected: true,
          walTamperRejected: true,
          pathSwapRejected: true,
          previousKeyRecovered: true,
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
          takeoverMs: 200,
          promotions: 1,
        },
      },
      coordinator: {
        ...run('enterprise-coordinator'),
        coordinator: {
          ...replay,
          profile: 'enterprise-coordinator-v1',
          cipher: 'AES-256-GCM',
          versions: 2,
          baseAuthenticated: true,
          walAuthenticated: true,
          missingKeyRejected: true,
          wrongKeyRejected: true,
          expiredKeyRejected: true,
          retiredWriteRejected: true,
          baseTamperRejected: true,
          walTamperRejected: true,
          pathSwapRejected: true,
          previousKeyRecovered: true,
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
          takeoverMs: 200,
          coordinatorLosses: 2,
          ownershipRecovered: true,
          staleAfterRestartRejected: true,
          ackReconciled: true,
          decisionPersisted: true,
          resumeStatements: 1,
          promotions: 1,
        },
      },
      rollback: { ...run('enterprise-rollback'), rollback: structuredClone(rollback) },
      dual: { ...run('enterprise-dual'), dual: structuredClone(dual) },
      anchor: { ...run('enterprise-anchor'), anchor: structuredClone(anchor) },
      cold: {
        ...run('enterprise-cold'),
        cold: {
          ...anchor,
          profile: 'enterprise-cold-v1',
          coldRestarts: ['successor', 'confirmed'],
          coldPendingRestarts: ['successor', 'confirmed'],
          coldFaults: ['wrong-key', 'missing', 'partial', 'head', 'stale-successor', 'stale-confirmed'],
          coldVerified: true,
          coldRequestBlocked: true,
        },
      },
      restart: {
        ...run('enterprise-restart'),
        restart: {
          ...replay,
          profile: 'enterprise-restart-v1',
          cipher: 'AES-256-GCM',
          versions: 2,
          writerExited: true,
          custodyOfflineRejected: true,
          workerInterrupted: true,
          partialRemoved: true,
          revokedGrantRejected: true,
          spentGrantRejected: true,
          unauthorizedRejected: true,
          custodyStopped: true,
          promotions: 1,
          events: ['seal', 'denied', 'offline', 'online', 'denied', 'open', 'denied', 'open'],
        },
      },
      custody: {
        ...run('enterprise-custody'),
        custody: {
          ...replay,
          profile: 'enterprise-custody-v1',
          cipher: 'AES-256-GCM',
          versions: 2,
          writerExited: true,
          custodyOfflineRejected: true,
          workerInterrupted: true,
          partialRemoved: true,
          revokedGrantRejected: true,
          spentGrantRejected: true,
          unauthorizedRejected: true,
          custodyStopped: true,
          promotions: 1,
          serviceRestarts: 2,
          missingRecordRejected: true,
          partialRecordRejected: true,
          corruptRecordRejected: true,
          wrongRootRejected: true,
          missingRootRejected: true,
          staleRecordRejected: true,
          auditMatched: true,
          recordRemoved: true,
          events: [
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
          ],
        },
      },
      crash: {
        ...run('enterprise-crash'),
        crash: {
          ...replay,
          profile: 'enterprise-crash-v1',
          cipher: 'AES-256-GCM',
          versions: 2,
          writerExited: true,
          custodyOfflineRejected: true,
          workerInterrupted: true,
          partialRemoved: true,
          revokedGrantRejected: true,
          spentGrantRejected: true,
          unauthorizedRejected: true,
          custodyStopped: true,
          promotions: 1,
          serviceRestarts: 2,
          missingRecordRejected: true,
          partialRecordRejected: true,
          corruptRecordRejected: true,
          wrongRootRejected: true,
          missingRootRejected: true,
          staleRecordRejected: true,
          auditMatched: true,
          recordRemoved: true,
          interruptions: ['partial', 'flushed', 'renamed', 'synced'],
          confirmedPreserved: true,
          unconfirmedRejected: true,
          retryCommitted: true,
          revocationRechecked: true,
          orphanCleanup: true,
          events: [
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
          ],
        },
      },
      governance: run('registry'),
      recovery: {
        ...run('registry-resilience'),
        recovery: {
          profile: 'registry-recovery-v1',
          snapshot: 'logical',
          tenants: 2,
          applications: 8,
          events: 21,
          concurrentWriters: 8,
          staleWriters: 4,
          workerRestarts: 2,
          restored: true,
          reconciled: true,
          expiredDenied: true,
          authorityLossDenied: true,
          lockTimeoutRecovered: true,
        },
      },
      disaster: {
        ...run('registry-disaster'),
        disaster: {
          profile: 'registry-disaster-v1',
          clusters: 2,
          checkpointMatched: true,
          workers: 4,
          sessions: 4,
          rounds: 240,
          attempts: 960,
          writes: 24,
          replays: 936,
          p95Ms: 4,
          loadMs: 10124,
          tenants: 2,
          applications: 25,
          snapshotEvents: 53,
          revocationsReplayed: 2,
          recoveredEvents: 55,
          missingEvents: 0,
          parentsMatched: true,
          restoreMs: 200,
          recoveryMs: 12000,
        },
      },
      continuity: {
        ...run('registry-continuity'),
        continuity: {
          profile: 'registry-continuity-v1',
          detectedMs: 10,
          interruptionMs: 320,
          promotedMs: 202,
          rejoinMs: 450,
          tenants: 2,
          committedEvents: 10,
          lostEvents: 0,
          fenced: true,
          lagRefused: true,
          revocationPreserved: true,
          authorityRechecked: true,
          formerPrimaryReadOnly: true,
          reconciled: true,
        },
      },
    },
  };
}
it('keeps five human decisions pending even when every automated gate passes', () => {
  const r = evaluate(valid());
  expect(r).toMatchObject({
    counts: { pass: 20, fail: 0, pending: 5 },
    localPass: true,
    decision: 'BLOCKED',
    productionAuthorized: false,
  });
  expect(Object.keys(r.evidence)).toHaveLength(19);
  expect(executive(r)).toContain('Rollback checklist');
  expect(executive(r)).toContain('BLOCKED');
});
it('displays real freeze differences without forwarding arbitrary failure messages', () => {
  const r = evaluate(valid(), {
    ok: false,
    failures: ['prismaModels: measured 904 > frozen ceiling 894 (private-detail)', 'private-detail'],
  });
  expect(r.counts).toEqual({ pass: 19, fail: 1, pending: 5 });
  expect(r.checks.find((c) => c.id === 'freeze').differences).toEqual([
    { name: 'Models', measured: 904, allowed: 894 },
  ]);
  expect(executive(r)).not.toContain('private-detail');
  expect(assess(valid(), source, undefined, now).counts.fail).toBe(1);
});
it('does not reuse stale, missing or mismatched evidence', () => {
  for (const record of [
    undefined,
    { ...valid(), source: 'b'.repeat(64) },
    { ...valid(), startedAt: new Date(now - 86400000).toISOString() },
  ]) {
    expect(evaluate(record)).toMatchObject({
      counts: { pass: 1, fail: 0, pending: 24 },
      localPass: false,
      evidence: {},
    });
    expect(Object.keys(evaluate(record).evidence)).toHaveLength(0);
  }
  const partial = valid();
  delete partial.results.sdk;
  partial.results.recovery = null;
  expect(evaluate(partial).counts).toEqual({ pass: 18, fail: 1, pending: 6 });
});
it('rejects malformed, future or privilege-bearing envelopes', () => {
  for (const data of [
    null,
    { ...valid(), startedAt: new Date(now + 1).toISOString() },
    { ...valid(), productionAuthorized: true },
    { ...valid(), results: { release: true } },
  ]) {
    const r = evaluate(data);
    expect(r.counts.fail).toBe(19);
    expect(r.productionAuthorized).toBe(false);
  }
});
it('rejects individual false passes, extra fields and inconsistent metrics without echoing them', () => {
  for (const change of [
    (r) => (r.sdk.matrix[4].language = 'php'),
    (r) => (r.sdk.matrix[1].reset = false),
    (r) => (r.sdk.startedAt = new Date(now - 5000).toISOString()),
    (r) => (r.governance.productionAuthorized = true),
    (r) => (r.governance.passed = ['billing']),
    (r) => (r.governance.reset = false),
    (r) => (r.baseline.migrations = 0),
    ...[
      'baseAuthenticated',
      'walAuthenticated',
      'missingKeyRejected',
      'wrongKeyRejected',
      'expiredKeyRejected',
      'retiredWriteRejected',
      'baseTamperRejected',
      'walTamperRejected',
      'pathSwapRejected',
      'previousKeyRecovered',
    ].map((field) => (r) => (r.encrypted.encrypted[field] = false)),
    ...[
      'writerExited',
      'custodyOfflineRejected',
      'workerInterrupted',
      'partialRemoved',
      'revokedGrantRejected',
      'spentGrantRejected',
      'unauthorizedRejected',
      'custodyStopped',
    ].map((field) => (r) => (r.restart.restart[field] = false)),
    ...[
      'missingRecordRejected',
      'partialRecordRejected',
      'corruptRecordRejected',
      'wrongRootRejected',
      'missingRootRejected',
      'staleRecordRejected',
      'auditMatched',
      'recordRemoved',
      'revokedGrantRejected',
      'spentGrantRejected',
    ].map((field) => (r) => (r.custody.custody[field] = false)),
    ...[
      'confirmedPreserved',
      'unconfirmedRejected',
      'retryCommitted',
      'revocationRechecked',
      'orphanCleanup',
    ].map((field) => (r) => (r.crash.crash[field] = false)),
    (r) => r.crash.crash.interruptions.pop(),
    (r) => r.crash.crash.interruptions.reverse(),
    (r) => r.crash.crash.events.splice(9, 1),
    (r) => (r.crash.crash.debits = 6),
    (r) => (r.crash.crash.intent = 'private-detail'),
    (r) => (r.crash = r.custody),
    ...[
      'liveTakeoverRejected',
      'ownerTerminated',
      'losingTargetStopped',
      'staleRejected',
      'duplicateRejectedAtGate',
      'revocationsChecked',
    ].map((field) => (r) => (r.race.race[field] = false)),
    (r) => (r.race.race.supervisors = 1),
    (r) => (r.race.race.pausedTargets = 1),
    (r) => (r.race.race.promotions = 2),
    (r) => (r.race.race.firstOwners = 2),
    (r) => (r.race.race.finalEpoch = 1),
    (r) => (r.race.race.takeoverMs = 901),
    (r) => (r.race.race.debits = 6),
    (r) => (r.race.race.actor = 'private-detail'),
    (r) => (r.race = r.encrypted),
    ...[
      'ownershipRecovered',
      'staleAfterRestartRejected',
      'ackReconciled',
      'decisionPersisted',
      'losingTargetStopped',
      'revocationEnforced',
    ].map((field) => (r) => (r.coordinator.coordinator[field] = false)),
    (r) => (r.coordinator.coordinator.coordinatorLosses = 1),
    (r) => (r.coordinator.coordinator.resumeStatements = 2),
    (r) => (r.coordinator.coordinator.promotions = 2),
    (r) => (r.coordinator.coordinator.finalEpoch = 1),
    (r) => (r.coordinator.coordinator.debits = 6),
    (r) => (r.coordinator.coordinator.key = 'private-detail'),
    (r) => (r.coordinator = r.race),
    ...[
      'independentMatch',
      'unconfirmedBlocked',
      'ownershipRecovered',
      'ackReconciled',
      'revocationEnforced',
    ].map((field) => (r) => (r.rollback.rollback[field] = false)),
    (r) => (r.rollback.rollback.coordinatorLosses = 2),
    (r) => (r.rollback.rollback.witnessGeneration = 3),
    (r) => (r.rollback.rollback.resumeStatements = 2),
    (r) => r.rollback.rollback.refused.pop(),
    (r) => r.rollback.rollback.refused.reverse(),
    (r) => r.rollback.rollback.interruptions.pop(),
    (r) => r.rollback.rollback.interruptions.reverse(),
    (r) => (r.rollback.rollback.debits = 6),
    (r) => (r.rollback.rollback.tag = 'private-detail'),
    (r) => (r.rollback = r.coordinator),
    ...[
      'witnessAuthenticated',
      'disagreementBlocked',
      'durableMatch',
      'unconfirmedBlocked',
      'revocationEnforced',
    ].map((field) => (r) => (r.dual.dual[field] = false)),
    (r) => (r.dual.dual.coordinatorLosses = 2),
    (r) => (r.dual.dual.witnessGeneration = 3),
    (r) => (r.dual.dual.resumeStatements = 2),
    (r) => r.dual.dual.witnessRefusals.pop(),
    (r) => r.dual.dual.witnessRefusals.reverse(),
    (r) => r.dual.dual.dualRestarts.pop(),
    (r) => r.dual.dual.dualRestarts.reverse(),
    (r) => (r.dual.dual.debits = 6),
    (r) => (r.dual.dual.key = 'private-detail'),
    (r) => (r.dual = r.rollback),
    ...[
      'anchorOfflineBlocked',
      'localAgreementVerified',
      'anchorMatched',
      'disagreementBlocked',
      'durableMatch',
      'revocationEnforced',
    ].map((field) => (r) => (r.anchor.anchor[field] = false)),
    (r) => (r.anchor.anchor.coordinatorLosses = 3),
    (r) => (r.anchor.anchor.anchorGeneration = 3),
    (r) => (r.anchor.anchor.resumeStatements = 2),
    (r) => r.anchor.anchor.pairedRejected.pop(),
    (r) => r.anchor.anchor.pairedRejected.reverse(),
    (r) => r.anchor.anchor.anchorInterruptions.pop(),
    (r) => r.anchor.anchor.anchorInterruptions.reverse(),
    (r) => (r.anchor.anchor.debits = 6),
    (r) => (r.anchor.anchor.tag = 'private-detail'),
    (r) => (r.anchor = r.dual),
    ...['coldVerified', 'coldRequestBlocked', 'anchorMatched', 'revocationEnforced'].map(
      (field) => (r) => (r.cold.cold[field] = false),
    ),
    (r) => r.cold.cold.coldRestarts.pop(),
    (r) => r.cold.cold.coldPendingRestarts.reverse(),
    (r) => r.cold.cold.coldFaults.pop(),
    (r) => r.cold.cold.coldFaults.reverse(),
    (r) => (r.cold.cold.resumeStatements = 2),
    (r) => (r.cold.cold.debits = 6),
    (r) => (r.cold.cold.key = 'private'),
    (r) => (r.cold = r.anchor),
    (r) => (r.custody.custody.serviceRestarts = 1),
    (r) => r.custody.custody.events.reverse(),
    (r) => r.custody.custody.events.splice(5, 1),
    (r) => (r.custody.custody.root = 'private-detail'),
    (r) => (r.custody = r.restart),
    (r) => r.restart.restart.events.pop(),
    (r) => r.restart.restart.events.reverse(),
    (r) => r.restart.restart.events.push('open'),
    (r) => (r.restart.restart.events[0] = 'private-detail'),
    (r) => (r.restart.restart.ticket = 'private-detail'),
    (r) => (r.restart.restart.promotions = 2),
    (r) => (r.encrypted.encrypted.cipher = 'other'),
    (r) => (r.encrypted.encrypted.versions = 1),
    (r) => (r.encrypted.encrypted.key = 'private-detail'),
    (r) => (r.encrypted.encrypted.promotions = 2),
    (r) => (r.integrity.integrity.gapBytes = 1),
    (r) => (r.integrity.integrity.missingWalRejected = false),
    (r) => (r.integrity.integrity.corruptBaseRejected = false),
    (r) => (r.integrity.integrity.earlyPointRejected = false),
    (r) => (r.integrity.integrity.wrongCheckpointRejected = false),
    (r) => (r.integrity.integrity.spareVerified = false),
    (r) => (r.integrity.integrity.promotions = 2),
    (r) => (r.integrity.integrity.promotions = 0),
    (r) => (r.integrity.integrity.archive = 'private-detail'),
    (r) => (r.integrity = r.pitr),
    (r) => (r.pitr.pitr.gapBytes = 1),
    (r) => (r.pitr.pitr.recoveryMs = 60001),
    (r) => (r.pitr.pitr.recoveryBudgetMs = 70000),
    (r) => (r.pitr.pitr.interruptedMs = 3900),
    (r) => (r.pitr.pitr.tailExcluded = false),
    (r) => (r.pitr.pitr.retryMatched = false),
    (r) => (r.pitr.pitr.revocationEnforced = false),
    (r) => (r.pitr.pitr.debits = 6),
    (r) => (r.pitr.pitr.revocations = 0),
    (r) => (r.pitr.pitr.interrupted = false),
    (r) => (r.pitr.pitr.details = 'private-detail'),
    (r) => (r.enterprise.enterprise.recoveryMs = 1),
    (r) => (r.enterprise.enterprise.reservations = 2),
    (r) => (r.enterprise.enterprise.duplicateRejected = false),
    (r) => (r.enterprise.enterprise.accessVerified = false),
    (r) => (r.enterprise.enterprise.debug = 'private-detail'),
    (r) => (r.disaster.disaster.missingEvents = 1),
    (r) => (r.disaster.disaster.recoveryMs = 5),
    (r) => (r.continuity.continuity.lagRefused = false),
    (r) => (r.continuity.continuity.promotedMs = 600),
    (r) => (r.recovery.recovery.expiredDenied = false),
    (r) => (r.recovery.token = 'private-detail'),
  ]) {
    const record = valid();
    change(record.results);
    const r = evaluate(record);
    expect(r.counts.fail).toBe(1);
    expect(r.localPass).toBe(false);
    expect(Object.keys(r.evidence)).toHaveLength(18);
    expect(JSON.stringify(r) + executive(r)).not.toContain('private-detail');
  }
});
it('refuses custom commands and production before executing children', () => {
  for (const [mode, args] of [
    ['production', ['--collect']],
    ['test', ['--target=private-detail']],
    ['test', ['--collect', '--approve']],
  ]) {
    const child = spawnSync(process.execPath, ['scripts/license-review/cli.mjs', ...args], {
      encoding: 'utf8',
      env: { NODE_ENV: mode },
      timeout: 3500,
    });
    expect(child.status).toBe(1);
    expect(JSON.parse(child.stdout)).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      decision: 'BLOCKED',
      error: 'REVIEW_UNAVAILABLE',
    });
    expect(child.stderr).toBe('');
  }
});

it('binds recovery files to their names and bytes and refuses linked inputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wmpc-media-'));
  const base = join(dir, 'base'),
    wal = join(dir, 'wal');
  try {
    mkdirSync(base);
    mkdirSync(wal);
    writeFileSync(join(base, 'control'), 'abc');
    writeFileSync(join(wal, '01'), 'xyz');
    const pin = { base: fingerprintTree(base), wal: fingerprintTree(wal) };
    const check = () => mediaStatus({ base, wal }, pin);
    expect(check()).toBe('verified');
    renameSync(join(wal, '01'), join(wal, '02'));
    expect(check()).toBe('archive-mismatch');
    renameSync(join(wal, '02'), join(wal, '01'));
    writeFileSync(join(wal, '01'), 'xYz');
    expect(check()).toBe('archive-mismatch');
    writeFileSync(join(wal, '01'), 'xyz');
    writeFileSync(join(base, 'control'), 'abd');
    expect(check()).toBe('base-mismatch');
    writeFileSync(join(base, 'control'), 'abc');
    symlinkSync(join(wal, '01'), join(base, 'link'));
    expect(check).toThrow();
    rmSync(join(base, 'link'));
    linkSync(join(wal, '01'), join(base, 'link'));
    expect(check).toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
it('never resumes on unsafe, incomplete, mismatched or unavailable recovery state', async () => {
  const row = { fenced: true, excluded: true, gap: 0 },
    pin = 'b'.repeat(64);
  let promotions = 0,
    reads = 0;
  const resume = async () => {
    promotions++;
  };
  const read = async () => {
    reads++;
    return { pin };
  };
  for (const bad of [
    { gap: 1 },
    { gap: -1 },
    { gap: null },
    { fenced: false },
    { excluded: false },
    { fenced: 'false' },
  ]) {
    expect(await promotionGate({ ...row, ...bad }, pin, read, resume)).not.toBe('promoted');
  }
  expect(reads).toBe(0);
  expect(await promotionGate(row, 'a'.repeat(64), read, resume)).toBe('wrong-state');
  await expect(
    promotionGate(
      row,
      pin,
      async () => {
        throw Error('unavailable');
      },
      resume,
    ),
  ).rejects.toThrow('unavailable');
  expect(promotions).toBe(0);
  expect(await promotionGate(row, pin, read, resume)).toBe('promoted');
  expect(promotions).toBe(1);
});

function withEncryptedMedia(check) {
  const dir = mkdtempSync(join(tmpdir(), 'wmpc-encrypted-'));
  const vault = recoveryVault(dir);
  try {
    for (const kind of ['base', 'wal']) {
      const source = join(dir, kind);
      mkdirSync(source);
      writeFileSync(join(source, 'one'), 'synthetic private record');
      writeFileSync(join(source, 'two'), 'synthetic private record');
      writeFileSync(join(source, 'empty'), '');
      vault.rotate();
      vault.encrypt(kind, source);
      rmSync(source, { recursive: true });
    }
    check(dir, vault);
  } finally {
    vault.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
it('restores both generations including empty files and does not reuse ciphertext', () => {
  withEncryptedMedia((dir, vault) => {
    const packets = ['sealed-base/one', 'sealed-base/two', 'sealed-wal/one'].map((path) =>
      readFileSync(join(dir, path)),
    );
    expect(new Set(packets.map((p) => p.toString('hex'))).size).toBe(3);
    for (const p of packets) expect(p.includes('synthetic private record')).toBe(false);
    const media = vault.restore();
    for (const root of Object.values(media)) {
      expect(readFileSync(join(root, 'one'), 'utf8')).toBe('synthetic private record');
      expect(readFileSync(join(root, 'empty'))).toHaveLength(0);
    }
  });
});
it.each(['tag', 'nonce', 'truncated', 'renamed', 'missing', 'expired', 'closed'])(
  'never publishes partial decrypted media on %s',
  (fault) => {
    withEncryptedMedia((dir, vault) => {
      const file = join(dir, 'sealed-wal', 'one');
      const packet = readFileSync(file);
      if (fault === 'tag' || fault === 'nonce') {
        packet[fault === 'tag' ? packet.length - 1 : 0] ^= 1;
        writeFileSync(file, packet);
      }
      if (fault === 'truncated') writeFileSync(file, packet.subarray(0, 20));
      if (fault === 'renamed') renameSync(file, file + '.changed');
      if (fault === 'missing') rmSync(file);
      if (fault === 'closed') vault.close();
      if (fault === 'expired') vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 601000);
      try {
        expect(() => vault.restore()).toThrow(
          fault === 'missing'
            ? 'inventory'
            : fault === 'closed'
              ? 'missing'
              : fault === 'expired'
                ? 'expired'
                : 'authentication',
        );
      } finally {
        vi.restoreAllMocks();
      }
      for (const name of ['opened', 'opening']) expect(existsSync(join(dir, name))).toBe(false);
    });
  },
);

it.skipIf(process.platform !== 'linux')(
  'rejects media modified after the backup worker exits without publishing a recovery directory',
  async () => {
    const dir = mkdtempSync('/tmp/windels-sandbox-');
    const phases = [];
    const vault = restartVault(dir, (phase) => phases.push(phase));
    try {
      for (const kind of ['base', 'wal']) {
        const source = join(dir, kind === 'base' ? 'pg' : 'wal');
        mkdirSync(source);
        writeFileSync(join(source, 'record'), 'synthetic backup');
        await vault.encrypt(kind);
        rmSync(source, { recursive: true });
      }
      const path = join(dir, 'sealed-base', 'record');
      const data = readFileSync(path);
      data[12] ^= 1;
      writeFileSync(path, data);
      await expect(vault.restore()).rejects.toThrow();
      expect(phases.at(-1)).toBe('new-worker');
      for (const name of ['opening', 'opened', 'target']) expect(existsSync(join(dir, name))).toBe(false);
    } finally {
      await vault.close();
      rmSync(dir, { recursive: true, force: true });
    }
  },
  30000,
);

function custodyCase(run) {
  const dir = mkdtempSync(join(tmpdir(), 'wmpc-state-'));
  const path = join(dir, 'record');
  const root = randomBytes(32),
    material = randomBytes(72);
  material.writeDoubleBE(Date.now() + 600000);
  const first = {
    generation: 1,
    events: ['seal', 'denied', 'revoked', 'checkpoint'],
    revoked: 'a'.repeat(64),
    spent: null,
  };
  try {
    run({ root, material, path, first });
  } finally {
    root.fill(0);
    material.fill(0);
    rmSync(dir, { recursive: true, force: true });
  }
}
it('encrypts temporary custody records and binds the latest generation to the expected audit', () =>
  custodyCase(({ root, material, path, first }) => {
    const previous = saveRecord(path, root, material, first);
    const packet = readFileSync(path);
    for (const value of [root, material.subarray(8, 40), material.subarray(40), first.revoked, 'checkpoint'])
      expect(packet.includes(value)).toBe(false);
    const second = {
      ...first,
      generation: 2,
      events: [...first.events, 'online', 'revoked-denied', 'open', 'checkpoint'],
      spent: 'b'.repeat(64),
    };
    const expected = saveRecord(path, root, material, second);
    expect(loadRecord(path, root, expected)).toEqual({ state: second, material });
    expect(loadRecord(path, root, { ...expected, generation: 1 })).toBe('stale');
    writeFileSync(path, packet);
    expect(loadRecord(path, root, expected)).toBe('stale');
    expect(loadRecord(path, root, previous)).toEqual({ state: first, material });
  }));
it('rejects invalid audit transitions before replacing the last usable record', () =>
  custodyCase(({ root, material, path, first }) => {
    const expected = saveRecord(path, root, material, first);
    for (const invalid of [
      { generation: 2 },
      { events: first.events.slice(0, -1) },
      { events: [...first.events].reverse() },
      { spent: 'b'.repeat(64) },
      { revoked: null },
      { extra: true },
    ])
      expect(() => saveRecord(path, root, material, { ...first, ...invalid })).toThrow();
    expect(loadRecord(path, root, expected)).toEqual({ state: first, material });
    expect(existsSync(path + '.tmp')).toBe(false);
  }));
it('does not extend the original lifetime or accept an altered authentication tag', () =>
  custodyCase(({ root, material, path, first }) => {
    const expected = saveRecord(path, root, material, first);
    const packet = readFileSync(path);
    packet[packet.length - 1] ^= 1;
    writeFileSync(path, packet);
    expect(loadRecord(path, root, expected)).toBe('authentication');
    material.writeDoubleBE(Date.now() - 1);
    expect(loadRecord(path, root, saveRecord(path, root, material, first))).toBe('expired');
  }));
it.skipIf(process.platform !== 'linux')('requires a private, unlinked, regular custody record', () =>
  custodyCase(({ root, material, path, first }) => {
    const expected = saveRecord(path, root, material, first);
    expect(statSync(path).mode & 0o777).toBe(0o600);
    chmodSync(path, 0o644);
    expect(loadRecord(path, root, expected)).toBe('invalid');
    chmodSync(path, 0o600);
    symlinkSync(path, path + '.link');
    expect(loadRecord(path + '.link', root, expected)).toBe('invalid');
    linkSync(path, path + '.hard');
    expect(loadRecord(path, root, expected)).toBe('invalid');
  }),
);

it('binds a checkpoint retry to its confirmed parent, revocation and observed spend', () =>
  custodyCase(({ root, material, path, first }) => {
    const previous = saveRecord(path, root, material, first);
    const state = {
      ...first,
      generation: 2,
      events: [...first.events, 'online', 'revoked-denied', 'open', 'checkpoint'],
      spent: 'b'.repeat(64),
    };
    const intent = { parent: previous.head, state };
    const pin = digest(JSON.stringify(intent));
    expect(nextState(first, previous, intent, pin)).toEqual(state);
    for (const bad of [
      { ...intent, parent: 'c'.repeat(64) },
      { ...intent, state: { ...state, revoked: 'd'.repeat(64) } },
      { ...intent, state: { ...state, events: state.events.slice(1) } },
      { ...intent, state: { ...state, spent: first.revoked } },
      { ...intent, extra: true },
    ]) {
      expect(() => nextState(first, previous, bad, digest(JSON.stringify(bad)))).toThrow();
    }
    expect(() =>
      nextState(first, previous, { ...intent, state: { ...state, spent: 'e'.repeat(64) } }, pin),
    ).toThrow();
    expect(() => nextState(state, previous, intent, pin)).toThrow();
  }));
it.each(['partial', 'flushed', 'renamed', 'synced'])(
  'does not confuse a %s candidate with the last confirmed record',
  (boundary) =>
    custodyCase(({ root, material, path, first }) => {
      const previous = saveRecord(path, root, material, first);
      const candidate = path + '.next';
      const second = {
        ...first,
        generation: 2,
        events: [...first.events, 'online', 'revoked-denied', 'open', 'checkpoint'],
        spent: 'b'.repeat(64),
      };
      const seen = [];
      expect(() =>
        saveRecord(candidate, root, material, second, (stage) => {
          seen.push(stage);
          if (stage !== boundary) return;
          const tmp = stage === 'partial' || stage === 'flushed';
          expect(loadRecord(tmp ? candidate + '.tmp' : candidate, root, previous)).toBe(
            stage === 'partial' ? 'invalid' : 'stale',
          );
          throw Error('stop writer');
        }),
      ).toThrow('stop writer');
      expect(seen.at(-1)).toBe(boundary);
      expect(loadRecord(path, root, previous)).toEqual({ state: first, material });
      expect(existsSync(candidate + '.tmp')).toBe(false);
      const next = saveRecord(candidate, root, material, second);
      expect(loadRecord(candidate, root, next)).toEqual({ state: second, material });
      expect(loadRecord(path, root, next)).toBe('stale');
    }),
);
it('does not delete a pending write owned by another writer', () =>
  custodyCase(({ root, material, path, first }) => {
    writeFileSync(path + '.tmp', 'pending');
    expect(() => saveRecord(path, root, material, first)).toThrow();
    expect(readFileSync(path + '.tmp', 'utf8')).toBe('pending');
    expect(existsSync(path)).toBe(false);
  }));

const liveChild = () => ({ signalCode: null, exitCode: null, connected: true });
it.each([0, 1])('requires confirmed exit and database stop for owner slot %i', async (slot) => {
  const owner = liveChild(),
    successor = liveChild(),
    gate = promotionFence(owner, slot);
  const claim = { slot: 1 - slot, epoch: 2 },
    verify = vi.fn(async () => true),
    resume = vi.fn();
  expect(gate.takeover(successor, 1 - slot, true)).toBe(false);
  owner.connected = false;
  expect(gate.takeover(successor, 1 - slot, true)).toBe(false);
  owner.signalCode = 'SIGKILL';
  expect(gate.takeover(successor, 1 - slot, false)).toBe(false);
  expect(gate.takeover(successor, slot, true)).toBe(false);
  expect(gate.takeover(successor, 1 - slot, true)).toBe(true);
  expect(await gate.request(liveChild(), claim, verify, resume)).toBe('stale');
  expect(await gate.request(successor, { ...claim, epoch: 1 }, verify, resume)).toBe('stale');
  expect(await Promise.all([1, 2].map(() => gate.request(successor, claim, verify, resume)))).toEqual([
    'promoted',
    'duplicate',
  ]);
  expect(verify).toHaveBeenCalledTimes(1);
  expect(resume).toHaveBeenCalledTimes(1);
});
it.each(['lost', 'mismatch', 'ambiguous'])(
  'closes promotion after %s without a second attempt',
  async (fault) => {
    const proc = liveChild(),
      gate = promotionFence(proc, 0),
      claim = { slot: 0, epoch: 1 };
    const resume = vi.fn(() => {
      throw Error('reply lost');
    });
    const attempt = gate.request(
      proc,
      claim,
      async () => {
        if (fault === 'lost') proc.connected = false;
        return fault !== 'mismatch';
      },
      resume,
    );
    if (fault === 'ambiguous') await expect(attempt).rejects.toThrow('reply lost');
    else expect(await attempt).toBe('unsafe');
    proc.connected = true;
    expect(await gate.request(proc, claim, async () => true, resume)).toBe('duplicate');
    expect(resume).toHaveBeenCalledTimes(fault === 'ambiguous' ? 1 : 0);
    proc.signalCode = 'SIGKILL';
    expect(gate.takeover(liveChild(), 1, true)).toBe(false);
  },
);

function withJournal(run) {
  const dir = mkdtempSync(join(tmpdir(), 'coordinator-')),
    key = randomBytes(32),
    binding = ['checkpoint', 1, 2];
  try {
    run({ dir, key, binding, log: journal(dir, key, binding), file: join(dir, 'decision.log') });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
it.each([0, 1])('recovers durable ownership for first slot %i and never retries intent', (first) =>
  withJournal(({ dir, key, binding, log }) => {
    const claim = { slot: 1 - first, epoch: 2 };
    const recover = () => journal(dir, key, binding).load();
    expect(recover).toThrow();
    log.save(first, 'elected');
    expect(() => log.save(first, 'elected')).toThrow();
    expect(() => log.save(first, 'intent')).toThrow();
    expect(() => log.save(1 - first, 'successor')).toThrow();
    log.save(first, 'successor');
    expect(decision(recover(), { slot: first, epoch: 1 }, 'paused')).toBe('stale');
    expect(decision(recover(), claim, 'writable')).toBe('blocked');
    expect(decision(recover(), claim, 'paused')).toBe('promote');
    log.save(first, 'intent');
    expect(() => log.save(first, 'intent')).toThrow();
    expect(decision(recover(), claim, 'paused')).toBe('blocked');
    expect(decision(recover(), claim, 'unknown')).toBe('blocked');
    expect(decision(recover(), claim, 'writable')).toBe('reconcile');
    log.save(first, 'confirmed');
    expect(decision(recover(), claim, 'writable')).toBe('duplicate');
    expect(decision(recover(), claim, 'paused')).toBe('blocked');
    expect(() => log.save(first, 'successor')).toThrow();
  }),
);
it('rejects a journal from another run, malformed transitions and damaged records', () =>
  withJournal(({ dir, log, binding, key, file }) => {
    for (const step of ['elected', 'successor', 'intent']) log.save(0, step);
    expect(() => journal(dir, key, [...binding, 3]).load()).toThrow();
    expect(() => journal(dir, randomBytes(32), binding).load()).toThrow();
    const valid = readFileSync(file, 'utf8'),
      [a, b, c] = valid.split('\n');
    for (const value of [
      '',
      valid.slice(0, -1),
      valid.replace('"epoch":2', '"epoch":1'),
      `${a}\n${c}\n`,
      `${b}\n${a}\n${c}\n`,
      valid + b + '\n',
    ]) {
      writeFileSync(file, value);
      expect(() => log.load()).toThrow();
      expect(() => log.save(0, 'confirmed')).toThrow();
    }
    writeFileSync(file, valid);
    chmodSync(file, 0o644);
    expect(() => log.load()).toThrow();
  }));

it('witness accepts only a prepared child of the current decision, once', () => {
  const apply = reference(),
    read = () => apply({ op: 'read' });
  let parent = null;
  for (const [i, state] of ['elected', 'successor', 'intent', 'confirmed'].entries()) {
    const next = String(i).repeat(64),
      update = { state, parent, next };
    expect(apply({ op: 'confirm', ...update })).toBe(false);
    expect(apply({ op: 'prepare', ...update, parent: 'f'.repeat(64) })).toBe(false);
    expect(apply({ op: 'prepare', ...update, state: 'other' })).toBe(false);
    if (i) expect(apply({ op: 'prepare', ...update, next: '0'.repeat(64) })).toBe(false);
    expect(apply({ op: 'prepare', ...update })).toBe(true);
    expect(apply({ op: 'prepare', ...update, next: 'e'.repeat(64) })).toBe(false);
    expect(apply({ op: 'confirm', ...update, next: 'e'.repeat(64) })).toBe(false);
    expect(read()).toEqual({ generation: i, tag: parent, pending: next });
    expect(match({ state, tag: next }, read())).toBe('pending');
    expect(apply({ op: 'confirm', ...update })).toBe(true);
    expect(apply({ op: 'confirm', ...update })).toBe(false);
    expect(match({ state, tag: next }, read())).toBe('matched');
    expect(match({ state, tag: parent }, read())).toBe('mismatch');
    parent = next;
  }
  expect(apply({ op: 'prepare', state: 'elected', parent, next: 'f'.repeat(64) })).toBe(false);
  expect(read().generation).toBe(4);
});
it('distinguishes authentic prefixes from the witness head even while confirmation is pending', () =>
  withJournal(({ log }) => {
    const apply = reference(),
      read = () => apply({ op: 'read' }),
      history = [];
    for (const state of ['elected', 'successor', 'intent', 'confirmed']) {
      const { parent, line } = log.plan(0, state);
      const update = { parent, state, next: line.tag };
      expect(apply({ op: 'prepare', ...update })).toBe(true);
      for (const old of history) expect(match(old, read())).toBe('mismatch');
      expect(() => log.save(0, state, 'incorrect')).toThrow();
      log.save(0, state, line.tag);
      const head = log.load();
      expect(match(head, null)).toBe('offline');
      expect(match(head, reference()({ op: 'read' }))).toBe('mismatch');
      expect(match(head, read())).toBe('pending');
      expect(apply({ op: 'confirm', ...update })).toBe(true);
      for (const old of history) expect(match(old, read())).toBe('mismatch');
      history.push(head);
    }
  }));

it('reconstructs pending and confirmed witness state from disk after every write', () =>
  withJournal(({ dir, key }) => {
    const reload = () => witnessStore(dir, key);
    expect(reload).toThrow();
    let store = witnessStore(dir, key, true);
    expect(() => witnessStore(dir, key, true)).toThrow();
    expect(reload).toThrow();
    let parent = null;
    for (const [index, state] of ['elected', 'successor', 'intent', 'confirmed'].entries()) {
      const next = String(index).repeat(64),
        update = { state, parent, next };
      expect(store({ op: 'prepare', ...update })).toBe(true);
      store = reload();
      expect(store({ op: 'read' })).toEqual({ generation: index, tag: parent, pending: next });
      expect(store({ op: 'prepare', ...update })).toBe(false);
      expect(store({ op: 'confirm', ...update, next: 'f'.repeat(64) })).toBe(false);
      expect(store({ op: 'confirm', ...update })).toBe(true);
      store = reload();
      expect(store({ op: 'read' })).toEqual({ generation: index + 1, tag: next, pending: null });
      expect(store({ op: 'confirm', ...update })).toBe(false);
      parent = next;
    }
    expect(() => witnessStore(dir, randomBytes(32))).toThrow();
  }));
it.each(['pending', 'head', 'linked', 'permissive', 'changed', 'missing'])(
  'rejects incomplete or unsafe witness files: %s',
  (fault) =>
    withJournal(({ dir, key }) => {
      const apply = witnessStore(dir, key, true),
        folder = join(dir, 'witness-state'),
        file = join(folder, '1');
      const update = { state: 'elected', parent: null, next: 'b'.repeat(64) };
      expect(apply({ op: 'prepare', ...update })).toBe(true);
      const old = readFileSync(join(folder, 'head'));
      expect(apply({ op: 'confirm', ...update })).toBe(true);
      if (fault === 'pending') writeFileSync(join(folder, 'pending'), 'uncommitted');
      if (fault === 'head') writeFileSync(join(folder, 'head'), old);
      if (fault === 'linked') linkSync(file, join(dir, 'copy'));
      if (fault === 'permissive') chmodSync(file, 0o640);
      if (fault === 'changed') writeFileSync(file, readFileSync(file, 'utf8').replace('prepare', 'confirm'));
      if (fault === 'missing') rmSync(file);
      expect(() => witnessStore(dir, key)).toThrow();
    }),
);
it('does not acknowledge or serve a witness after interrupted head publication', () =>
  withJournal(({ dir, key }) => {
    const apply = witnessStore(dir, key, true),
      folder = join(dir, 'witness-state');
    const event = { state: 'elected', next: 'a'.repeat(64), parent: null };
    expect(apply({ op: 'prepare', ...event })).toBe(true);
    writeFileSync(join(folder, 'pending'), 'orphan');
    expect(() => apply({ op: 'confirm', ...event })).toThrow();
    expect(() => apply({ op: 'read' })).toThrow();
    expect(() => witnessStore(dir, key)).toThrow();
    rmSync(join(folder, 'pending'));
    expect(() => witnessStore(dir, key)).toThrow();
  }));

it('blocks every matching local prefix older than the independent decision', () =>
  withJournal(({ log }) => {
    const anchor = reference(),
      witness = reference(),
      read = (ref) => ref({ op: 'read' }),
      history = [];
    for (const state of ['elected', 'successor', 'intent', 'confirmed']) {
      const { parent, line } = log.plan(0, state),
        update = { state, parent, next: line.tag };
      for (const ref of [anchor, witness]) expect(ref({ op: 'prepare', ...update })).toBe(true);
      log.save(0, state, line.tag);
      const head = log.load(),
        pending = read(witness);
      expect(compareAnchor(head, pending, read(anchor))).toBe('pending');
      expect(witness({ op: 'confirm', ...update })).toBe(true);
      const local = read(witness);
      expect(match(head, local)).toBe('matched');
      expect(compareAnchor(head, local, null)).toBe('anchor-offline');
      expect(compareAnchor(head, local, read(anchor))).toBe('anchor-pending');
      expect(anchor({ op: 'confirm', ...update })).toBe(true);
      expect(compareAnchor(head, pending, read(anchor))).toBe('obsolete');
      expect(compareAnchor(head, local, read(anchor))).toBe('matched');
      for (const [old, ref] of history) {
        expect(match(old, ref)).toBe('matched');
        expect(compareAnchor(old, ref, read(anchor))).toBe('obsolete');
      }
      history.push([head, local]);
    }
  }));
it('requires an exact anchor tag, generation and pending parent without fallback', () => {
  const head = { state: 'successor', tag: 'a'.repeat(64) },
    local = { generation: 2, tag: head.tag, pending: null };
  const pending = { generation: 1, tag: 'b'.repeat(64), pending: head.tag };
  expect(compareAnchor(head, null, local)).toBe('offline');
  expect(compareAnchor(head, local, { ...local, generation: 1 })).toBe('obsolete');
  expect(compareAnchor(head, local, { ...local, tag: 'c'.repeat(64) })).toBe('obsolete');
  expect(compareAnchor(head, pending, { ...pending, tag: 'c'.repeat(64) })).toBe('obsolete');
  expect(compareAnchor(head, local, { ...pending, pending: 'd'.repeat(64) })).toBe('obsolete');
  expect(compareAnchor(head, local, reference()({ op: 'read' }))).toBe('obsolete');
});
