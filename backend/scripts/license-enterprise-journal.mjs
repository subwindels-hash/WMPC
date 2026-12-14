// A local single-writer log. No truncation, repair or inferred transitions.
import { createHmac } from 'node:crypto';
import { openSync, closeSync, fsyncSync, writeFileSync, readFileSync, lstatSync, constants } from 'node:fs';
const steps = ['elected', 'successor', 'intent', 'confirmed'];
function requireValid(ok) {
  if (!ok) throw Error('Invalid recovery journal');
}
export function bindingFor({ pin, lsn, pids, targets }) {
  return [pin, lsn, pids, targets.map((t) => [t.path, t.port, t.started])];
}
export function journal(dir, key, binding) {
  requireValid(Buffer.isBuffer(key) && key.length === 32);
  const path = `${dir}/decision.log`;
  function record(first, index, parent) {
    const state = steps[index],
      slot = index === 0 ? first : 1 - first,
      epoch = index === 0 ? 1 : 2;
    const tag = createHmac('sha256', key)
      .update(JSON.stringify([binding, parent, state, slot, epoch]))
      .digest('hex');
    return { state, slot, epoch, tag };
  }
  function load() {
    const stat = lstatSync(path);
    requireValid(stat.isFile() && stat.nlink === 1 && (stat.mode & 0o777) === 0o600 && stat.size <= 1024);
    const lines = readFileSync(path, 'utf8').split('\n');
    requireValid(lines.pop() === '' && lines.length > 0 && lines.length <= steps.length);
    const first = JSON.parse(lines[0]).slot;
    requireValid(first === 0 || first === 1);
    let head;
    for (const [index, line] of lines.entries()) {
      head = record(first, index, head?.tag);
      requireValid(line === JSON.stringify(head));
    }
    return head;
  }
  function plan(first, state) {
    const index = steps.indexOf(state);
    requireValid((first === 0 || first === 1) && index >= 0);
    const head = index ? load() : null;
    if (index)
      requireValid(head.state === steps[index - 1] && head.slot === (index === 1 ? first : 1 - first));
    return { parent: head?.tag ?? null, line: record(first, index, head?.tag), index };
  }
  function save(first, state, expected) {
    const { line, index } = plan(first, state);
    if (expected !== undefined) requireValid(expected === line.tag);
    const fd = openSync(
      path,
      constants.O_WRONLY |
        constants.O_NOFOLLOW |
        (index ? constants.O_APPEND : constants.O_CREAT | constants.O_EXCL),
      0o600,
    );
    try {
      writeFileSync(fd, JSON.stringify(line) + '\n');
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    const folder = openSync(dir, 'r');
    try {
      fsyncSync(folder);
    } finally {
      closeSync(folder);
    }
    requireValid(load().tag === line.tag);
  }
  return { load, save, plan };
}
// An intent consumes the only attempt, even when the outcome is uncertain.
export function decision(head, claim, status) {
  if (head.slot !== claim?.slot || head.epoch !== claim?.epoch) return 'stale';
  if (head.state === 'successor' && status === 'paused') return 'promote';
  if (head.state === 'intent' && status === 'writable') return 'reconcile';
  if (head.state === 'confirmed' && status === 'writable') return 'duplicate';
  return 'blocked';
}
