import { expect, it } from 'vitest';
import { reconcile, type AuditRow } from './fixtures/registryAudit.js';
const row = (seq: number, action: string, state: string, role: string, revision = 1): AuditRow => ({
  seq,
  action,
  state,
  role,
  revision,
  recorded_at: new Date(1700000000000 + seq),
  run_id: null,
  profile: null,
  passed_checks: null,
  worker_closed: null,
});
const approved: AuditRow[] = [
  row(1, 'REGISTER', 'DRAFT', 'developer'),
  row(2, 'CONSENT', 'CONSENTED', 'seller'),
  {
    ...row(3, 'ATTEST', 'READY', 'runner'),
    run_id: 'internal',
    profile: 'LOCAL_HTTPS',
    passed_checks: 9,
    worker_closed: true,
  },
  { ...row(4, 'SUBMIT', 'SUBMITTED', 'developer'), run_id: 'internal' },
  { ...row(5, 'APPROVE', 'APPROVED', 'reviewer'), run_id: 'internal' },
];
it('replays a continuous ledger with only redacted audit columns', () => {
  const result = reconcile(approved, 5);
  expect(result).toMatchObject({ state: 'APPROVED', checks: 9, sequence: 5, version: 1, reconciled: true });
  expect(result?.history).toHaveLength(5);
  expect(JSON.stringify(result)).not.toMatch(/internal|run_id|worker_closed/);
});
it('rejects a gap, reordered rows, a rewound head and post-revocation writes', () => {
  expect(reconcile([], 0)).toBeNull();
  expect(reconcile(approved, 4)).toBeNull();
  expect(reconcile(approved.slice(1), 4)).toBeNull();
  expect(reconcile([...approved].reverse(), 5)).toBeNull();
  expect(
    reconcile(
      [...approved, row(6, 'REVOKE', 'REVOKED', 'operator'), row(7, 'REOPEN', 'DRAFT', 'operator', 2)],
      7,
    ),
  ).toBeNull();
});
it('rejects inconsistent actors, evidence, transitions and decision bindings', () => {
  const changes: [number, Partial<AuditRow>][] = [
    [1, { role: 'reviewer' }],
    [2, { revision: 2 }],
    [2, { state: 'READY' }],
    [3, { profile: 'MODELED' }],
    [3, { passed_checks: 8 }],
    [3, { worker_closed: false }],
    [3, { run_id: null }],
    [4, { run_id: 'different' }],
    [5, { role: 'developer' }],
    [5, { run_id: 'different' }],
    [5, { action: 'PROMOTE' }],
    [5, { passed_checks: 9 }],
  ];
  for (const [seq, change] of changes)
    expect(
      reconcile(
        approved.map((r) => (r.seq === seq ? { ...r, ...change } : r)),
        5,
      ),
    ).toBeNull();
});
it('starts a fresh revision on return, withdrawal or reopening', () => {
  for (const [op, role] of [
    ['RETURN', 'reviewer'],
    ['WITHDRAW', 'developer'],
  ])
    expect(reconcile([...approved.slice(0, 4), row(5, op, 'DRAFT', role, 2)], 5)).toMatchObject({
      checks: 0,
      version: 2,
      state: 'DRAFT',
    });
  expect(
    reconcile(
      [...approved, row(6, 'SUSPEND', 'SUSPENDED', 'operator'), row(7, 'REOPEN', 'DRAFT', 'operator', 2)],
      7,
    ),
  ).toMatchObject({ checks: 0, version: 2, state: 'DRAFT' });
});
