#!/usr/bin/env node
/**
 * Sharded `tsc --noEmit`.
 *
 * Why this exists: the generated Prisma client (770+ models) plus the full
 * `src` tree needs ~3.3 GiB of V8 old-space, which is the entire budget of the
 * sandbox/CI container. Adding a module of any size tips the compiler into an
 * OOM abort — which looks like "TypeScript is broken" rather than "the machine
 * ran out of memory".
 *
 * The fix is not to weaken the check. Every file under `src` is still checked
 * with the SAME compiler options and the same dependency graph; the tree is
 * simply split into two passes so each pass peaks well inside the budget. TS
 * type errors are per-file, so a file that fails in a shard fails exactly as it
 * would in the single-program run, and every file belongs to exactly one shard
 * (nothing is skipped).
 *
 * `WMPC_TYPECHECK_SHARDS` may increase the shard count on even smaller hosts.
 * `WMPC_TYPECHECK_SINGLE=1` restores the old single-program behaviour.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = path.join(backendRoot, 'src');

function walk(dir, predicate) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, predicate));
    else if (entry.isFile() && predicate(full)) out.push(full);
  }
  return out;
}

/**
 * Global declaration files (`src/types/*.d.ts`) augment Express/Node and must
 * be part of EVERY shard — otherwise a shard would check controllers against
 * an unaugmented `Request` and report thousands of phantom errors.
 */
const globalDts = walk(srcRoot, (f) => f.endsWith('.d.ts')).sort();
const files = walk(srcRoot, (f) => f.endsWith('.ts') && !f.endsWith('.d.ts')).sort();
if (!files.length) {
  console.error('[typecheck] no source files found');
  process.exit(1);
}

function runTsc(args, label) {
  console.log(`[typecheck] ${label}`);
  const result = spawnSync(
    process.execPath,
    [path.join(backendRoot, 'scripts/run-typescript.mjs'), ...args],
    { cwd: backendRoot, stdio: 'inherit' },
  );
  if (result.error) throw result.error;
  return result.status ?? 1;
}

if (process.env.WMPC_TYPECHECK_SINGLE === '1') {
  process.exitCode = runTsc(['--noEmit'], 'single program');
} else {
  const requested = Number(process.env.WMPC_TYPECHECK_SHARDS ?? '2');
  const shards = Number.isFinite(requested) ? Math.min(8, Math.max(1, Math.floor(requested))) : 2;
  const totalBytes = files.reduce((sum, f) => sum + fs.statSync(f).size, 0);

  // Greedy largest-first balancing keeps the two programs close in size.
  const buckets = Array.from({ length: shards }, () => ({ files: [], bytes: 0 }));
  for (const file of [...files].sort((a, b) => fs.statSync(b).size - fs.statSync(a).size)) {
    const target = buckets.reduce((min, b) => (b.bytes < min.bytes ? b : min), buckets[0]);
    target.files.push(file);
    target.bytes += fs.statSync(file).size;
  }

  const baseConfig = JSON.parse(fs.readFileSync(path.join(backendRoot, 'tsconfig.json'), 'utf8'));
  const tempFiles = [];
  let failed = 0;
  try {
    buckets.forEach((bucket, index) => {
      if (!bucket.files.length) return;
      const configPath = path.join(backendRoot, `.tsconfig.typecheck.${index + 1}.json`);
      tempFiles.push(configPath);
      // `files` is explicit: a shard contains exactly its share of the tree.
      fs.writeFileSync(
        configPath,
        JSON.stringify({ ...baseConfig, include: [], files: [...bucket.files, ...globalDts] }, null, 2),
      );
      const status = runTsc(
        ['--noEmit', '-p', configPath],
        `shard ${index + 1}/${shards} — ${bucket.files.length} files, ${(bucket.bytes / 1024).toFixed(0)} KiB of ${(totalBytes / 1024).toFixed(0)} KiB`,
      );
      if (status !== 0) failed = status;
    });
  } finally {
    for (const file of tempFiles) {
      try { fs.unlinkSync(file); } catch { /* best effort */ }
    }
  }
  if (failed) process.exitCode = failed;
  else console.log(`[typecheck] OK — ${files.length} files checked across ${shards} shard(s) on ${os.cpus().length} cpu(s)`);
}
