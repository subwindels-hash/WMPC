import { z } from 'zod';
import { verifyFeatureFreeze } from '../../../scripts/verify-feature-freeze.mjs';
import { readSnapshot, fingerprint } from './store.mjs';
import { schemas } from './evidence.mjs';

const day = 86400000;
const envelope = z.strictObject({
  profile: z.literal('licensing-inputs-v1'),
  source: z.string().regex(/^[a-f0-9]{64}$/),
  startedAt: z.iso.datetime(),
  results: z.strictObject(
    Object.fromEntries(Object.keys(schemas).map((key) => [key, z.unknown().optional()])),
  ),
});
const gates = {
  baseline: [
    'Migration contract',
    'Database',
    'Compare the offline schema and migration history with the saved contract.',
  ],
  sdk: [
    'SDK conformance',
    'SDK team',
    'Check all five source clients, protocol vectors, HTTPS lifecycle and cleanup.',
  ],
  enterprise: [
    'Enterprise database restore',
    'Finance & identity',
    'Restore the stopped database, reconcile orders and verify delegated access.',
  ],
  pitr: [
    'Enterprise point-in-time recovery',
    'Database & finance',
    'Replay archived WAL to the verified point, retry from backup and check the revoked role.',
  ],
  integrity: [
    'Enterprise backup integrity',
    'Database & operations',
    'Reject incomplete or damaged media and verify the spare before promotion.',
  ],
  encrypted: [
    'Encrypted enterprise recovery',
    'Database & security',
    'Authenticate the encrypted base and archived WAL across key rotation. Reject missing, incorrect and expired keys.',
  ],
  restart: [
    'Recovery after worker loss',
    'Database & security',
    'Require an independent key service, fresh authorization and verified recovery after the writer exits.',
  ],
  custody: [
    'Key-service recovery',
    'Database & security',
    'Restart the key service from protected checkpoints and verify the audit trail and prior grant refusals.',
  ],
  crash: [
    'Checkpoint crash recovery',
    'Database & security',
    'Interrupt the second checkpoint at four write boundaries. Reject unconfirmed files and retry without restoring revoked permissions.',
  ],
  race: [
    'Concurrent recovery',
    'Database & security',
    'Race two supervisors, stop the first owner and its database, then reject stale and duplicate promotion requests.',
  ],
  coordinator: [
    'Recovery coordinator loss',
    'Database & security',
    'Restart from recorded ownership, then reconcile a lost promotion acknowledgment against the writable database.',
  ],
  rollback: [
    'Journal rollback protection',
    'Database & security',
    'Compare the recovery journal with a separate witness. Refuse older decisions and verify interrupted confirmations before proceeding.',
  ],
  dual: [
    'Durable witness recovery',
    'Database & security',
    'Stop both processes, authenticate the witness history and compare it with the coordinator journal before continuing.',
  ],
  anchor: [
    'Coordinated rollback protection',
    'Database & security',
    'Restore matching old copies of the journal and witness. Require a separate reference before accepting either record.',
  ],
  cold: [
    'Cold-start recovery',
    'Database & security',
    'Stop and reconstruct the coordinator, witness and independent anchor. Require explicit live verification before requests.',
  ],
  governance: [
    'Application governance',
    'Identity & trust',
    'Rehearse tenant isolation, seller consent, reviewer independence and decision races.',
  ],
  recovery: [
    'Registry recovery',
    'Database',
    'Check writer restarts, restore integrity, expired evidence and authority loss.',
  ],
  disaster: [
    'Cold recovery',
    'Operations',
    'Rebuild a second database and compare parent records and late revocations.',
  ],
  continuity: [
    'Streaming failover',
    'Operations',
    'Refuse a stale standby, fence the old writer and verify read-only rejoin.',
  ],
};
const describe = {
  baseline: (r) => `${r.migrations} migrations match the offline contract.`,
  sdk: (r) => `${r.matrix.length} source clients passed protocol, HTTPS and cleanup checks.`,
  enterprise: ({ enterprise: r }) =>
    `${r.agreements} agreements, ${r.reservations} reservations and ${r.orders} orders reconciled across ${r.tenants} tenants. Cold backup ${r.backupMs} ms; recovery and checks ${r.recoveryMs} ms. Missing debit and duplicate credit detected.`,
  pitr: ({ pitr: r }) =>
    `Recovered the handover, refund and billing revocation after an interrupted replay. ${r.debits} debits matched ${r.orders} orders. Gap to target: ${r.gapBytes} bytes. Recovery including retry: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms. Later marker excluded.`,
  integrity: ({ integrity: r }) =>
    `Rejected a missing WAL segment, a corrupted base, an early recovery point and a mismatched checkpoint. Only the verified spare was promoted. Recovery including fault checks: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  encrypted: ({ encrypted: r }) =>
    `${r.cipher} recovery used ${r.versions} temporary key versions. Missing, incorrect and expired keys and altered files were rejected. Recovery including checks: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  restart: ({ restart: r }) =>
    `The backup writer exited. The key service rejected invalid, revoked and spent grants. Recovery stopped during an outage and discarded an interrupted restore. A new worker recovered the database in ${r.recoveryMs} ms including fault checks.`,
  custody: ({ custody: r }) =>
    `After ${r.serviceRestarts} key-service restarts, revoked and spent grants remained blocked. Missing, incomplete, corrupted or stale records and invalid wrapping keys were rejected. ${r.events.length} audit events matched. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  crash: ({ crash: r }) =>
    `The confirmed checkpoint survived ${r.interruptions.length} interrupted writes. The retry preserved grant refusals and matched ${r.events.length} audit events. ${r.debits} debits matched ${r.orders} orders. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  race: ({ race: r }) =>
    `${r.supervisors} supervisors competed. Takeover took ${r.takeoverMs} ms. One database was promoted. Billing access stayed revoked and ${r.debits} debits matched ${r.orders} orders. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  coordinator: ({ coordinator: r }) =>
    `After ${r.coordinatorLosses} coordinator losses, PostgreSQL logged one resume statement. The replacement confirmed the promotion without repeating it. Billing access stayed revoked and ${r.debits} debits matched ${r.orders} orders. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  rollback: ({ rollback: r }) =>
    `The witness confirmed ${r.witnessGeneration} decisions. The coordinator rejected ${r.refused.length} unsafe cases and recovered ${r.interruptions.length} interrupted confirmations. PostgreSQL logged one resume statement. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  dual: ({ dual: r }) =>
    `The coordinator and witness restarted together ${r.dualRestarts.length} times. Recovery rejected ${r.witnessRefusals.length} witness faults and promoted one database. ${r.debits} debits matched ${r.orders} orders. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  anchor: ({ anchor: r }) =>
    `The anchor rejected ${r.pairedRejected.length} matching but outdated pairs. Recovery completed ${r.anchorInterruptions.length} interrupted confirmations and promoted one database. ${r.debits} debits matched ${r.orders} orders. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  cold: ({ cold: r }) =>
    `${r.coldRestarts.length} confirmed and ${r.coldPendingRestarts.length} pending cold restarts completed. ${r.coldFaults.length} unsafe records were rejected. PostgreSQL logged one resume statement. ${r.debits} debits matched ${r.orders} orders. Recovery: ${r.recoveryMs} of ${r.recoveryBudgetMs} ms.`,
  governance: () =>
    'Tenant isolation, reviewer decisions and concurrent updates passed in disposable PostgreSQL.',
  recovery: (r) =>
    `${r.recovery.events} events restored across ${r.recovery.applications} applications. Both restart checks passed.`,
  disaster: (r) =>
    `${r.disaster.recoveredEvents} events recovered across two clusters in ${r.disaster.recoveryMs} ms. No checkpointed events missing.`,
  continuity: (r) =>
    `${r.continuity.interruptionMs} ms to resume writes. All ${r.continuity.committedEvents} expected events reconciled.`,
};
const approvals = [
  [
    'architecture',
    'Persistent registry design',
    'Architecture & database',
    'Approve the holder model, parent indexes, lock budget and migration plan before authoring a migration.',
  ],
  [
    'authority',
    'Identity and evidence policy',
    'Identity, trust & privacy',
    'Agree who may consent, review and revoke. Define evidence expiry, audit retention and erasure.',
  ],
  [
    'packages',
    'Native packages and hosted CI',
    'SDK & release engineering',
    'Resolve CI billing, run native toolchains including .NET 8, verify installed packages and attest the exact build.',
  ],
  [
    'operations',
    'Off-host recovery',
    'Operations',
    'Approve recovery targets and verify independent backups, fencing and routing under load.',
  ],
  [
    'release',
    'Deployment authorization',
    'Release owner',
    'Record the reviewed revision, staging acceptance, rollback rehearsal and explicit production decision.',
  ],
];
const rollout = [
  'Resolve all failed checks. Obtain written decisions for each freeze wave and each required owner review against the exact candidate.',
  'Repeat native builds and tests in hosted CI. Verify package provenance, migration compatibility and backup restoration before staging.',
  'With staging approval, rehearse a limited rollout and rollback. Compare ledger heads, revocations, billing and webhook outcomes. Agree stop thresholds and name the on-call owner.',
  'Require a separate production decision and a verified rollback target before enabling any approved cohort. Keep all other enrollment and external actions disabled.',
];
const rollback = [
  'Stop expansion and new enrollment on authorization drift, duplicate charges, missing revocations or unresolved ledger differences. Preserve suspension and revocation access.',
  'Fence conflicting writers and pause affected dispatch. Preserve receipts, logs and the latest trusted checkpoint for reconciliation.',
  'Return traffic only to a compatible, previously verified build. Do not delete applied migrations or restore stale approvals. Replay later revocations before reopening access.',
  'Recheck tenant boundaries, effective permissions, payments and delivery receipts. Obtain incident-owner sign-off before resuming.',
];
const reasons = {
  missing: 'No local evidence yet.',
  stale: 'Evidence is at least 24 hours old.',
  changed: 'Tested source files have changed.',
  invalid: 'Evidence is invalid or unavailable.',
  failed: 'The check failed or returned incomplete evidence.',
};
const surfaces = {
  prismaModels: 'Models',
  prismaEnums: 'Enums',
  backendServices: 'Services',
  backendRoutes: 'Routes',
  openApiPaths: 'API paths',
  openApiOperations: 'Operations',
  frontendPages: 'Pages',
};
function freezeGate(freeze) {
  const differences = [];
  for (const failure of freeze?.failures ?? []) {
    const match = /^(\w+): measured (\d+) [<>] frozen (?:ceiling|baseline) (\d+) /.exec(failure);
    if (match && Object.hasOwn(surfaces, match[1]))
      differences.push({ name: surfaces[match[1]], measured: Number(match[2]), allowed: Number(match[3]) });
  }
  const ok = freeze?.ok === true && freeze.failures?.length === 0;
  return {
    id: 'freeze',
    group: 'control',
    title: 'Feature freeze',
    owner: 'Product & engineering',
    status: ok ? 'pass' : 'fail',
    detail: ok
      ? 'Working tree matches the approved surface.'
      : differences.length
        ? 'Review the scope differences against FF-2026-12-13-licensing. No exception is implied.'
        : 'Unable to verify the current freeze baseline.',
    differences,
  };
}
export function assess(input, source, freeze, now = Date.now()) {
  const parsed = envelope.safeParse(input),
    data = parsed.data;
  const start = Date.parse(data?.startedAt);
  const reason =
    input === undefined
      ? 'missing'
      : !data || !source || start > now
        ? 'invalid'
        : data.source !== source
          ? 'changed'
          : now - start >= day
            ? 'stale'
            : null;
  const evidence = {};
  const checks = Object.entries(gates).map(([id, [title, owner, scope]]) => {
    const raw = data?.results[id];
    const result = schemas[id].safeParse(raw);
    const error = reason ?? (raw === undefined ? 'missing' : !result.success ? 'failed' : null);
    const sdkTime = id === 'sdk' && result.success ? Date.parse(result.data.startedAt) : start;
    const issue = error ?? (sdkTime < start || sdkTime > now ? 'invalid' : null);
    if (!issue) evidence[id] = result.data;
    return {
      id,
      group: 'local',
      title,
      owner,
      status: !issue ? 'pass' : ['invalid', 'failed'].includes(issue) ? 'fail' : 'pending',
      detail: issue ? `${reasons[issue]} ${scope}` : describe[id](result.data),
    };
  });
  const localPass = checks.every((c) => c.status === 'pass');
  checks.push(freezeGate(freeze));
  for (const [id, title, owner, detail] of approvals)
    checks.push({ id, group: 'control', title, owner, status: 'pending', detail });
  const counts = Object.fromEntries(
    ['pass', 'fail', 'pending'].map((s) => [s, checks.filter((c) => c.status === s).length]),
  );
  return {
    profile: 'licensing-release-review-v1',
    environment: 'SANDBOX',
    decision: 'BLOCKED',
    productionAuthorized: false,
    localPass,
    assessedAt: new Date(now).toISOString(),
    collectedAt: data?.startedAt ?? null,
    sourceFingerprint: data?.source ?? null,
    counts,
    checks,
    evidence,
    rollout,
    rollback,
    limits:
      'Unsigned local evidence only. No production permissions, package certification or deployment approval.',
  };
}
export function releaseReview() {
  let source, freeze;
  try {
    source = fingerprint();
  } catch {
    /* Missing inputs cannot pass. */
  }
  try {
    freeze = verifyFeatureFreeze();
  } catch {
    /* Freeze errors block release. */
  }
  return assess(readSnapshot(), source, freeze);
}

export function executive(r) {
  const lines = [
    '# Windels licensing · Release review',
    '',
    '**Decision: BLOCKED — production is not authorized.**',
    '',
    `Assessed ${r.assessedAt} · ${r.environment}`,
    `Evidence collection: ${r.collectedAt ?? 'not available'}`,
    '',
    `${r.counts.pass} passed · ${r.counts.fail} failed · ${r.counts.pending} pending. ${r.limits}`,
  ];
  for (const [status, title] of [
    ['fail', 'Blocking checks'],
    ['pending', 'Outstanding decisions and evidence'],
    ['pass', 'Verified checks'],
  ]) {
    const rows = r.checks.filter((c) => c.status === status);
    if (!rows.length) continue;
    lines.push('', `## ${title}`, '');
    for (const c of rows) {
      lines.push(`- **${c.title}** (${c.owner}): ${c.detail}`);
      for (const d of c.differences ?? [])
        lines.push(`  - ${d.name}: ${d.measured} measured, ${d.allowed} approved.`);
    }
  }
  for (const [title, steps] of [
    ['Deployment prerequisites', r.rollout],
    ['Rollback checklist', r.rollback],
  ])
    lines.push('', `## ${title}`, '', ...steps.map((step) => `- [ ] ${step}`));
  lines.push(
    '',
    'The recovery drills used disposable, same-host databases. Their timings are observations, not service guarantees. Review the technical JSON for the evidence and source fingerprint.',
    '',
  );
  return lines.join('\n');
}
