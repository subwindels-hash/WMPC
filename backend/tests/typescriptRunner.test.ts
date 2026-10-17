import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { compilerHeapMiB, runTypeScript } from '../scripts/run-typescript.mjs';

const MiB = 1024 ** 2;

describe('bounded-memory TypeScript runner', () => {
  it('budgets for a container limit rather than host RAM', () => {
    expect(compilerHeapMiB({ totalMemory: 16384 * MiB, constrainedMemory: 3812 * MiB })).toBe(3328);
  });

  it('caps the normal heap at the previous 4 GiB budget on larger hosts', () => {
    expect(compilerHeapMiB({ totalMemory: 16384 * MiB, constrainedMemory: 8192 * MiB })).toBe(4096);
  });

  it('uses physical RAM when no constrained-memory API is available', () => {
    expect(compilerHeapMiB({ totalMemory: 4096 * MiB })).toBe(3584);
  });

  it('never treats a container allowance greater than host RAM as available memory', () => {
    expect(compilerHeapMiB({ totalMemory: 4096 * MiB, constrainedMemory: 16384 * MiB })).toBe(3584);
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
    expect(runTypeScript(['--noEmit', '--extendedDiagnostics'], { env, totalMemory: 4096 * MiB, spawn })).toBe(0);
    expect(spawn).toHaveBeenCalledWith(process.execPath, [
      '--max-old-space-size=3328', '--max-semi-space-size=4', '--optimize-for-size',
      expect.stringMatching(/node_modules\/typescript\/bin\/tsc$/), '--noEmit', '--extendedDiagnostics',
    ], { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' });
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
    expect(manifest.scripts.typecheck).toBe('node scripts/run-typescript.mjs --noEmit');
    expect(fs.readFileSync(path.join(root, 'infra/docker/backend.Dockerfile'), 'utf8')).toContain('COPY backend/scripts/run-typescript.mjs ./scripts/run-typescript.mjs');
  });
});
