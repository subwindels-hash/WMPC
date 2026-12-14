import { takeover } from './license-enterprise-takeover.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { child } from './license-enterprise-restart.mjs';
function check(ok) {
  if (!ok) throw Error('Recovery election failed');
}
// This is a local, single-arbiter fence. Bind the sender to its actual child
// handle, not just a supplied epoch. Never retry an ambiguous promotion.
export function promotionFence(owner, slot) {
  let epoch = 1,
    state = 'ready';
  const alive = (proc) => proc.exitCode === null && proc.signalCode === null && proc.connected;
  function takeover(successor, other, stopped) {
    if (
      state !== 'ready' ||
      epoch !== 1 ||
      owner.signalCode !== 'SIGKILL' ||
      stopped !== true ||
      other !== 1 - slot ||
      successor === owner ||
      !alive(successor)
    )
      return false;
    owner = successor;
    slot = other;
    epoch++;
    return true;
  }
  async function request(sender, claim, verify, resume) {
    const valid = () => sender === owner && alive(sender) && claim?.epoch === epoch && claim.slot === slot;
    if (!valid()) return 'stale';
    if (state !== 'ready') return 'duplicate';
    state = 'checking';
    try {
      if ((await verify()) !== true || !valid()) return 'unsafe';
      state = 'committed';
      await resume();
      return 'promoted';
    } finally {
      state = 'closed';
    }
  }
  return { takeover, request };
}
export async function compete({ dir, targets, tenants, pin, phase, verify, fence, resume, inventory }) {
  const workers = [];
  try {
    for (let i = 0; i < targets.length; i++) workers.push(child('supervisor', dir));
    check(workers.length === 2 && workers[0].proc.pid !== workers[1].proc.pid);
    phase('rival-checkpoints');
    const ready = await Promise.all(
      workers.map((worker, slot) => worker.ask({ slot, url: targets[slot].url, tenants, pin })),
    );
    check(ready.every((value) => value === 'verified'));
    phase('election');
    // Barrier: neither process can try the exclusive create until both have
    // independently checked the recovered ledger and revocation history.
    const claims = await Promise.all(workers.map((worker) => worker.ask(1)));
    const first = claims.findIndex((c) => c.epoch === 1),
      second = 1 - first;
    const matches = (claim, slot, epoch) =>
      claim.slot === slot &&
      claim.epoch === epoch &&
      readFileSync(`${dir}/owner-${epoch}`, 'utf8') === JSON.stringify(claim);
    check(
      first >= 0 &&
        matches(claims[first], first, 1) &&
        claims[second].epoch === 0 &&
        claims[second].slot === second,
    );
    if (inventory)
      return await takeover({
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
      });
    const owner = workers[first],
      next = workers[second];
    const gate = promotionFence(owner.proc, first);
    const never = () => {
      throw Error('Unexpected promotion request');
    };
    check((await gate.request(next.proc, claims[second], never, never)) === 'stale');
    check(!gate.takeover(next.proc, second, true));
    check((await next.ask(1)).epoch === 0);
    phase('owner-loss');
    const began = performance.now();
    await owner.stop();
    check((await owner.ended).signal === 'SIGKILL');
    check(!gate.takeover(next.proc, second, false));
    check((await gate.request(owner.proc, claims[first], never, never)) === 'stale');
    check(await verify(targets[first]));
    await fence(targets[first]);
    check(!existsSync(`${targets[first].path}/postmaster.pid`));
    phase('takeover');
    const fresh = await next.ask(2);
    check(matches(fresh, second, 2) && gate.takeover(next.proc, second, true));
    const takeoverMs = Math.ceil(performance.now() - began);
    const winner = targets[second];
    const send = (claim) =>
      gate.request(
        next.proc,
        claim,
        () => verify(winner),
        () => resume(winner),
      );
    const outcomes = await Promise.all([
      gate.request(owner.proc, claims[first], never, never),
      send({ slot: second, epoch: 1 }),
      send({ slot: first, epoch: 2 }),
      send(fresh),
      send(fresh),
    ]);
    check(outcomes.join(',') === 'stale,stale,stale,promoted,duplicate');
    check((await send(fresh)) === 'duplicate');
    check(!gate.takeover(next.proc, second, true));
    return {
      winner,
      metrics: {
        supervisors: 2,
        pausedTargets: 2,
        firstOwners: 1,
        finalEpoch: fresh.epoch,
        takeoverMs,
        liveTakeoverRejected: true,
        ownerTerminated: true,
        losingTargetStopped: true,
        staleRejected: true,
        duplicateRejectedAtGate: true,
        revocationsChecked: true,
      },
    };
  } finally {
    await Promise.all(workers.map((worker) => worker.stop()));
  }
}
