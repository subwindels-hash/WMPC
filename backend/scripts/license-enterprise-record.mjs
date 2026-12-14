// Temporary custody state for one lab run. The wrapping key and trusted head
// stay with the supervisor, outside the record and the PostgreSQL backups.
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { dirname } from 'node:path';
import {
  lstatSync,
  readFileSync,
  writeFileSync,
  renameSync,
  rmSync,
  openSync,
  closeSync,
  fsyncSync,
} from 'node:fs';
import { z } from 'zod';
const domain = Buffer.from('enterprise-custody-v1');
export const digest = (value) => createHash('sha256').update(value).digest('hex');
const hash = z.string().regex(/^[0-9a-f]{64}$/);
const metadata = z
  .strictObject({
    generation: z.union([z.literal(1), z.literal(2)]),
    revoked: hash,
    spent: hash.nullable(),
    events: z
      .array(z.enum(['seal', 'denied', 'revoked', 'checkpoint', 'online', 'revoked-denied', 'open']))
      .max(12),
  })
  .refine(
    (state) =>
      state.events.join(',') ===
        (state.generation === 1
          ? 'seal,denied,revoked,checkpoint'
          : 'seal,denied,revoked,checkpoint,online,revoked-denied,open,checkpoint') &&
      (state.generation === 1 ? state.spent === null : state.spent !== null && state.spent !== state.revoked),
  );
// The caller retains the last acknowledged slot until the successor is confirmed.
// Test hooks run only inside the disposable writer, never in the supervisor.
export function saveRecord(path, root, material, state, boundary = () => {}) {
  const details = metadata.parse(state);
  if (material.length !== 72 || !Buffer.isBuffer(root) || root.length !== 32)
    throw Error('Invalid custody material');
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', root, iv);
  cipher.setAAD(domain);
  const packet = Buffer.concat([
    iv,
    cipher.update(material),
    cipher.update(JSON.stringify(details)),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const tmp = `${path}.tmp`;
  const file = openSync(tmp, 'wx', 0o600);
  try {
    try {
      writeFileSync(file, packet.subarray(0, 48));
      boundary('partial');
      writeFileSync(file, packet.subarray(48));
      fsyncSync(file);
    } finally {
      closeSync(file);
    }
    boundary('flushed');
    renameSync(tmp, path);
    boundary('renamed');
    const directory = openSync(dirname(path), 'r');
    try {
      fsyncSync(directory);
    } finally {
      closeSync(directory);
    }
    boundary('synced');
  } finally {
    rmSync(tmp, { force: true });
  }
  return { head: digest(packet), generation: details.generation };
}
export function loadRecord(path, root, expected) {
  if (!Buffer.isBuffer(root) || root.length !== 32) return 'no-root';
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return 'missing';
  if (!stat.isFile() || stat.nlink !== 1 || stat.mode & 0o077 || stat.size < 101 || stat.size > 4096)
    return 'invalid';
  const packet = readFileSync(path);
  const cipher = createDecipheriv('aes-256-gcm', root, packet.subarray(0, 12), { authTagLength: 16 });
  cipher.setAAD(domain);
  cipher.setAuthTag(packet.subarray(-16));
  const plain = cipher.update(packet.subarray(12, -16));
  try {
    try {
      cipher.final();
    } catch {
      return 'authentication';
    }
    if (digest(packet) !== expected?.head) return 'stale';
    const state = metadata.parse(JSON.parse(plain.subarray(72).toString('utf8')));
    if (state.generation !== expected.generation) return 'stale';
    const until = plain.readDoubleBE();
    if (!Number.isSafeInteger(until) || until <= Date.now()) return 'expired';
    return { state, material: Buffer.from(plain.subarray(0, 72)) };
  } catch {
    return 'invalid';
  } finally {
    plain.fill(0);
  }
}

// Bind the retry to the same confirmed parent, revocation and exact audit suffix.
// This procedure cannot issue grants or reopen the service socket.
export function nextState(prior, expected, intent, pin) {
  const next = z.strictObject({ parent: hash, state: metadata }).parse(intent).state;
  if (
    prior.generation !== 1 ||
    expected.generation !== 1 ||
    next.generation !== 2 ||
    intent.parent !== expected.head ||
    next.revoked !== prior.revoked ||
    digest(JSON.stringify(intent)) !== pin
  )
    throw Error('Invalid checkpoint transition');
  return next;
}
