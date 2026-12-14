import { pairTrial } from './license-enterprise-pair.mjs';
import { durableWitness } from './license-enterprise-dual.mjs';
// Fault injection is confined to the disposable copy, between coordinator processes.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { journal, bindingFor } from './license-enterprise-journal.mjs';
import { child } from './license-enterprise-restart.mjs';
function check(ok) {
  if (!ok) throw Error('Witness exercise failed');
}
export function rollbackTrial({ dir, config, launch, stop, ask, phase, interrupt }) {
  const witness = config.dual ? durableWitness({ dir, launch, stop, ask, phase }) : child('witness', dir),
    file = `${dir}/decision.log`;
  const binding = bindingFor(config),
    log = journal(dir, config.key, binding);
  const pair = config.anchor
    ? pairTrial({ dir, log, witness, launch, stop, ask, phase, interrupt, cold: config.cold })
    : null;
  const refused = [],
    interruptions = [];
  const ref = () => witness.ask('read');
  async function reconcile(claim, state, generation) {
    phase(`witness-${state}`);
    const prior = await ref(),
      head = log.load();
    check(prior.generation === generation - 1 && prior.pending === head.tag && head.state === state);
    await launch('pending');
    check((await ask('request', claim)) === 'blocked');
    check((await ask('verify', { ...claim, epoch: 1 })) === 'stale');
    if (pair) await pair.complete(claim, state, head);
    else check((await ask('verify', claim)) === 'verified');
    await stop();
    const confirmed = await ref();
    check(confirmed.generation === generation && confirmed.tag === head.tag && confirmed.pending === null);
    interruptions.push(state);
    const valid = readFileSync(file, 'utf8');
    const lines = valid.trimEnd().split('\n');
    async function probe(label, content, expected) {
      phase(`witness-${label}`);
      try {
        if (content === null) rmSync(file);
        else writeFileSync(file, content, { mode: 0o600, flush: true });
        // A valid old prefix or alternate authenticated branch must pass the
        // journal's own checks. Only the witness can distinguish these cases.
        if (expected === 'mismatch') check(log.load().tag !== confirmed.tag);
        await launch(expected);
        check((await ask('request', claim)) === 'blocked');
        check((await ask('verify', claim)) === 'blocked');
        await stop();
        const after = await ref();
        check(after.generation === generation && after.tag === head.tag && after.pending === null);
        refused.push(label);
      } finally {
        writeFileSync(file, valid, { mode: 0o600, flush: true });
      }
    }
    await probe(`old-${state}`, lines.slice(0, -1).join('\n') + '\n', 'mismatch');
    if (state === 'successor') {
      await probe('missing', null, 'invalid');
      await probe('truncated', valid.slice(0, -20), 'invalid');
      await probe('reordered', `${lines[1]}\n${lines[0]}\n`, 'invalid');
      const branch = `${dir}/alternate`;
      mkdirSync(branch, { mode: 0o700 });
      const fork = journal(branch, config.key, binding);
      fork.save(claim.slot, 'elected');
      fork.save(claim.slot, 'successor');
      await probe('substituted', readFileSync(`${branch}/decision.log`, 'utf8'), 'mismatch');
      check((await witness.ask('pause')) === 'offline');
      await probe('offline', valid, 'offline');
      check((await witness.ask('start')) === 'online');
    } else {
      // Restore the exact earlier decision that once authorized promotion.
      await probe('old-promotable', lines.slice(0, 2).join('\n') + '\n', 'mismatch');
    }
    await pair?.probe(claim, state);
    if (config.cold) await pair.coldRestart(claim, state);
    else await launch(state);
  }
  return {
    async start() {
      await pair?.start();
      check((await witness.ask('start')) === 'online');
    },
    reconcile,
    replace: witness.replace,
    async evidence() {
      const final = await ref();
      check(final.generation === 4 && final.tag === log.load().tag && final.pending === null);
      return {
        ...witness.evidence?.(final),
        ...(await pair?.evidence(final)),
        witnessGeneration: final.generation,
        refused,
        interruptions,
        independentMatch: true,
        unconfirmedBlocked: true,
      };
    },
    close: () => Promise.all([witness.stop(), pair?.close()]),
  };
}
