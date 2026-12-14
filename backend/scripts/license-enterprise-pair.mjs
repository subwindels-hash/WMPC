// Only the separate local anchor survives the deliberate two-store rollback.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { child } from './license-enterprise-restart.mjs';
import { match } from './license-enterprise-anchor.mjs';
function check(ok) {
  if (!ok) throw Error('Independent reference check failed');
}
export function pairTrial({ dir, log, witness, launch, stop, ask, phase, interrupt, cold = false }) {
  let service;
  const key = cold ? randomBytes(32) : null,
    socket = `${dir}/anchor.sock`,
    folder = `${dir}/anchor-state`;
  const read = () => service.ask('read');
  const coldRestarts = [],
    coldFaults = [],
    coldPendingRestarts = [];
  async function start(mode, credential = key) {
    check(!service && !existsSync(socket));
    service = child('witness', dir);
    return service.ask({ mode, key: credential });
  }
  async function shutdown() {
    await service.stop();
    check((await service.ended).signal === 'SIGKILL');
    service = undefined;
    rmSync(socket, { force: true });
  }

  const interrupted = [],
    rejected = [];
  async function refuse(claim, status) {
    await launch(status);
    for (const op of ['request', 'verify', 'takeover']) check((await ask(op, claim)) === 'blocked');
    await stop();
  }
  async function complete(claim, state, head) {
    phase(`anchor-${state}`);
    await interrupt('verify', claim);
    const local = await witness.ask('read'),
      prior = await read();
    check(match(head, local) === 'matched' && match(head, prior) === 'pending');
    if (cold) {
      // Coordinator already died after the witness confirmation. Reconstruct
      // both processes while the anchor still has a pending durable update.
      await shutdown();
      await witness.withReplacement(async (restartWitness) => {
        await launch('offline', true);
        for (const op of ['request', 'verify', 'takeover', 'cold-verify'])
          check((await ask(op, claim)) === 'blocked');
        await stop();
        check((await start('anchor-recover')) === 'online');
        await restartWitness(async () => {
          check(match(head, await read()) === 'pending');
          await launch('anchor-pending', true);
          check((await ask('request', claim)) === 'blocked');
          check((await ask('cold-verify', claim)) === 'blocked');
          check((await ask('verify', { ...claim, epoch: 1 })) === 'stale');
          check((await ask('verify', claim)) === 'verified');
          check((await ask('request', claim)) === 'blocked');
          check((await ask('cold-verify', claim)) === 'cold-verified');
          await stop();
        });
      });
      check(match(head, await read()) === 'matched');
      coldPendingRestarts.push(state);
      interrupted.push(state);
      return;
    }
    check((await service.ask('pause')) === 'offline');
    await refuse(claim, 'anchor-offline');
    check((await service.ask('start')) === 'online');
    await launch('anchor-pending');
    check((await ask('request', claim)) === 'blocked');
    check((await ask('verify', { ...claim, epoch: 1 })) === 'stale');
    check((await ask('verify', claim)) === 'verified');
    const after = await read();
    check(match(head, after) === 'matched' && after.generation === prior.generation + 1);
    interrupted.push(state);
  }
  async function probe(claim, state) {
    const original = await read();
    check(match(log.load(), original) === 'matched');
    phase(`anchor-offline-${state}`);
    check((await service.ask('pause')) === 'offline');
    await refuse(claim, 'anchor-offline');
    check((await service.ask('start')) === 'online');
    check(match(log.load(), await read()) === 'matched');
    // The witness is stopped before swapping its directory. Preserve the signed
    // bytes from the actual run; never manufacture an obsolete decision.
    await witness.withReplacement(async (restart) => {
      const folder = `${dir}/witness-state`,
        journal = `${dir}/decision.log`;
      const lines = readFileSync(journal, 'utf8').trimEnd().split('\n');
      for (const n of state === 'successor' ? [1] : [2, 3]) {
        phase(`paired-prefix-${n}`);
        const saved = `${dir}/pair-${n}`;
        mkdirSync(saved, { mode: 0o700 });
        renameSync(folder, `${saved}/store`);
        renameSync(journal, `${saved}/journal`);
        try {
          mkdirSync(folder, { mode: 0o700 });
          const put = (path, bytes) => writeFileSync(path, bytes, { mode: 0o600, flag: 'wx', flush: true });
          for (let i = 1; i <= 2 * n; i++) put(`${folder}/${i}`, readFileSync(`${saved}/store/${i}`));
          put(`${folder}/head`, JSON.parse(readFileSync(`${folder}/${2 * n}`)).mac);
          put(journal, lines.slice(0, n).join('\n') + '\n');
          await restart(async (local) => {
            const earlier = log.load();
            check(
              local.generation === n &&
                match(earlier, local) === 'matched' &&
                match(earlier, original) === 'mismatch',
            );
            await refuse(claim, 'obsolete');
            const current = await read();
            check(
              current.generation === original.generation &&
                current.tag === original.tag &&
                current.pending === null,
            );
            rejected.push(earlier.state);
          });
        } finally {
          rmSync(folder, { recursive: true, force: true });
          rmSync(journal, { force: true });
          renameSync(`${saved}/store`, folder);
          renameSync(`${saved}/journal`, journal);
        }
      }
    });
    check(
      match(log.load(), await witness.ask('read')) === 'matched' &&
        match(log.load(), await read()) === 'matched',
    );
  }
  async function coldRestart(claim, state) {
    phase(`cold-${state}`);
    // At this point the coordinator is already stopped; kill both independent
    // services and wait for exit before removing either stale socket.
    await shutdown();
    await witness.withReplacement(async (restartWitness) => {
      await launch('offline', true);
      for (const op of ['request', 'verify', 'takeover', 'cold-verify'])
        check((await ask(op, claim)) === 'blocked');
      await stop();
      const head = readFileSync(`${folder}/head`),
        data = readFileSync(`${folder}/1`);
      const write = (path, bytes) => writeFileSync(path, bytes, { mode: 0o600, flush: true });
      async function invalid(label, credential = key) {
        check((await start('anchor-recover', credential)) === 'invalid');
        check((await service.ended).code === 1 && !existsSync(socket));
        service = undefined;
        coldFaults.push(label);
      }
      if (state === 'successor') {
        await invalid('wrong-key', randomBytes(32));
        rmSync(`${folder}/1`);
        await invalid('missing');
        write(`${folder}/1`, data.subarray(0, 12));
        await invalid('partial');
        write(`${folder}/1`, data);
        write(`${folder}/head`, '0'.repeat(64));
        await invalid('head');
        write(`${folder}/head`, head);
      }
      // Restart the witness only from its own files. A valid old anchor is
      // rejected against the recovered journal and witness, not accepted as a floor.
      await restartWitness(async () => {
        const save = `${dir}/cold-anchor-original-${state}`;
        renameSync(folder, save);
        try {
          mkdirSync(folder, { mode: 0o700 });
          for (let n = 1; n <= 2; n++)
            writeFileSync(`${folder}/${n}`, readFileSync(`${save}/${n}`), {
              mode: 0o600,
              flag: 'wx',
              flush: true,
            });
          writeFileSync(`${folder}/head`, JSON.parse(readFileSync(`${folder}/2`)).mac, {
            mode: 0o600,
            flag: 'wx',
            flush: true,
          });
          check((await start('anchor-recover')) === 'online');
          await launch('obsolete', true);
          for (const op of ['request', 'verify', 'takeover', 'cold-verify'])
            check((await ask(op, claim)) === 'blocked');
          await stop();
          await shutdown();
          coldFaults.push(`stale-${state}`);
        } finally {
          rmSync(folder, { recursive: true, force: true });
          renameSync(save, folder);
        }
        check((await start('anchor-recover')) === 'online');
        await launch(state, true);
        check((await ask('request', claim)) === 'blocked');
        check((await ask('takeover', claim)) === 'blocked');
        check((await ask('cold-verify', { ...claim, epoch: 1 })) === 'stale');
        check((await ask('cold-verify', claim)) === 'cold-verified');
        check((await ask('cold-verify', claim)) === 'blocked');
        await stop();
      });
    });
    await launch(state, true);
    check((await ask('request', claim)) === 'blocked');
    check((await ask('cold-verify', claim)) === 'cold-verified');
    coldRestarts.push(state);
  }
  return {
    async start() {
      if (cold) check((await start('anchor-create')) === 'online');
      else {
        service = child('witness', dir);
        check((await service.ask('anchor')) === 'online');
      }
    },
    coldRestart,
    complete,
    probe,
    async evidence(final) {
      const ref = await read();
      check(ref.generation === 4 && ref.tag === final.tag && ref.pending === null);
      return {
        anchorGeneration: ref.generation,
        pairedRejected: rejected,
        anchorInterruptions: interrupted,
        anchorOfflineBlocked: true,
        localAgreementVerified: true,
        anchorMatched: true,
        ...(cold
          ? { coldRestarts, coldPendingRestarts, coldFaults, coldVerified: true, coldRequestBlocked: true }
          : {}),
      };
    },
    close: async () => {
      await service?.stop();
      key?.fill(0);
    },
  };
}
