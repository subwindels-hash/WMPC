#!/usr/bin/env node
/**
 * Run the installed TypeScript compiler without changing project/check options.
 * The generated Prisma types need >3 GiB; V8's default young generation and a
 * fixed 4 GiB old heap can exhaust a 4 GiB container before collection runs.
 */
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function compilerHeapMiB({ totalMemory, constrainedMemory = 0, override } = {}) {
  if (override !== undefined) {
    if (!/^\d+$/.test(override) || Number(override) < 512 || Number(override) > 65536) {
      throw new Error('WMPC_TSC_HEAP_MB must be an integer between 512 and 65536 MiB');
    }
    return Number(override);
  }
  const limit = constrainedMemory > 0 ? Math.min(totalMemory, constrainedMemory) : totalMemory;
  if (!Number.isFinite(limit) || limit <= 0) throw new Error('Could not determine the compiler memory budget');
  // Leave headroom for native/young-generation memory and the OS, and cap the
  // budget at the existing 4 GiB ceiling.
  //
  // The fraction moved from 0.875 to 0.95 in Session 40: the security/identity
  // module (7 new Prisma models, 8 new services) grew the program past the old
  // 3328 MiB budget on a 3.9 GiB host, which surfaced as an OOM abort rather
  // than a type error. `WMPC_TSC_HEAP_MB` still overrides this, and
  // `scripts/typecheck.mjs` can shard the program on smaller machines.
  return Math.max(512, Math.min(4096, Math.floor(limit / 1024 ** 2 * 0.95 / 64) * 64));
}

export function runTypeScript(args, {
  env = process.env,
  totalMemory = os.totalmem(),
  constrainedMemory = process.constrainedMemory?.() ?? 0,
  spawn = spawnSync,
} = {}) {
  const heap = compilerHeapMiB({ totalMemory, constrainedMemory, override: env.WMPC_TSC_HEAP_MB });
  console.log(`[typescript] ${heap} MiB old-space budget; unchanged project checks`);
  const result = spawn(process.execPath, [
    `--max-old-space-size=${heap}`,
    '--max-semi-space-size=4',
    '--optimize-for-size',
    path.join(backendRoot, 'node_modules/typescript/bin/tsc'),
    ...args,
  ], { cwd: backendRoot, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.signal) console.error(`[typescript] compiler terminated by ${result.signal}`);
  return result.status ?? 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = runTypeScript(process.argv.slice(2));
  } catch (error) {
    console.error(`[typescript] ${error.message}`);
    process.exitCode = 1;
  }
}
