// ============================================================
// WMPC — Tenant-aware Database Context (Shared Foundation)
// Provides request-scoped tenant context via AsyncLocalStorage,
// Prisma transaction routing with SET LOCAL for PostgreSQL RLS,
// and post-commit hooks. The single authoritative tenant isolation
// entry-point for every request.
// ============================================================

import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from './prismaAdapter.js';

// ------------------------------------------------------------------
// Context shape — mirrors the fields set as Postgres GUCs:
//   app.tenant_id, app.user_id, app.platform_role, app.tenant_role, app.service_identity
// ------------------------------------------------------------------

export interface TenantContext {
  tenantId: number | null;
  userId: number | null;
  platformRole: string | null;
  tenantRole: string | null;
  serviceIdentity: string | null;
}

export interface RequestContext extends TenantContext {
  requestId?: string;
}

// ------------------------------------------------------------------
// AsyncLocalStorage singleton — the request context carrier
// ------------------------------------------------------------------

export const tenantContextStorage = new AsyncLocalStorage<RequestContext>();

export function getTenantContext(): RequestContext | undefined {
  return tenantContextStorage.getStore();
}

export function getCurrentTenantId(): number | null {
  return getTenantContext()?.tenantId ?? null;
}

export function getCurrentUserId(): number | null {
  return getTenantContext()?.userId ?? null;
}

// ------------------------------------------------------------------
// Prisma client singleton (tenancy-unaware base client)
// In request handlers use `getTenantPrisma()` or `withTenantContext`
// to obtain a transaction-scoped client with GUCs set.
// ------------------------------------------------------------------

let basePrisma: PrismaClient | null = null;

export function getBasePrisma(): PrismaClient {
  if (!basePrisma) basePrisma = new PrismaClient(prismaClientOptions());
  return basePrisma;
}

// Export a default `prisma` for services that have not yet migrated
// to the tenancy-aware helpers. These call sites remain functional
// but do NOT enforce tenant isolation until they adopt `withTenantTx`.
export const prisma = getBasePrisma();

// ------------------------------------------------------------------
// Run a callback inside a tenant context (for tests / workers / seeds)
// ------------------------------------------------------------------

export function runWithTenantContext<T>(ctx: RequestContext, fn: () => T): T {
  return tenantContextStorage.run(ctx, fn);
}

// ------------------------------------------------------------------
// GUC helpers — sanitize and emit SET LOCAL statements
// All values are coerced to safe SQL literals (digits / identifiers).
// ------------------------------------------------------------------

