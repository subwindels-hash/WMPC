import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { compilerHeapMiB, runTypeScript } from '../scripts/run-typescript.mjs';

const MiB = 1024 ** 2;

// Session 40 moved the headroom fraction from 0.875 to 0.95: the
// security/identity module grew the program past the old 3328 MiB budget on a
// 3.9 GiB host, which surfaced as an OOM abort instead of a type error (see the
// comment on compilerHeapMiB). The intent of every case below is unchanged —
// budget for the CONTAINER limit, fall back to physical RAM, never trust a
// container allowance larger than the host, honour an operator override — only
// the numbers the fraction derives have moved:
//   floor(3812 * 0.95 / 64) * 64 = 3584   (was 3328 at 0.875)
//   floor(4096 * 0.95 / 64) * 64 = 3840   (was 3584 at 0.875)
// The 4 GiB ceiling case is untouched, which is why only these three moved.
describe('bounded-memory TypeScript runner', () => {
  it('budgets for a container limit rather than host RAM', () => {
    expect(compilerHeapMiB({ totalMemory: 16384 * MiB, constrainedMemory: 3812 * MiB })).toBe(3584);
  });

  it('caps the normal heap at the previous 4 GiB budget on larger hosts', () => {
    expect(compilerHeapMiB({ totalMemory: 16384 * MiB, constrainedMemory: 8192 * MiB })).toBe(4096);
  });

  it('uses physical RAM when no constrained-memory API is available', () => {
    expect(compilerHeapMiB({ totalMemory: 4096 * MiB })).toBe(3840);
  });

  it('never treats a container allowance greater than host RAM as available memory', () => {
    // Still bounded by the 4096 MiB HOST, not the 16384 MiB allowance: the
    // budget is 3840, not the 15564 an unbounded 0.95 of the allowance would be.
    expect(compilerHeapMiB({ totalMemory: 4096 * MiB, constrainedMemory: 16384 * MiB })).toBe(3840);
  });

  it('extends the budget into configured swap so a small host can still typecheck', () => {
    // 3.9 GiB resident * 0.95 -> 3712, plus half of a 6 GiB swap (3072) = 6784,
    // capped at the 6144 ceiling. Without swap this stays 3712 (see the next
    // case), so the change only ever adds headroom.
    const totalMemory = 3939 * MiB;
    expect(compilerHeapMiB({ totalMemory, swapMiB: 0 })).toBe(3712);
    expect(compilerHeapMiB({ totalMemory, swapMiB: 6143 })).toBe(6144);
  });

  it('never exceeds the 6 GiB ceiling, however much swap exists', () => {
    expect(compilerHeapMiB({ totalMemory: 8192 * MiB, swapMiB: 65536 })).toBe(6144);
  });

  it('accepts an explicit operator heap override', () => {
    expect(compilerHeapMiB({ totalMemory: 8192 * MiB, override: '6144' })).toBe(6144);
  });

  it.each(['', 'NaN', '4096 --noCheck', '-1', '65537'])('rejects invalid overrides (%s)', override => {
    expect(() => compilerHeapMiB({ totalMemory: 8192 * MiB, override })).toThrow('WMPC_TSC_HEAP_MB');
  });

  it('refuses an unknown memory limit rather than building an invalid command', () => {
    expect(() => compilerHeapMiB({ totalMemory: 0 })).toThrow('memory budget');
  });

  it('forwards the real compiler, project settings and diagnostics without weakening checks', () => {
    const spawn = vi.fn(() => ({ status: 0 }));
    const env = { WMPC_TSC_HEAP_MB: '3328' };
    expect(runTypeScript(['--noEmit', '--extendedDiagnostics'], { env, totalMemory: 4096 * MiB, swapMiB: 0, spawn })).toBe(0);
    expect(spawn).toHaveBeenCalledWith(process.execPath, [
      '--max-old-space-size=3328', '--max-semi-space-size=4',
      expect.stringMatching(/node_modules[\\/]typescript[\\/]bin[\\/]tsc$/), '--noEmit', '--extendedDiagnostics',
    ], { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' });
  });

  it('honors an explicit size-optimization override above the automatic threshold', () => {
    const spawn = vi.fn(() => ({ status: 0 }));
    const env = { WMPC_TSC_HEAP_MB: '3328', WMPC_TSC_OPTIMIZE_FOR_SIZE: 'true' };
    expect(runTypeScript(['--noEmit'], { env, totalMemory: 4096 * MiB, swapMiB: 0, spawn })).toBe(0);
    expect(spawn).toHaveBeenCalledWith(process.execPath, [
      '--max-old-space-size=3328', '--max-semi-space-size=4', '--optimize-for-size',
      expect.stringMatching(/node_modules[\\/]typescript[\\/]bin[\\/]tsc$/), '--noEmit',
    ], { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' });
  });

  it('automatically retains size optimization for a constrained 2 GiB heap', () => {
    const spawn = vi.fn(() => ({ status: 0 }));
    const env = { WMPC_TSC_HEAP_MB: '2048' };
    expect(runTypeScript(['--noEmit'], { env, totalMemory: 4096 * MiB, swapMiB: 0, spawn })).toBe(0);
    expect(spawn).toHaveBeenCalledWith(process.execPath, [
      '--max-old-space-size=2048', '--max-semi-space-size=4', '--optimize-for-size',
      expect.stringMatching(/node_modules[\\/]typescript[\\/]bin[\\/]tsc$/), '--noEmit',
    ], { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' });
  });

  it('keeps size optimization at the measured 3072 MiB payment-tier boundary', () => {
    const spawn = vi.fn(() => ({ status: 0 }));
    const env = { WMPC_TSC_HEAP_MB: '3072' };
    expect(runTypeScript(['--noEmit'], { env, totalMemory: 4096 * MiB, swapMiB: 0, spawn })).toBe(0);
    expect(spawn).toHaveBeenCalledWith(process.execPath, [
      '--max-old-space-size=3072', '--max-semi-space-size=4', '--optimize-for-size',
      expect.stringMatching(/node_modules[\\/]typescript[\\/]bin[\\/]tsc$/), '--noEmit',
    ], { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' });
  });

  it('honors an explicit faster-layout override even at 2 GiB', () => {
    const spawn = vi.fn(() => ({ status: 0 }));
    const env = { WMPC_TSC_HEAP_MB: '2048', WMPC_TSC_OPTIMIZE_FOR_SIZE: 'false' };
    expect(runTypeScript(['--noEmit'], { env, totalMemory: 4096 * MiB, swapMiB: 0, spawn })).toBe(0);
    expect(spawn).toHaveBeenCalledWith(process.execPath, [
      '--max-old-space-size=2048', '--max-semi-space-size=4',
      expect.stringMatching(/node_modules[\\/]typescript[\\/]bin[\\/]tsc$/), '--noEmit',
    ], { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' });
  });

  it.each(['yes', '', null])('rejects ambiguous size-optimization settings (%s) instead of silently changing compiler behavior', value => {
    expect(() => runTypeScript([], {
      totalMemory: 4096 * MiB,
      env: { WMPC_TSC_OPTIMIZE_FOR_SIZE: value },
      spawn: vi.fn(),
    })).toThrow('WMPC_TSC_OPTIMIZE_FOR_SIZE');
  });

  it('keeps compiler failures and signals nonzero', () => {
    expect(runTypeScript([], { totalMemory: 4096 * MiB, env: {}, spawn: () => ({ status: 2 }) })).toBe(2);
    expect(runTypeScript([], { totalMemory: 4096 * MiB, env: {}, spawn: () => ({ status: null, signal: 'SIGKILL' }) })).toBe(1);
  });

  it('does not report success if the compiler could not be launched', () => {
    expect(() => runTypeScript([], { totalMemory: 4096 * MiB, env: {}, spawn: () => ({ error: new Error('launch failed') }) })).toThrow('launch failed');
  });

  it('ships the runner to the container build and both normal npm commands', () => {
    const root = path.resolve(__dirname, '../..');
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'backend/package.json'), 'utf8'));
    expect(manifest.scripts.build).toBe('node scripts/run-typescript.mjs');
    expect(manifest.scripts.typecheck).toBe('node scripts/typecheck.mjs');
    expect(manifest.scripts['typecheck:single']).toBe('node scripts/run-typescript.mjs --noEmit');
    expect(manifest.scripts['typecheck:project']).toBe('node scripts/typecheck.mjs');
    expect(fs.readFileSync(path.join(root, 'infra/docker/backend.Dockerfile'), 'utf8')).toContain('COPY backend/scripts/run-typescript.mjs ./scripts/run-typescript.mjs');
  });
});
