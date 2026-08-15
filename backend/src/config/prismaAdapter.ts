// ============================================================
// WMPC — Prisma driver-adapter wiring (Prisma 6 / WASM query compiler)
//
// Prisma 6 with `engineType = "client"` uses the embedded WASM query compiler
// instead of a downloaded native libquery_engine binary. That removes the
// binaries.prisma.sh dependency entirely — the reason 31 DB-gated suites
// (522 tests) could not run — but it makes a driver adapter MANDATORY:
// the WASM compiler builds SQL, and the adapter is what actually talks to
// PostgreSQL over a socket.
//
// This module centralises that wiring. There are ~270 `new PrismaClient(prismaClientOptions())`
// call sites across src/ and tests/; rewriting each one to pass an adapter
// would be a large, regression-prone sweep for no behavioural gain. Instead
// every client is constructed through `prismaClientOptions()`, and the few
// hot paths import `basePrismaOptions`.
// ============================================================

import { PrismaPg } from '@prisma/adapter-pg';

/**
 * Build the adapter for a connection string.
 *
 * Kept as a factory (not a module-level singleton) because tests and the DR
 * tooling legitimately point at different databases within one process, and a
 * shared adapter would silently bind them all to whichever URL loaded first.
 */
export function createPgAdapter(connectionString?: string): PrismaPg {
  const url = connectionString ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set — the Prisma driver adapter needs a connection string. ' +
        'Prisma 6 with engineType="client" cannot fall back to an embedded engine.',
    );
  }
  return new PrismaPg({ connectionString: url });
}

/**
 * Standard constructor options for `new PrismaClient(...)`.
 *
 * Usage: `new PrismaClient(prismaClientOptions())`.
 */
export function prismaClientOptions(connectionString?: string) {
  return { adapter: createPgAdapter(connectionString) };
}
