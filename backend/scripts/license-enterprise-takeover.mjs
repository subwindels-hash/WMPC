import { rollbackTrial } from './license-enterprise-rollback.mjs';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { child } from './license-enterprise-restart.mjs';
function check(ok) {
  if (!ok) throw Error('Coordinator rehearsal failed');
}
export async function takeover({
  dir,
  targets,
  tenants,
  pin,
  workers,
  first,
  claims,
  phase,
  fence,
  verify,
  inventory,
}) {
  const second = 1 - first,
    owner = workers[first],
    next = workers[second];
  const config = {
    ...inventory,
    targets,
    tenants,
    pin,
    pids: workers.map((w) => w.proc.pid),
    key: randomBytes(32),
  };
  let worker;
  const launch = async (expected, coldStart = false) => {
    worker = child('coordinator', dir);
    check((await worker.ask({ ...config, coldStart, recover: expected !== 'online' })) === expected);
  };
  const request = (claim) => worker.ask({ action: 'request', claim });
  async function interrupt(action, claim) {
    const lost = await worker.ask({ action, claim }).then(
      () => false,
      () => true,
    );
    check(lost && worker.proc.signalCode === 'SIGKILL' && (await worker.ended).signal === 'SIGKILL');
  }
  const trial = inventory.rollback
    ? rollbackTrial({
        dir,
        config,
        launch,
        interrupt,
        phase,
        stop: () => worker.stop(),
        ask: (action, claim) => worker.ask({ action, claim }),
      })
    : null;
  try {
    await trial?.start();
    phase('coordinator-election');
    await launch('online');
    check((await worker.ask({ action: 'init', claim: claims[first] })) === 'elected');
    check((await request(claims[second])) === 'stale');
    const attempt = { action: 'takeover', claim: { slot: second, epoch: 2 } };
    check((await worker.ask(attempt)) === 'blocked');
    const began = performance.now();
    await owner.stop();
    check((await owner.ended).signal === 'SIGKILL');
    check((await worker.ask(attempt)) === 'blocked');
    check(await verify(targets[first]));
    await fence(targets[first]);
    phase('coordinator-takeover');
    const fresh = await next.ask(2);
    check(fresh.slot === second && fresh.epoch === 2);
    await interrupt('takeover', fresh);
    await trial?.replace?.(fresh, 'successor');
    if (trial) await trial.reconcile(fresh, 'successor', 2);
    else await launch('successor');
    check((await request(claims[first])) === 'stale');
    check((await request({ slot: second, epoch: 1 })) === 'stale');
    check((await worker.ask(attempt)) === 'blocked');
    const takeoverMs = Math.ceil(performance.now() - began);
    phase('coordinator-ack');
    await interrupt('request', fresh);
    await trial?.replace?.(fresh, 'intent');
    await launch('intent');
    check((await request(claims[first])) === 'stale');
    if (trial) {
      await interrupt('request', fresh);
      await trial.replace?.(fresh, 'confirmed');
      await trial.reconcile(fresh, 'confirmed', 4);
    } else check((await request(fresh)) === 'reconcile');
    check((await request(fresh)) === 'duplicate');
    const counts = targets.map(
      (t) =>
        readFileSync(`${t.path}.log`, 'utf8').split('statement: SELECT pg_wal_replay_resume()').length - 1,
    );
    check(counts[first] === 0 && counts[second] === 1);
    return {
      winner: targets[second],
      metrics: {
        supervisors: 2,
        pausedTargets: 2,
        firstOwners: 1,
        finalEpoch: 2,
        takeoverMs,
        liveTakeoverRejected: true,
        ownerTerminated: true,
        losingTargetStopped: true,
        staleRejected: true,
        duplicateRejectedAtGate: true,
        revocationsChecked: true,
        coordinatorLosses: inventory.anchor ? 5 : trial ? 3 : 2,
        ...(await trial?.evidence()),
        ownershipRecovered: true,
        staleAfterRestartRejected: true,
        ackReconciled: true,
        decisionPersisted: true,
        resumeStatements: counts[second],
      },
    };
  } finally {
    await Promise.all([worker?.stop(), trial?.close()]);
  }
}
