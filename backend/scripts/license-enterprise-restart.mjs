import { digest } from './license-enterprise-record.mjs';
import { fork } from 'node:child_process';
import { renameSync, existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fingerprintTree } from './license-enterprise-integrity.mjs';

function check(ok) {
  if (!ok) throw Error('Recovery service check failed');
}
// Children see a disposable HOME and fixed test settings, not the developer's environment.
export function child(name, dir) {
  check(['worker', 'custody', 'supervisor', 'coordinator', 'witness'].includes(name));
  const proc = fork(new URL(`./license-enterprise-${name}.mjs`, import.meta.url), [], {
    cwd: dir,
    serialization: 'advanced',
    env: { HOME: dir, NODE_ENV: 'test' },
    execArgv: [],
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    timeout: 150000,
  });
  const ended = new Promise((resolve) => {
    proc.once('exit', (code, signal) => resolve({ code, signal }));
    proc.once('error', () => {
      if (!proc.pid) resolve({ code: null, signal: null });
    });
  });
  function ask(message) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(fail, 30000);
      function clear() {
        clearTimeout(timer);
        proc.off('message', reply);
        proc.off('exit', fail);
        proc.off('error', fail);
      }
      function reply(value) {
        clear();
        resolve(value);
      }
      function fail() {
        clear();
        reject(Error('Worker unavailable'));
      }
      proc.once('message', reply);
      proc.once('exit', fail);
      proc.once('error', fail);
      proc.send(message, (error) => {
        if (error) fail();
      });
    });
  }
  async function stop() {
    if (proc.exitCode === null && !proc.signalCode) proc.kill('SIGKILL');
    await ended;
  }
  return { proc, ask, ended, stop };
}
export function restartVault(dir, phase, persistent = false, crash = false) {
  let confirmed;
  const interruptions = [];
  const root = persistent ? randomBytes(32) : null;
  const storage = `${dir}/custody-state`,
    record = `${storage}/record`;
  let previous;
  if (persistent) mkdirSync(storage, { mode: 0o700 });
  const digests = {};
  let service, writer, events;
  async function encrypt(kind) {
    if (kind === 'base') {
      service = child('custody', dir);
      check((await service.ask(persistent ? { action: 'initialize', root } : 'start')) === 'online');
      writer = child('worker', dir);
      const ticket = await service.ask('seal');
      const { base } = await writer.ask({ role: 'seal', ticket });
      check(base === fingerprintTree(`${dir}/pg`));
      digests.base = base;
    } else {
      const { wal } = await writer.ask('wal');
      check((await writer.ended).code === 0 && wal === fingerprintTree(`${dir}/wal`));
      digests.wal = wal;
      check((await service.ask('sealed')) === 'locked');
    }
  }
  const stage = `${dir}/opening`,
    ready = `${dir}/opened`;
  function unpublished() {
    check(!existsSync(ready) && !existsSync(`${dir}/target`));
  }
  async function attempt(ticket, expected) {
    const worker = child('worker', dir);
    try {
      check(worker.proc.pid !== writer.proc.pid);
      const msg = { role: 'open', ticket, digests, interrupt: expected === 'interrupted' };
      if (msg.interrupt) {
        await new Promise((resolve, reject) =>
          worker.proc.send(msg, (error) => (error ? reject(error) : resolve())),
        );
        check((await worker.ended).signal === 'SIGKILL');
        unpublished();
        check(fingerprintTree(`${stage}/wal`) === digests.wal && !existsSync(`${stage}/base`));
        rmSync(stage, { recursive: true });
      } else {
        check((await worker.ask(msg)) === expected);
        check((await worker.ended).code === 0);
      }
      if (expected !== 'restored') unpublished();
      check(!existsSync(stage));
    } finally {
      await worker.stop();
    }
  }
  async function replaceService(generation, pending) {
    phase('custody-checkpoint');
    const expected = await service.ask('checkpoint');
    check(expected.generation === generation);
    confirmed = expected;
    const pid = service.proc.pid;
    await service.stop();
    check((await service.ended).signal === 'SIGKILL');
    // The killed process cannot unlink its socket. Remove only after exit.
    rmSync(`${dir}/custody.sock`, { force: true });
    await attempt(pending, 'offline');
    // Preserve the actual checkpoint across SIGKILL. Run destructive probes
    // against throwaway copies, never rewrite the successful restore input.
    const saved = `${record}.saved`;
    renameSync(record, saved);
    const valid = readFileSync(saved);
    const command = { action: 'recover', root, expected };
    async function refuse(reason, bytes, wrappingKey = root) {
      phase(`custody-${reason}`);
      if (bytes) writeFileSync(record, bytes, { mode: 0o600 });
      else check(!existsSync(record));
      const probe = child('custody', dir);
      try {
        check((await probe.ask({ ...command, root: wrappingKey })) === reason);
        check((await probe.ended).code === 0 && !existsSync(`${dir}/custody.sock`));
        unpublished();
      } finally {
        await probe.stop();
      }
    }
    if (generation === 1) {
      await refuse('missing', null);
      await refuse('invalid', valid.subarray(0, 48));
      const damaged = Buffer.from(valid);
      damaged[12] ^= 1;
      await refuse('authentication', damaged);
      await refuse('no-root', valid, null);
      const wrong = randomBytes(32);
      try {
        await refuse('authentication', valid, wrong);
      } finally {
        wrong.fill(0);
      }
    } else await refuse('stale', previous);
    previous = valid;
    phase('custody-restart');
    renameSync(saved, record);
    service = child('custody', dir);
    check(service.proc.pid !== pid);
    check((await service.ask(command)) === 'online');
  }
  async function crashUpdate(pending, ticket) {
    const intent = await service.ask('prepare');
    check(
      intent.parent === confirmed.head &&
        intent.state.spent === digest(`open:${ticket}`) &&
        intent.state.revoked === digest(`open:${pending}`),
    );
    const command = {
      action: 'update',
      intent,
      pin: digest(JSON.stringify(intent)),
      expected: confirmed,
      root,
    };
    const candidate = `${record}.next`,
      tmp = `${candidate}.tmp`;
    const unchanged = () => check(digest(readFileSync(record)) === confirmed.head);
    async function refuse(slot, expected, reason) {
      const probe = child('custody', dir);
      try {
        check((await probe.ask({ action: 'recover', slot, root, expected })) === reason);
        check((await probe.ended).code === 0 && !existsSync(`${dir}/custody.sock`));
        unpublished();
      } finally {
        await probe.stop();
      }
    }
    for (const point of ['partial', 'flushed', 'renamed', 'synced']) {
      phase(`checkpoint-${point}`);
      unchanged();
      check(!existsSync(tmp) && !existsSync(candidate));
      if (interruptions.length) service = child('custody', dir);
      await new Promise((resolve, reject) =>
        service.proc.send({ ...command, interrupt: point }, (error) => (error ? reject(error) : resolve())),
      );
      check((await service.ended).signal === 'SIGKILL');
      rmSync(`${dir}/custody.sock`, { force: true });
      const temporary = point === 'partial' || point === 'flushed';
      check(existsSync(tmp) === temporary && existsSync(candidate) !== temporary);
      const orphan = temporary ? tmp : candidate;
      if (point === 'partial') check(readFileSync(orphan).length === 48);
      await refuse(
        temporary ? 'temporary' : 'candidate',
        confirmed,
        point === 'partial' ? 'invalid' : 'stale',
      );
      await attempt(ticket, 'offline');
      unchanged();
      rmSync(orphan);
      interruptions.push(point);
    }
    phase('checkpoint-retry');
    service = child('custody', dir);
    const next = await service.ask(command);
    check(
      (await service.ended).code === 0 &&
        next.generation === 2 &&
        next.head === digest(readFileSync(candidate)) &&
        !existsSync(tmp),
    );
    unchanged();
    await refuse('confirmed', next, 'stale');
    service = child('custody', dir);
    check((await service.ask({ action: 'recover', slot: 'candidate', root, expected: next })) === 'online');
  }
  async function restore() {
    phase('unauthorized');
    await attempt(randomBytes(32).toString('hex'), 'denied');
    phase('custody-outage');
    const pending = await service.ask('open');
    if (persistent) await replaceService(1, pending);
    else {
      check((await service.ask('pause')) === 'offline');
      await attempt(pending, 'offline');
      check((await service.ask('start')) === 'online');
    }
    const ticket = await service.ask('open');
    await attempt(pending, 'denied');
    phase('worker-loss');
    await attempt(ticket, 'interrupted');
    if (crash) await crashUpdate(pending, ticket);
    else if (persistent) await replaceService(2, ticket);
    phase('spent-grant');
    const retry = await service.ask('open');
    if (crash) await attempt(pending, 'denied');
    await attempt(ticket, 'denied');
    phase('new-worker');
    await attempt(retry, 'restored');
    events = await service.ask('finish');
    check(
      (await service.ended).code === 0 &&
        events.join(',') ===
          (crash
            ? 'seal,denied,revoked,checkpoint,online,revoked-denied,open,checkpoint,online,revoked-denied,spent-denied,open'
            : persistent
              ? 'seal,denied,revoked,checkpoint,online,revoked-denied,open,checkpoint,online,spent-denied,open'
              : 'seal,denied,offline,online,denied,open,denied,open'),
    );
    check(!existsSync(`${dir}/custody.sock`));
    const media = { base: `${ready}/base`, wal: `${ready}/wal` };
    for (const kind of ['base', 'wal']) check(fingerprintTree(media[kind]) === digests[kind]);
    return media;
  }
  function audit() {
    return {
      cipher: 'AES-256-GCM',
      versions: 2,
      ...(persistent
        ? {
            serviceRestarts: 2,
            missingRecordRejected: true,
            partialRecordRejected: true,
            corruptRecordRejected: true,
            wrongRootRejected: true,
            missingRootRejected: true,
            staleRecordRejected: true,
            auditMatched: true,
            recordRemoved: !existsSync(storage),
          }
        : {}),
      ...(crash
        ? {
            interruptions,
            confirmedPreserved: true,
            unconfirmedRejected: true,
            retryCommitted: true,
            revocationRechecked: true,
            orphanCleanup: true,
          }
        : {}),
      writerExited: true,
      custodyOfflineRejected: true,
      workerInterrupted: true,
      partialRemoved: true,
      revokedGrantRejected: true,
      spentGrantRejected: true,
      unauthorizedRejected: true,
      custodyStopped: true,
      events,
    };
  }
  async function close() {
    try {
      await Promise.all([writer?.stop(), service?.stop()]);
    } finally {
      if (persistent) {
        root.fill(0);
        rmSync(storage, { recursive: true, force: true });
      }
    }
  }
  return { encrypt, restore, audit, close };
}
