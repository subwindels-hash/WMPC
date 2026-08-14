import { describe } from 'vitest';

/**
 * WMPC DB-integration suites are gated behind WMPC_RUN_DB_TESTS=1.
 *
 * Offline they are SKIPPED (not faked); with a real DATABASE_URL and a working
 * Prisma query engine they run for real:
 *
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm test
 *
 * ---------------------------------------------------------------------------
 * Why they are still skipped here (corrected 2026-08-14)
 *
 * This gate used to say "the sandbox has no PostgreSQL/Docker". That is no
 * longer true and the stale reason was actively misleading: real PostgreSQL
 * 17.10 runs here from the embedded-postgres binaries already in devDeps, and
 * all 66 migrations, the FORCE-RLS cutover, the negative tests, the 43 read
 * probes and a full-catalog 667-table DR drill have been executed against it.
 *
 * The real blocker is narrower and lives entirely in Prisma 5.20:
 *
 *   - The client is generated offline (scripts/generate-client.mjs) because
 *     binaries.prisma.sh egress is blocked.
 *   - With `noEngine: true` the client refuses non-`prisma://` URLs:
 *       "Error validating datasource `db`: the URL must start with prisma://"
 *   - With `noEngine: false` it demands the native library engine:
 *       "libquery_engine-debian-openssl-3.0.x.so.node" not found
 *     which can only be fetched from the blocked host.
 *   - The `driverAdapters` preview feature does NOT remove that requirement on
 *     5.x — re-proven end-to-end twice (2026-08-14).
 *
 * Both failure modes were re-verified against a live database on 2026-08-14,
 * so this is a Prisma packaging constraint, not a missing-database problem.
 *
 * The fix is a Prisma 6 upgrade, which is viable offline: Prisma 6 ships the
 * PostgreSQL query compiler as embedded base64 WASM
 * (`runtime/query_compiler_bg.postgresql.wasm-base64.js`, ~2.6 MB, verified
 * present in 6.19.3) whereas 5.20 ships no query compiler at all. That removes
 * the binary download from the runtime path. It is a real migration — Prisma 6
 * restructured the generator internals this repo's offline generator depends
 * on (`getGenerators` no longer exists in `@prisma/internals`) — and so is
 * tracked as its own piece of work rather than bundled into an unrelated
 * change. See PRODUCTION_READINESS.md §3.1.
 */
export const describeDb: typeof describe = process.env.WMPC_RUN_DB_TESTS === '1'
  ? describe
  : describe.skip;