function sanitizeGucValue(v: string | number | null): string {
  if (v === null || v === undefined) return '';
  const s = String(v).replace(/'/g, "''").replace(/;/g, '');
  return s.slice(0, 128);
}

// Build the SET LOCAL statements for the current context.
// Uses `app.tenant_id` etc. — read by PostgreSQL RLS policies
// defined in the additive RLS migration.
// `SET LOCAL ROLE "wmpc_runtime"` is issued first so that
// table-level RLS policies are evaluated against the runtime role.
function buildSetLocalStatements(ctx: RequestContext): string[] {
  const stmts: string[] = [];
  stmts.push(`SET LOCAL ROLE "wmpc_runtime"`);
  stmts.push(`SET LOCAL "app.tenant_id" = '${sanitizeGucValue(ctx.tenantId ?? '')}'`);
  stmts.push(`SET LOCAL "app.user_id" = '${sanitizeGucValue(ctx.userId ?? '')}'`);
  stmts.push(`SET LOCAL "app.platform_role" = '${sanitizeGucValue(ctx.platformRole ?? '')}'`);
  stmts.push(`SET LOCAL "app.tenant_role" = '${sanitizeGucValue(ctx.tenantRole ?? '')}'`);
  stmts.push(`SET LOCAL "app.service_identity" = '${sanitizeGucValue(ctx.serviceIdentity ?? '')}'`);
  return stmts;
}

// ------------------------------------------------------------------
// Tenant-scoped transaction helper
// Wraps `prisma.$transaction` with GUC setup and post-commit hooks.
// Supports nested reuse: if already inside a transaction, reuses it.
// ------------------------------------------------------------------

type PostCommitHook = () => Promise<void> | void;

const postCommitHooksStorage = new AsyncLocalStorage<PostCommitHook[]>();

export function onPostCommit(fn: PostCommitHook): void {
  const hooks = postCommitHooksStorage.getStore();
  if (hooks) hooks.push(fn);
}

// Internal: execute callback inside a Prisma interactive transaction
// with GUCs applied.
async function executeInTx<T>(
  client: PrismaClient,
  ctx: RequestContext,
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const hooks: PostCommitHook[] = [];
  return postCommitHooksStorage.run(hooks, async () => {
    const result = await (client as unknown as { $transaction: (fn: (tx: Prisma.TransactionClient) => Promise<T>, opts?: unknown) => Promise<T> }).$transaction(
      async (tx: Prisma.TransactionClient) => {
        const stmts = buildSetLocalStatements(ctx);
        for (const sql of stmts) {
          // Use $executeRawUnsafe with already-sanitized literals — no user input interpolation beyond ctx fields.
          await (tx as unknown as { $executeRawUnsafe: (sql: string) => Promise<unknown> }).$executeRawUnsafe(sql);
        }
        return callback(tx);
      },
      { maxWait: 5000, timeout: 15000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    // Post-commit hooks fire only after successful commit
    for (const hook of hooks) {
      try {
        await hook();
      } catch (e) {
        console.error('[database] post-commit hook failed:', (e as Error).message);
      }
    }
    return result;
  });
}

// Public helper: run callback with tenant context and transaction.
// If already inside a managed transaction (detected via AsyncLocalStorage),
// reuses the existing tx to avoid nested transaction conflicts.
//
// NOTE (2026-08-15): the previous implementation fell back to a MODULE-LEVEL
// `activeTx` when no ALS scope existed. Concurrent top-level calls (e.g. two
// requests, or Promise.all in a worker) then shared one transaction across
// call chains — cross-request bleed and "Transaction already closed" errors.
// Transaction reuse is now strictly ALS-scoped: only callbacks nested inside
// an existing `withTenantContext` callback see the outer tx.
const activeTxStorage = new AsyncLocalStorage<Prisma.TransactionClient>();

export async function withTenantContext<T>(
  ctx: RequestContext,
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const existing = activeTxStorage.getStore();
  if (existing) {
    // Already inside a transaction — reuse it (no new SET LOCAL needed,
    // GUCs are already scoped to the outer transaction)
    return callback(existing);
  }
  const client = getBasePrisma();
  return tenantContextStorage.run(ctx, async () => {
    return activeTxStorage.run(null as unknown as Prisma.TransactionClient, async () => {
      return executeInTx(client, ctx, async (tx) => {
        return activeTxStorage.run(tx, async () => {
          return await callback(tx);
        });
      });
    });
  });
}

/**
 * Like withTenantContext, but NEVER reuses an enclosing transaction: the
 * callback runs in its own transaction with its own GUC scope. Needed for
 * platform-scoped reads that execute inside a tenant-scoped writer (e.g.
 * the platform-global service catalog read during purchase) — reusing the
 * outer tenant GUC would hide NULL-tenant platform rows under RLS.
 */
export async function withFreshTenantContext<T>(
  ctx: RequestContext,
  callback: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return tenantContextStorage.run(ctx, async () =>
    activeTxStorage.run(null as unknown as Prisma.TransactionClient, async () =>
      executeInTx(getBasePrisma(), ctx, callback)
    )
  );
}

// ------------------------------------------------------------------
// Convenience: get a Prisma client scoped to the current request
// For read-only paths that do not need a transaction, returns
// the base client (RLS still evaluates GUCs set per-transaction for writes).
// Write paths MUST use `withTenantContext`.
// ------------------------------------------------------------------

export function getTenantPrisma(): PrismaClient | Prisma.TransactionClient {
  const tx = activeTxStorage.getStore();
  if (tx) return tx as unknown as PrismaClient;
  return getBasePrisma();
}

// ------------------------------------------------------------------
// Helper: attach tenant_id to a create/update payload automatically
// Used by services to ensure new rows are tenant-attributed without
// trusting the client payload. Pass-through if tenantId is null
// (platform-level operations).
// ------------------------------------------------------------------

export function withTenantId<T extends Record<string, unknown>>(data: T): T & { tenant_id?: number | null } {
  const ctx = getTenantContext();
  if (ctx?.tenantId != null && (data as Record<string, unknown>).tenant_id === undefined) {
    return { ...data, tenant_id: ctx.tenantId } as T & { tenant_id: number };
  }
  return data as T & { tenant_id?: number | null };
}

// ------------------------------------------------------------------
// Service-scope context resolution (module 8 — FORCE RLS adoption)
// Request handlers inherit the ALS context populated by
// databaseContextMiddleware — the ambient request context ALWAYS wins
// (X-Tenant-ID header authority; overrides never apply to requests).
// Background jobs / queue workers / reconciliation tasks run WITHOUT an
// ambient request context — for those the caller passes a service
// identity plus, where the engine call carries an explicit tenant
// (e.g. paymentIntentEngine.createPaymentIntent({ tenantId })), a tenant
// override so the GUC is scoped for that tenant. Service-to-service
// trust: overrides apply only when no ambient request context exists.
// Under ENABLE-not-FORCE today this is inert; it becomes load-bearing
// when tables flip to FORCE RLS.
// ------------------------------------------------------------------
export function getServiceContext(serviceIdentity?: string, overrides?: Partial<TenantContext>): RequestContext {
  const ambient = getTenantContext();
  if (ambient) return ambient;
  return {
    tenantId: overrides?.tenantId ?? null,
    userId: overrides?.userId ?? null,
    platformRole: overrides?.platformRole ?? null,
    tenantRole: overrides?.tenantRole ?? null,
    serviceIdentity: serviceIdentity ?? overrides?.serviceIdentity ?? null,
    requestId: undefined,
  };
}

// ------------------------------------------------------------------
// Utility for tests: clear context
// ------------------------------------------------------------------

export function clearTenantContext(): void {
  // No-op — AsyncLocalStorage is request-scoped; tests should use runWithTenantContext
}

export default prisma;
