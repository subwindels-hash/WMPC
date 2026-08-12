import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 20000,
    hookTimeout: 20000,
    // Forks-pool workers run many test files sequentially in one process and
    // vite-node does not fully release per-file module graphs between files.
    // With 664 generated Prisma models (~12 MB per PrismaClient) the default
    // ~2 GB V8 heap limit is exceeded before the suite finishes, killing a
    // worker ("Worker exited unexpectedly", V8 FatalProcessOutOfMemory).
    // Raising the worker heap to 3 GB keeps the full 169-file suite green on
    // standard CI runners (GitHub-hosted: 7 GB RAM).
    pool: 'forks',
    poolOptions: {
      forks: {
        execArgv: ['--max-old-space-size=3072'],
      },
    },
  },
});
