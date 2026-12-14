// Local lab only. Keep the reference outside both disposable media sets.
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';

export function fingerprintTree(root) {
  const hash = createHash('sha256');
  function visit(relative) {
    const path = relative ? `${root}/${relative}` : root;
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      hash.update(JSON.stringify(['dir', relative]));
      for (const entry of readdirSync(path).sort()) visit(relative ? `${relative}/${entry}` : entry);
    } else if (stat.isFile() && stat.nlink === 1) {
      hash.update(JSON.stringify(['file', relative, stat.size])).update(readFileSync(path));
    } else throw Error('Unexpected recovery entry');
  }
  visit('');
  return hash.digest('hex');
}
export function mediaStatus({ base, wal }, pin) {
  if (fingerprintTree(base) !== pin.base) return 'base-mismatch';
  if (fingerprintTree(wal) !== pin.wal) return 'archive-mismatch';
  return 'verified';
}
// Check the actual paused target, not a stored success flag. An early replay
// must never reach the application checks (the tenants may not exist yet).
export async function promotionGate(row, expected, readCheckpoint, resume) {
  if (row?.fenced !== true || row.excluded !== true) return 'unsafe';
  if (row.gap !== 0) return 'wrong-point';
  if (
    typeof expected !== 'string' ||
    !/^[0-9a-f]{64}$/.test(expected) ||
    (await readCheckpoint()).pin !== expected
  )
    return 'wrong-state';
  await resume();
  return 'promoted';
}
