import { expect } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  buildGucBindings,
  GUC_KEYS,
  RUNTIME_ROLE_STATEMENT,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { describeDb, itDb } from './dbGate.js';

/**
 * Does the tenant-identity statement actually RUN?
 *
 * Phase 7 replaced interpolated `SET LOCAL "app.tenant_id" = '<value>'`
 * strings with parameterised `set_config()` calls. The replacement shipped
 * with two placeholders and three bound parameters, so PostgreSQL rejected
 * every tenant-scoped transaction with:
 *
 *   08P01 — bind message supplies 3 parameters, but prepared statement ""
 *           requires 2
 *
 * Nothing caught it. The unit test asserted the SQL string verbatim — a
 * transcription of the bug — and the offline suite skips every
 * database-backed test, so the whole class of "does this statement execute"
 * question went unasked until CI ran the real-PostgreSQL job.
 *
 * These tests execute the bindings and read the values back. A statement
 * that cannot be prepared fails here, whatever it looks like.
 */
describeDb('tenant GUC bindings execute against real PostgreSQL', () => {
  const prisma = new PrismaClient(prismaClientOptions());

  itDb('every binding prepares, binds and applies', async () => {
    const ctx: RequestContext = {
      tenantId: 4242,
      userId: 77,
      platformRole: 'SUPER_ADMIN',
      tenantRole: 'OWNER',
      serviceIdentity: 'tenantGucExecution.test',
      requestId: undefined,
    };

    await prisma.$transaction(async (tx) => {
      const raw = tx as unknown as {
        $executeRawUnsafe: (sql: string, ...params: unknown[]) => Promise<unknown>;
        $queryRawUnsafe: <T>(sql: string, ...params: unknown[]) => Promise<T>;
      };
      await raw.$executeRawUnsafe(RUNTIME_ROLE_STATEMENT);

      // The assertion is that this does not throw: a placeholder/parameter
      // mismatch is a bind-time error, invisible to any string comparison.
      for (const binding of buildGucBindings(ctx)) {
        await raw.$executeRawUnsafe(binding.sql, ...binding.params);
      }

      const applied = await raw.$queryRawUnsafe<Array<Record<string, string>>>(
        `SELECT ${GUC_KEYS.map((key, index) => `current_setting('${key}', true) AS v${index}`).join(', ')}`,
      );
      expect(applied[0].v0).toBe('4242');
      expect(applied[0].v1).toBe('77');
      expect(applied[0].v2).toBe('SUPER_ADMIN');
      expect(applied[0].v3).toBe('OWNER');
      expect(applied[0].v4).toBe('tenantGucExecution.test');
    });
  });

  itDb('the GUCs are transaction-local, not leaked to the next statement', async () => {
    // `is_local = true` is the third argument. If it were ever bound as
    // false, tenant identity would survive past its transaction and leak
    // into whatever ran next on the same pooled connection.
    const raw = prisma as unknown as {
      $queryRawUnsafe: <T>(sql: string) => Promise<T>;
    };
    const leaked = await raw.$queryRawUnsafe<Array<{ v: string | null }>>(
      "SELECT current_setting('app.service_identity', true) AS v",
    );
    expect(leaked[0].v === null || leaked[0].v === '' || leaked[0].v !== 'tenantGucExecution.test').toBe(true);
  });

  itDb('withTenantContext applies the identity the RLS policies read', async () => {
    // The end-to-end path every service uses. This is what was broken for
    // all 51 database-backed suites.
    const seen = await withTenantContext(
      {
        tenantId: 99,
        userId: null,
        platformRole: 'SUPER_ADMIN',
        tenantRole: null,
        serviceIdentity: 'tenantGucExecution.e2e',
        requestId: undefined,
      },
      async (dbtx) => {
        const raw = dbtx as unknown as { $queryRawUnsafe: <T>(sql: string) => Promise<T> };
        return raw.$queryRawUnsafe<Array<{ tenant: string; identity: string }>>(
          "SELECT current_setting('app.tenant_id', true) AS tenant, current_setting('app.service_identity', true) AS identity",
        );
      },
    );
    expect(seen[0].tenant).toBe('99');
    expect(seen[0].identity).toBe('tenantGucExecution.e2e');
  });
});
