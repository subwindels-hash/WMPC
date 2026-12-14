import { room } from '../scripts/license-dashboard/registry-room.mjs';
import { expect, it, vi } from 'vitest';
import { registry } from '../scripts/license-dashboard/applications.mjs';
const complete = {
  language: 'java',
  product: 'ledger',
  days: 10,
  passed: ['setup', 'activate', 'expire', 'renew', 'coverage', 'updates', 'download', 'release', 'recover'],
  next: null,
  failed: null,
};
function setup() {
  const store = registry();
  const book = () => store.get('owner');
  const app = () => book().apps[0];
  const execute = (cmd) => store.execute('owner', book()?.revision ?? null, cmd, true);
  const reviewer = (cmd) => store.execute('reviewer', null, cmd, true);
  expect(execute('register demo java ledger 10')).toEqual({});
  return { store, book, app, execute, reviewer };
}
it('bounds registration and rejects unknown products, SDKs, stale edits and production commands', () => {
  const { store, book, execute } = setup();
  for (const input of [
    'register extra java live 10',
    'register extra java ledger 400',
    'register extra ruby atlas 10',
    'register demo\n php atlas 10',
    'promote 1',
    'submit 1 pass',
    'approve 1',
    'register <script> java atlas 10',
  ])
    expect(execute(input).error).toBe('INVALID_COMMAND');
  expect(execute('register demo php atlas 10').error).toBe('DUPLICATE');
  expect(execute('submit 1').error).toBe('INVALID_TRANSITION');
  expect(store.execute('owner', book().revision, 'run 1', false).error).toBe('CAPACITY');
  const old = book().revision;
  for (let id = 2; id <= 5; id++) expect(execute(`register test-${id} php atlas 10`)).toEqual({});
  expect(execute('register excess python studio 30').error).toBe('REGISTRY_LIMIT');
  expect(store.execute('owner', old, 'archive 1', true).error).toBe('STALE');
  expect(store.get('reviewer')).toBeUndefined();
});
it('rejects incomplete, failed, mismatched and unverified runs even after an earlier pass', () => {
  const { app, execute } = setup();
  for (const [guide, clean, ended] of [
    [complete, false, true],
    [complete, true, false],
    [null, true, true],
    [{ ...complete, failed: 'activate' }, true, true],
    [{ ...complete, language: 'php' }, true, true],
    [{ ...complete, product: 'atlas' }, true, true],
    [{ ...complete, days: 30 }, true, true],
    [{ ...complete, passed: Array(9).fill('recover') }, true, true],
  ]) {
    execute('run 1').run.finish(complete, true, true);
    expect(app().status).toBe('Ready');
    const { run } = execute('run 1');
    expect(run.command).toBe('guide java ledger 10');
    expect(execute('configure 1 demo java studio 7').error).toBe('INVALID_TRANSITION');
    run.finish(guide, clean, ended);
    expect(app().evidence).toBeUndefined();
    expect(execute('submit 1').error).toBe('INVALID_TRANSITION');
  }
  expect(app().history).toHaveLength(20);
});
it('limits review to the exact submitted version and consumes decisions once', () => {
  const { app, execute, reviewer } = setup();
  execute('run 1').run.finish(complete, true, true);
  execute('submit 1');
  const old = app().code;
  expect(execute('configure 1 demo php studio 7').error).toBe('INVALID_TRANSITION');
  expect(execute('approve ' + old).error).toBe('REVIEW_UNAVAILABLE');
  execute('withdraw 1');
  execute('submit 1');
  expect(reviewer('approve ' + old).error).toBe('REVIEW_UNAVAILABLE');
  const code = app().code;
  expect(reviewer('inspect ' + code).review).toEqual({
    name: 'demo',
    product: 'ledger',
    days: 10,
    version: 1,
    language: 'java',
    evidence: { version: 1, checks: 9, reset: true, time: expect.any(Number) },
  });
  expect(reviewer('changes ' + code)).toEqual({});
  expect(reviewer('approve ' + code).error).toBe('REVIEW_UNAVAILABLE');
  expect(execute('submit 1').error).toBe('INVALID_TRANSITION');
  execute('run 1').run.finish(complete, true, true);
  execute('submit 1');
  expect(reviewer('approve ' + app().code).error).toBe('REVIEW_UNAVAILABLE');
  reviewer('inspect ' + app().code);
  reviewer('approve ' + app().code);
  expect(app().status).toBe('Sandbox approved');
  expect(execute('configure 1 demo php studio 7')).toEqual({});
  expect(app()).toMatchObject({ version: 2, status: 'Draft' });
  expect(app().evidence).toBeUndefined();
  expect(execute('archive 1')).toEqual({});
  expect(execute('run 1').error).toBe('INVALID_TRANSITION');
});
it('expires records and open submissions on the original fixed deadline', () => {
  vi.useFakeTimers();
  try {
    const { book, app, execute, reviewer } = setup();
    execute('run 1').run.finish(complete, true, true);
    execute('submit 1');
    const code = app().code;
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(book()).toBeUndefined();
    expect(reviewer('inspect ' + code).error).toBe('REVIEW_UNAVAILABLE');
  } finally {
    vi.useRealTimers();
  }
});

it('assigns registry roles once and never shares invitations with guests', () => {
  const lab = room('host');
  const { seller, reviewer, operator } = lab.project('host').invitations;
  expect(lab.join('host', seller)).toBe(false);
  expect(lab.join('one', seller)).toBe(true);
  expect(lab.join('two', seller)).toBe(false);
  expect(lab.join('one', reviewer)).toBe(false);
  expect(lab.join('two', reviewer)).toBe(true);
  expect(lab.join('three', operator)).toBe(true);
  for (const who of ['one', 'two', 'three']) expect(lab.project(who).invitations).toBeUndefined();
  for (const [who, action] of [
    ['host', 'test'],
    ['host', 'submit'],
    ['one', 'consent'],
    ['two', 'approve'],
    ['three', 'revoke'],
  ]) {
    for (const handle of ['host', 'one', 'two', 'three', 'unknown'])
      expect(lab.permits(handle, 'ledger ' + action)).toBe(handle === who);
  }
  expect(lab.leave('host')).toBe(false);
  expect(lab.leave('one')).toBe(true);
  expect(lab.permits('one', 'ledger consent')).toBe(false);
  expect(lab.accepts(seller)).toBe(false);
  expect(lab.accepts(lab.project('host').invitations.seller)).toBe(true);
});
