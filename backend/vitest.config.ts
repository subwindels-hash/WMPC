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
    // Vitest 5: pool options moved to the top level (Vitest 4 removed
    // `test.poolOptions`). Same intent as before — forks pool, a 3 GB worker
    // heap, because 664 generated Prisma models (~12 MB per PrismaClient) blow
    // the default ~2 GB limit before a 269-file suite finishes.
    // Isolated BullMQ namespace: test jobs use `test-wmpc-*` queue names, so a
    // dev/production API server sharing the same Redis never consumes them (and
    // test cleanup never touches their queues). See src/queue/queue.ts.
    env: { WMPC_QUEUE_NAMESPACE: 'test' },
    // Shared-database suites must not run concurrently: several service
    // functions are global scans (processPendingWithdrawals with limit, payout
    // webhook handling, wallet snapshots), so two files running their workers
    // at once pick up each other's rows (observed in CI on 4-core runners as
    // transfer-attempt miscounts and vanishing fixture wallets). One file at a
    // time keeps the DB-gated evidence deterministic; the files themselves are
    // fast and the forks pool isolates each file's modules.
    fileParallelism: false,
    pool: 'forks',
    execArgv: ['--max-old-space-size=3072'],
  },
});
