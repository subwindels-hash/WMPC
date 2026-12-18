#!/usr/bin/env node
/**
 * Run the installed TypeScript compiler without changing project/check options.
 * The generated Prisma types need >3 GiB; V8's default young generation and a
 * fixed 4 GiB old heap can exhaust a 4 GiB container before collection runs.
 *
 * V8 size optimization defaults on for heaps up to 3072 MiB and off above that
 * threshold. WMPC_TSC_OPTIMIZE_FOR_SIZE=true|false explicitly overrides the
 * automatic choice. Measured cold project checks were about 35% slower with
 * that flag while saving only about 1% peak RSS, so larger-heap runs favor
 * wall-clock time. The heap bound and all TypeScript check options stay intact.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Swap available to the compiler, in MiB (Linux /proc/meminfo; 0 elsewhere).
 *
 * V8's old-space ceiling is a reservation, not a physical-RAM promise: an
 * over-budget compiler pages out and finishes slowly instead of aborting. A
 * small container with swap configured therefore does not have to fail the
 * typecheck — `npm run gate` OOM-aborted on a 3.9 GiB host with 6 GiB of swap
 * because the budget ignored it.
 */
export function availableSwapMiB() {
  try {
    const meminfo = fs.readFileSync('/proc/meminfo', 'utf8');
    const match = meminfo.match(/^SwapTotal:\s+(\d+)\s+kB/m);
    return match ? Math.floor(Number(match[1]) / 1024) : 0;
  } catch {
    return 0;
  }
}

export function compilerHeapMiB({ totalMemory, constrainedMemory = 0, override, swapMiB = 0 } = {}) {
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
  // `scripts/typecheck.mjs` builds dependency-aware declaration projects on smaller machines.
  const resident = Math.min(4096, Math.floor(limit / 1024 ** 2 * 0.95 / 64) * 64);
  // Half of any configured swap may extend the budget (a compiler that pages is
  // slow, not broken), with a 6 GiB ceiling so an enormous swap volume cannot
  // turn a type error into a multi-minute thrash. Without swap the previous
  // behaviour is unchanged, including the 4 GiB cap for larger hosts.
  const swapAllowance = swapMiB > 0 ? Math.floor((swapMiB * 0.5) / 64) * 64 : 0;
  return Math.max(512, Math.min(6144, resident + swapAllowance));
}

export function runTypeScript(args, {
  env = process.env,
  totalMemory = os.totalmem(),
  constrainedMemory = process.constrainedMemory?.() ?? 0,
  swapMiB = availableSwapMiB(),
  spawn = spawnSync,
} = {}) {
  const heap = compilerHeapMiB({ totalMemory, constrainedMemory, override: env.WMPC_TSC_HEAP_MB, swapMiB });
  const sizeOptimizationOverride = env.WMPC_TSC_OPTIMIZE_FOR_SIZE;
  const sizeOptimization = sizeOptimizationOverride === undefined
    ? (heap <= 3072 ? 'true' : 'false')
    : sizeOptimizationOverride;
  if (sizeOptimization !== 'true' && sizeOptimization !== 'false') {
    throw new Error('WMPC_TSC_OPTIMIZE_FOR_SIZE must be either true or false');
  }
  const optimizationSource = sizeOptimizationOverride === undefined ? 'auto' : 'override';
  console.log(`[typescript] ${heap} MiB old-space budget; unchanged project checks; size optimization ${sizeOptimization} (${optimizationSource})`);
  const v8Args = [`--max-old-space-size=${heap}`, '--max-semi-space-size=4'];
  if (sizeOptimization === 'true') v8Args.push('--optimize-for-size');
  const result = spawn(process.execPath, [
    ...v8Args,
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
