// Private harness. Both child processes have exited before recovery is attempted.
// No generation or expected decision is supplied to the replacement witness.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { child } from './license-enterprise-restart.mjs';
import { witnessStore } from './license-enterprise-witness-store.mjs';
function check(ok) {
  if (!ok) throw Error('Dual recovery failed');
}
export function durableWitness({ dir, launch, stop, ask, phase }) {
  const key = randomBytes(32),
    folder = `${dir}/witness-state`,
    socket = `${dir}/witness.sock`;
  const restarts = [],
    refusals = [];
  let worker,
    initialized = false;
  async function start(mode, credential = key) {
    check(!worker && !existsSync(socket));
    worker = child('witness', dir);
    return worker.ask({ mode, key: credential });
  }
  async function shutdown() {
    await worker.stop();
    check((await worker.ended).signal === 'SIGKILL');
    worker = undefined;
    rmSync(socket, { force: true });
  }
  async function blocked(claim, expected) {
    await launch(expected);
    check((await ask('request', claim)) === 'blocked');
    check((await ask('verify', claim)) === 'blocked');
    await stop();
  }
  async function invalid(label, credential = key) {
    phase(`witness-${label}`);
    check((await start('recover', credential)) === 'invalid');
    check((await worker.ended).code === 1 && !existsSync(socket));
    worker = undefined;
    refusals.push(label);
  }
  async function faults(claim) {
    const path = `${folder}/3`,
      data = readFileSync(path),
      head = readFileSync(`${folder}/head`);
    const restore = (name, bytes) => writeFileSync(name, bytes, { mode: 0o600, flush: true });
    await invalid('wrong-key', randomBytes(32));
    rmSync(path);
    await invalid('missing');
    restore(path, data.subarray(0, 24));
    await invalid('partial');
    const damaged = JSON.parse(data);
    damaged.mac = randomBytes(32).toString('hex');
    restore(path, JSON.stringify(damaged));
    await invalid('corrupt');
    restore(path, data);
    restore(`${folder}/head`, JSON.parse(readFileSync(`${folder}/2`)).mac);
    await invalid('old-head');
    restore(`${folder}/head`, head);
    await blocked(claim, 'offline');
  }
  // Build authentic alternate stores with the same lab key. Even a store that
  // passes its own checks must not overrule a different coordinator decision.
  async function divergence(claim, label, length, conflict = false) {
    phase(`witness-${label}`);
    const test = `${dir}/${label}`;
    mkdirSync(test, { mode: 0o700 });
    const apply = witnessStore(test, key, true);
    for (let i = 1; i <= length; i++) {
      const { event } = JSON.parse(readFileSync(`${folder}/${i}`));
      if (conflict && i === length) event.next = randomBytes(32).toString('hex');
      check(apply(event));
    }
    renameSync(folder, `${test}/original`);
    try {
      renameSync(`${test}/witness-state`, folder);
      check((await start('recover')) === 'online');
      await blocked(claim, 'mismatch');
      await shutdown();
      refusals.push(label);
    } finally {
      if (worker) await shutdown();
      rmSync(folder, { recursive: true, force: true });
      renameSync(`${test}/original`, folder);
    }
  }
  async function replace(claim, state) {
    phase(`dual-${state}`);
    await shutdown();
    if (state === 'successor') {
      await faults(claim);
      await divergence(claim, 'stale', 2);
      await divergence(claim, 'conflict', 3, true);
    }
    if (state === 'intent') await divergence(claim, 'pre-promotion', 4);
    check((await start('recover')) === 'online');
    const current = await worker.ask('read');
    if (state === 'successor') check(current.generation === 1 && current.pending !== null);
    else
      check(
        current.generation === 3 &&
          (state === 'intent' ? current.pending === null : current.pending !== null),
      );
    restarts.push(state);
  }
  return {
    ask(op) {
      if (worker) return worker.ask(op);
      check(!initialized && op === 'start');
      initialized = true;
      return start('create');
    },
    replace,
    async withReplacement(probe) {
      await shutdown();
      await probe(async (test) => {
        check((await start('recover')) === 'online');
        try {
          await test(await worker.ask('read'));
        } finally {
          await shutdown();
        }
      });
      check((await start('recover')) === 'online');
    },
    evidence(final) {
      const saved = witnessStore(dir, key)({ op: 'read' });
      check(saved.generation === 4 && saved.pending === null && saved.tag === final.tag);
      return {
        dualRestarts: restarts,
        witnessRefusals: refusals,
        witnessAuthenticated: true,
        disagreementBlocked: true,
        durableMatch: true,
      };
    },
    stop: async () => {
      await worker?.stop();
      key.fill(0);
    },
  };
}
