import { expect, it } from 'vitest';
import { states, transition, type Facts, type Action, type State } from './fixtures/applicationGovernance.js';
const person = (id: number) => ({ tenant: 1, id, active: true });
const actor = (id: number, role: Facts['actor']['role'], ...permissions: string[]) => ({
  ...person(id),
  role,
  permissions,
  stepUp: true,
});
const dev = actor(1, 'DEVELOPER', 'manage_application');
const vendor = actor(2, 'VENDOR', 'link_application');
const worker = actor(3, 'RUNNER', 'attest_application');
const reviewer = actor(4, 'ADMIN', 'read', 'review_application');
const operator = actor(5, 'ADMIN', 'read', 'suspend_application');
function facts(state: State = 'SUBMITTED', user = reviewer): Facts {
  return {
    app: {
      tenant: 1,
      id: 'app-1',
      seq: 7,
      revision: 2,
      state,
      environment: 'SANDBOX',
      digest: 'revision-2',
      product: 10,
      seller: 2,
    },
    expectedSeq: 7,
    actor: { ...user },
    holder: { kind: 'personal', user: person(1) },
    product: { tenant: 1, id: 10, seller: person(2), eligible: true },
    conflicts: [1, 6],
    consent: { digest: 'revision-2', valid: true },
    evidence: {
      digest: 'revision-2',
      source: 'CONTROLLED_RUNNER',
      run: 'run-1',
      passed: true,
      reset: true,
      finished: 90,
      expires: 110,
    },
    submission: { digest: 'revision-2', run: 'run-1' },
    approval: state === 'APPROVED' ? { digest: 'revision-2', run: 'run-1', reviewer: 4, valid: true } : null,
    sandboxEnabled: true,
    now: 100,
  };
}
const transitions: [State, Action, typeof dev, State][] = [
  ['DRAFT', 'CONSENT', vendor, 'CONSENTED'],
  ['CONSENTED', 'ATTEST', worker, 'READY'],
  ['READY', 'SUBMIT', dev, 'SUBMITTED'],
  ['SUBMITTED', 'APPROVE', reviewer, 'APPROVED'],
  ['APPROVED', 'CHECK', dev, 'APPROVED'],
  ['SUBMITTED', 'RETURN', reviewer, 'DRAFT'],
  ['SUBMITTED', 'WITHDRAW', dev, 'DRAFT'],
  ['APPROVED', 'EDIT', dev, 'DRAFT'],
  ['APPROVED', 'SUSPEND', operator, 'SUSPENDED'],
  ['SUSPENDED', 'REOPEN', operator, 'DRAFT'],
  ['SUSPENDED', 'REVOKE', vendor, 'REVOKED'],
];
it.each(transitions)(
  '%s → %s requires current, same-tenant authority and exact sequence',
  (state, op, user, next) => {
    const f = facts(state, user);
    expect(transition(f, op)).toBe(next);
    for (const change of [
      { tenant: null },
      { tenant: 2 },
      { active: false },
      { stepUp: false },
      { permissions: [] },
      { role: 'SUPER_ADMIN' as const },
    ])
      expect(transition({ ...f, actor: { ...user, ...change } }, op)).toBeNull();
    expect(transition({ ...f, expectedSeq: 6 }, op)).toBeNull();
  },
);
it('only the active owner member acts for a same-tenant organization', () => {
  const f = facts('READY', dev);
  const org = {
    kind: 'organization' as const,
    tenant: 1,
    member: person(1),
    role: 'OWNER' as const,
    active: true,
  };
  expect(transition({ ...f, holder: org }, 'SUBMIT')).toBe('SUBMITTED');
  for (const change of [
    { tenant: null },
    { tenant: 2 },
    { active: false },
    { member: person(7) },
    { member: { ...person(1), active: false } },
    { role: 'ADMIN' as const },
    { role: 'MEMBER' as const },
  ])
    expect(transition({ ...f, holder: { ...org, ...change } }, 'SUBMIT')).toBeNull();
});
it('rejects seller substitution, inactive products and conflicting signers', () => {
  const f = facts('DRAFT', vendor);
  for (const change of [
    { tenant: null },
    { tenant: 3 },
    { seller: person(9) },
    { seller: { ...person(2), tenant: 2 } },
    { id: 11 },
    { eligible: false },
  ])
    expect(transition({ ...f, product: { ...f.product, ...change } }, 'CONSENT')).toBeNull();
  expect(transition({ ...f, conflicts: [2] }, 'CONSENT')).toBeNull();
  for (const id of [1, 2, 6])
    expect(transition(facts('SUBMITTED', { ...reviewer, id }), 'APPROVE')).toBeNull();
  expect(transition(facts('SUBMITTED', operator), 'APPROVE')).toBeNull();
  expect(transition(facts('APPROVED', reviewer), 'SUSPEND')).toBeNull();
});
it('rechecks scoped consent, product and controlled evidence at every positive gate', () => {
  for (const [state, action, user] of transitions.slice(1, 5)) {
    const f = facts(state, user);
    expect(transition({ ...f, sandboxEnabled: false }, action)).toBeNull();
    for (const change of [
      { digest: 'old' },
      { source: 'LOCAL_REPORT' as const },
      { reset: false },
      { passed: false },
      { run: '' },
      { finished: 101 },
      { expires: 100 },
    ])
      expect(transition({ ...f, evidence: { ...f.evidence!, ...change } }, action)).toBeNull();
    for (const consent of [null, { digest: 'old', valid: true }, { digest: 'revision-2', valid: false }])
      expect(transition({ ...f, consent }, action)).toBeNull();
    expect(transition({ ...f, product: { ...f.product, eligible: false } }, action)).toBeNull();
  }
  for (const submission of [null, { digest: 'revision-2', run: 'other' }, { digest: 'old', run: 'run-1' }])
    expect(transition({ ...facts(), submission }, 'APPROVE')).toBeNull();
});
it('ignores stale approval when evidence, authority or reviewer independence changes', () => {
  const f = facts('APPROVED', dev);
  for (const change of [
    { valid: false },
    { digest: 'old' },
    { run: 'old' },
    { reviewer: 2 },
    { reviewer: 6 },
  ])
    expect(transition({ ...f, approval: { ...f.approval!, ...change } }, 'CHECK')).toBeNull();
  expect(transition({ ...f, approval: null }, 'CHECK')).toBeNull();
  expect(transition(facts('CONSENTED', { ...worker, id: 1 }), 'ATTEST')).toBeNull();
});
it('preserves stop paths after evidence loss; reopening never restores approval', () => {
  const f = { ...facts('APPROVED', operator), sandboxEnabled: false, consent: null, evidence: null };
  expect(transition(f, 'SUSPEND')).toBe('SUSPENDED');
  expect(transition(f, 'REVOKE')).toBe('REVOKED');
  expect(transition(facts('SUSPENDED', dev), 'EDIT')).toBeNull();
  expect(transition(facts('SUBMITTED', dev), 'EDIT')).toBeNull();
});
it('has no promotion, production or post-revocation path for any modeled actor', () => {
  const actions: Action[] = [...transitions.map((t) => t[1]), 'PROMOTE'];
  for (const state of states)
    for (const u of [dev, vendor, worker, reviewer, operator]) {
      const f = facts(state, u);
      expect(transition(f, 'PROMOTE')).toBeNull();
      for (const action of actions) {
        expect(transition({ ...f, app: { ...f.app, environment: 'PRODUCTION' } }, action)).toBeNull();
        expect(transition(facts('REVOKED', u), action)).toBeNull();
      }
    }
});
