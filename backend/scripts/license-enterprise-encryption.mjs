// Disposable rehearsal only. Keys and the trusted inventory live in this
// process, not in the backup, environment, test workers or evidence.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { fingerprintTree } from './license-enterprise-integrity.mjs';

class Refusal extends Error {}
function requireKey(key, now, writing = false) {
  if (!key) throw new Refusal('missing');
  if (!Number.isFinite(now) || !(now < key.until)) throw new Refusal('expired');
  if (writing && !key.active) throw new Refusal('retired');
  return key.bytes;
}
const context = (kind, version, path) =>
  Buffer.from(JSON.stringify(['enterprise-encrypted-v1', kind, version, path]));
function seal(key, aad, plain) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', requireKey(key, Date.now(), true), nonce);
  cipher.setAAD(aad);
  return Buffer.concat([nonce, cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
}
function open(key, aad, packet, now = Date.now()) {
  const bytes = requireKey(key, now);
  if (packet.length < 28) throw new Refusal('authentication');
  const cipher = createDecipheriv('aes-256-gcm', bytes, packet.subarray(0, 12), { authTagLength: 16 });
  cipher.setAAD(aad);
  cipher.setAuthTag(packet.subarray(-16));
  const plain = cipher.update(packet.subarray(12, -16));
  try {
    cipher.final();
  } catch {
    plain.fill(0);
    throw new Refusal('authentication');
  }
  return plain;
}
function rejected(reason, attempt) {
  try {
    attempt();
  } catch (error) {
    if (error instanceof Refusal && error.message === reason) return;
    throw error;
  }
  throw Error('Unexpected recovery acceptance');
}
function transform(source, target, convert) {
  if (!lstatSync(source).isDirectory()) throw Error('Invalid recovery root');
  mkdirSync(target, { mode: 0o700 });
  function visit(path) {
    const from = `${source}/${path}`,
      to = `${target}/${path}`;
    const stat = lstatSync(from);
    if (stat.isDirectory()) {
      mkdirSync(to, { mode: 0o700 });
      for (const name of readdirSync(from)) visit(`${path}/${name}`);
    } else if (stat.isFile() && stat.nlink === 1) {
      const input = readFileSync(from);
      try {
        const output = convert(path, input);
        try {
          writeFileSync(to, output, { mode: 0o600, flag: 'wx' });
        } finally {
          output.fill(0);
        }
      } finally {
        input.fill(0);
      }
    } else throw Error('Unexpected recovery entry');
  }
  for (const name of readdirSync(source)) visit(name);
}
// Caller owns the private directory and always disposes of the keyring.
export function recoveryVault(dir, custody = null) {
  const keys = new Map();
  const pins = new Map();
  let version = 0;
  function rotate() {
    if (version >= 2 || (version === 1 && !pins.has('base'))) throw Error('Invalid rotation');
    if (version) keys.get(version).active = false;
    version++;
    keys.set(version, {
      bytes: custody ? custody.keys[version] : randomBytes(32),
      until: custody?.until ?? Date.now() + 600000,
      active: true,
    });
  }
  function encrypt(kind, source) {
    if (!keys.has(version) || (version === 1 ? 'base' : 'wal') !== kind || pins.has(kind))
      throw Error('Invalid backup');
    const digest = fingerprintTree(source);
    const key = keys.get(version);
    transform(source, `${dir}/sealed-${kind}`, (path, input) =>
      seal(key, context(kind, version, path), input),
    );
    pins.set(kind, { digest, version });
    return digest;
  }
  function verifyFaults(segment) {
    const old = keys.get(1),
      active = keys.get(2);
    if (
      !/^[0-9A-F]{24}$/.test(segment) ||
      pins.get('base')?.version !== 1 ||
      pins.get('wal')?.version !== 2 ||
      !old ||
      !active ||
      old.bytes.equals(active.bytes)
    )
      throw Error('Invalid rotation');
    for (const [kind, path] of [
      ['base', 'global/pg_control'],
      ['wal', segment],
    ]) {
      const packet = readFileSync(`${dir}/sealed-${kind}/${path}`);
      const id = pins.get(kind).version,
        key = keys.get(id);
      const aad = context(kind, id, path);
      rejected('missing', () => open(undefined, aad, packet));
      rejected('expired', () => open(key, aad, packet, key.until));
      rejected('authentication', () => open(id === 1 ? active : old, aad, packet));
      rejected('authentication', () => open(key, context(kind, id, path + '.other'), packet));
      if (packet.length <= 28) throw Error('Empty recovery sample');
      packet[12] ^= 1;
      rejected('authentication', () => open(key, aad, packet));
    }
    rejected('retired', () => seal(old, context('base', 1, 'probe'), Buffer.alloc(0)));
  }
  if (custody?.digests) {
    for (const [index, kind] of ['base', 'wal'].entries()) {
      const id = index + 1;
      keys.set(id, { bytes: custody.keys[id], until: custody.until, active: false });
      pins.set(kind, { digest: custody.digests[kind], version: id });
    }
    version = 2;
  }
  function restore(afterWal) {
    const stage = `${dir}/opening`,
      ready = `${dir}/opened`;
    if (keys.size !== 2) throw new Refusal('missing');
    if (existsSync(ready) || pins.size !== 2) throw Error('Invalid recovery state');
    mkdirSync(stage, { mode: 0o700 });
    try {
      // The restart worker stages WAL first, so a crash at the test boundary
      // cannot leave a complete PostgreSQL data directory behind.
      for (const kind of custody ? ['wal', 'base'] : ['base', 'wal']) {
        const { digest, version: id } = pins.get(kind);
        const target = `${stage}/${kind}`;
        transform(`${dir}/sealed-${kind}`, target, (path, input) =>
          open(keys.get(id), context(kind, id, path), input),
        );
        if (fingerprintTree(target) !== digest) throw new Refusal('inventory');
        if (kind === 'wal') afterWal?.();
      }
      renameSync(stage, ready);
      return { base: `${ready}/base`, wal: `${ready}/wal` };
    } finally {
      rmSync(stage, { recursive: true, force: true });
    }
  }
  function close() {
    for (const key of keys.values()) key.bytes.fill(0);
    keys.clear();
  }
  return { rotate, encrypt, verifyFaults, restore, close };
}
