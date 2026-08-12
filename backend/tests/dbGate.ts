import { describe } from 'vitest';

/**
 * WMPC DB-integration suites are gated behind WMPC_RUN_DB_TESTS=1.
 *
 * The sandbox has no PostgreSQL/Docker, and the repo certification stance
 * (PRODUCTION_READINESS.md §3) requires staging evidence — these suites
 * are the integration evidence collectors. Offline they are SKIPPED (not
 * faked); on staging with a real DATABASE_URL they run for real:
 *
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npm test
 */
export const describeDb: typeof describe = process.env.WMPC_RUN_DB_TESTS === '1'
  ? describe
  : describe.skip;
