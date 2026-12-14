import { describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync, cpSync, writeFileSync, unlinkSync, readFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { coldAnchorStore, witnessStore } from '../scripts/license-enterprise-witness-store.mjs';
import { child } from '../scripts/license-enterprise-restart.mjs';
import { consult } from '../scripts/license-enterprise-anchor.mjs';
import { match, compareAnchor } from '../scripts/license-enterprise-anchor.mjs';

function workspace(run) {
  const dir = mkdtempSync(join(tmpdir(), 'cold-anchor-'));
  try {
    return run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const states = ['elected', 'successor', 'intent', 'confirmed'];
function transition(apply, state, parent) {
  const next = randomBytes(32).toString('hex');
  const update = { state, parent, next };
  expect(apply({ op: 'prepare', ...update })).toBe(true);
  expect(apply({ op: 'confirm', ...update })).toBe(true);
  return next;
}

describe('cold anchor storage (component only)', () => {
  it('replays each authenticated transition and refuses an unexpected key', () =>
    workspace((dir) => {
      const key = randomBytes(32);
      let apply = coldAnchorStore(dir, key, true),
        tag = null;
      for (const [index, state] of states.entries()) {
        const next = randomBytes(32).toString('hex'),
          update = { state, parent: tag, next };
        expect(apply({ op: 'prepare', ...update })).toBe(true);
        apply = coldAnchorStore(dir, key);
        expect(apply({ op: 'read' })).toEqual({ generation: index, tag, pending: next });
        expect(apply({ op: 'confirm', ...update })).toBe(true);
        apply = coldAnchorStore(dir, key);
        tag = next;
        expect(apply({ op: 'read' })).toEqual({ generation: index + 1, tag, pending: null });
      }
      expect(() => coldAnchorStore(dir, randomBytes(32))).toThrow();
      expect(() => coldAnchorStore(dir, key, true)).toThrow();
    }));

  it('refuses cross-role records even when accidentally using the same key', () =>
    workspace((dir) => {
      const key = randomBytes(32);
      const witness = witnessStore(dir, key, true);
      transition(witness, 'elected', null);
      cpSync(join(dir, 'witness-state'), join(dir, 'anchor-state'), { recursive: true });
      expect(() => coldAnchorStore(dir, key)).toThrow();
    }));

  it.each(['missing', 'corrupt', 'torn', 'head'])('refuses %s anchor records on cold start', (fault) =>
    workspace((dir) => {
      const key = randomBytes(32),
        apply = coldAnchorStore(dir, key, true),
        folder = join(dir, 'anchor-state');
      transition(apply, 'elected', null);
      if (fault === 'missing') unlinkSync(join(folder, '1'));
      if (fault === 'corrupt') writeFileSync(join(folder, '1'), '{}', { mode: 0o600 });
      if (fault === 'torn') writeFileSync(join(folder, 'pending'), 'incomplete', { mode: 0o600 });
      if (fault === 'head') writeFileSync(join(folder, 'head'), '0'.repeat(64), { mode: 0o600 });
      expect(() => coldAnchorStore(dir, key)).toThrow();
    }),
  );

  it('distinguishes a restored old pair when the anchor retains a newer confirmed decision', () =>
    workspace((dir) => {
      const key = randomBytes(32),
        anchor = coldAnchorStore(dir, key, true),
        witness = witnessStore(dir, randomBytes(32), true);
      const first = randomBytes(32).toString('hex');
      for (const ref of [anchor, witness]) {
        expect(ref({ op: 'prepare', state: 'elected', parent: null, next: first })).toBe(true);
        expect(ref({ op: 'confirm', state: 'elected', parent: null, next: first })).toBe(true);
      }
      const oldHead = { state: 'elected', tag: first },
        oldWitness = witness({ op: 'read' });
      transition(anchor, 'successor', first);
      const reloaded = coldAnchorStore(dir, key)({ op: 'read' });
      expect(match(oldHead, oldWitness)).toBe('matched');
      expect(compareAnchor(oldHead, oldWitness, reloaded)).toBe('obsolete');
    }));

  it('cannot detect rollback of every authenticated history without a surviving trusted reference', () =>
    workspace((dir) => {
      const key = randomBytes(32),
        anchor = coldAnchorStore(dir, key, true);
      const first = transition(anchor, 'elected', null);
      const saved = join(dir, 'saved');
      cpSync(join(dir, 'anchor-state'), saved, { recursive: true });
      transition(anchor, 'successor', first);
      rmSync(join(dir, 'anchor-state'), { recursive: true });
      cpSync(saved, join(dir, 'anchor-state'), { recursive: true });
      chmodSync(join(dir, 'anchor-state'), 0o700);
      const recovered = coldAnchorStore(dir, key)({ op: 'read' });
      expect(recovered).toEqual({ generation: 1, tag: first, pending: null });
      expect(readFileSync(join(dir, 'anchor-state', 'head'), 'utf8')).toHaveLength(64);
    }));
});

// A killed process leaves its socket pathname behind; the harness removes it
// only after observing that process exit, before starting a replacement.
it('restarts a killed anchor process from its own authenticated pending record', async () => {
  const dir = mkdtempSync('/tmp/windels-sandbox-');
  const key = randomBytes(32),
    next = randomBytes(32).toString('hex');
  const update = { state: 'elected', parent: null, next };
  let service;
  try {
    service = child('witness', dir);
    expect(await service.ask({ mode: 'anchor-create', key })).toBe('online');
    expect(await consult(dir, { op: 'prepare', ...update }, true)).toBe(true);
    await service.stop();
    rmSync(join(dir, 'anchor.sock'), { force: true });
    service = child('witness', dir);
    expect(await service.ask({ mode: 'anchor-recover', key })).toBe('online');
    expect(await service.ask('read')).toEqual({ generation: 0, tag: null, pending: next });
    expect(await consult(dir, { op: 'confirm', ...update }, true)).toBe(true);
    await service.stop();
    rmSync(join(dir, 'anchor.sock'), { force: true });
    service = child('witness', dir);
    expect(await service.ask({ mode: 'anchor-recover', key })).toBe('online');
    expect(await service.ask('read')).toEqual({ generation: 1, tag: next, pending: null });
  } finally {
    await service?.stop();
    rmSync(dir, { recursive: true, force: true });
  }
}, 30000);
