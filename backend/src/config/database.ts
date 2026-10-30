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

/**
 * The tenant of the caller, when the current AsyncLocalStorage context was
 * established by the authentication middleware for that same user.
 *
 * `authenticate`/`optionalAuthenticate` already read the caller's own user row
 * (account status, role, tenant) and record its tenant in the request context.
 * Service helpers that only need to re-derive "which tenant does this user
 * belong to" can therefore reuse that value instead of opening a second
 * identity transaction per request. The value comes from the same row, in the
 * same request — this is a de-duplication of identical reads, not a relaxation
 * of the tenant boundary. Returns null when no authenticated request context
 * exists (background jobs, platform/SUPER_ADMIN contexts, other users), in
 * which case callers must fall back to reading the row.
 */
export function requestTenantForUser(userId: number): number | null {
  const ctx = tenantContextStorage.getStore();
  if (!ctx || ctx.userId !== userId) return null;
  // SUPER_ADMIN requests may deliberately operate under a tenant header that
  // is not their own home tenant; never shortcut those — they keep the
  // record-derived resolution path.
  if (ctx.platformRole === 'SUPER_ADMIN') return null;
  return ctx.tenantId ?? null;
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

/**
 * Clamp a GUC value to a sane length.
 *
 * This is a HYGIENE limit, not a security boundary. Quote escaping used to
 * live here and was unsound: it doubled `'` and then truncated to 128 chars,
 * so a value whose escaped form straddled the boundary was cut between the
 * two quotes of a `''` pair and emitted an unterminated SQL literal. Proven
 * 2026-09-27 against PostgreSQL 17 with 127 × 'a' + a single quote:
 *
 *   ERROR: unterminated quoted string at or near "'aaa…a''"
 *
 * Every transaction opened with such a context failed. Only upstream typing
 * (numeric tenant/user ids, enum-derived roles) kept it unreachable — the
 * sanitiser itself never made it safe, which is the wrong thing to rely on.
 *
 * Values are no longer interpolated at all; see buildSetLocalStatements.
 */
function clampGucValue(v: string | number | null): string {
  if (v === null || v === undefined) return '';
  return String(v).slice(0, 128);
}

// Build the statements that establish the request's database identity.
//
// `app.tenant_id` and friends are read by every RLS policy, so the way they
// are set IS the isolation mechanism. They are therefore set with
// `set_config($1, $2, $3)` — a fully parameterised call — rather than building
// `SET LOCAL "app.tenant_id" = '<value>'` strings. SET does not accept bind
// parameters; set_config() does, and is exactly equivalent ($3 = is_local, local to
// the transaction). No user-influenced value is ever concatenated into SQL,
// so quoting bugs in this file cannot become isolation or availability bugs.
//
// `SET LOCAL ROLE` cannot be parameterised, but "wmpc_runtime" is a compile-
// time constant with no input path, and it must run first so that the
// policies are evaluated against the runtime role.
export const RUNTIME_ROLE_STATEMENT = 'SET LOCAL ROLE "wmpc_runtime"';

/**
 * Role name applied at the start of every managed transaction. Kept separate
 * from {@link RUNTIME_ROLE_STATEMENT} (which tests pin verbatim) so the
 * single-round-trip batch below can switch role through `set_config('role',…)`
 * — the parameterised equivalent of `SET LOCAL ROLE`.
 */
export const RUNTIME_ROLE_NAME = 'wmpc_runtime';

export const GUC_KEYS = [
  'app.tenant_id',
  'app.user_id',
  'app.platform_role',
  'app.tenant_role',
  'app.service_identity',
] as const;

export interface GucBinding {
  sql: string;
  params: [string, string, boolean];
}

export function buildGucBindings(ctx: RequestContext): GucBinding[] {
  const values: Record<(typeof GUC_KEYS)[number], string | number | null> = {
    'app.tenant_id': ctx.tenantId ?? '',
    'app.user_id': ctx.userId ?? '',
    'app.platform_role': ctx.platformRole ?? '',
    'app.tenant_role': ctx.tenantRole ?? '',
    'app.service_identity': ctx.serviceIdentity ?? '',
  };
  return GUC_KEYS.map((key) => ({
    // $3 is the `is_local` flag. It was written as a literal `true` while
    // three parameters were still being bound, so Postgres rejected every
    // transaction with 08P01 "bind message supplies 3 parameters, but
    // prepared statement requires 2". Nothing caught it: the unit test
    // asserted this string verbatim rather than that it could execute, and
    // the offline suite skips every database-backed test.
    sql: 'SELECT set_config($1, $2, $3)',
    params: [key, clampGucValue(values[key]), true],
  }));
}

/**
 * Single-statement form of the full transaction identity setup: role switch
 * plus all five tenant GUCs in ONE parameterised SELECT.
 *
 * The previous implementation issued `SET LOCAL ROLE` and then one
 * `set_config` per GUC — six sequential network round trips on EVERY
 * transaction (every authenticated request and most service calls). On a
 * remote database each round trip is a real RTT, so this collapses that
 * overhead to a single flight. `set_config('role', …, true)` is the
 * documented parameterised equivalent of `SET LOCAL ROLE` and is scoped to
 * the transaction exactly like the GUCs (is_local = true).
 */
export interface GucBatch {
  sql: string;
  params: string[];
}

export function buildGucBatch(ctx: RequestContext): GucBatch {
  const values: Record<(typeof GUC_KEYS)[number], string | number | null> = {
    'app.tenant_id': ctx.tenantId ?? '',
    'app.user_id': ctx.userId ?? '',
    'app.platform_role': ctx.platformRole ?? '',
    'app.tenant_role': ctx.tenantRole ?? '',
    'app.service_identity': ctx.serviceIdentity ?? '',
  };
  const pairs: Array<[string, string]> = [
    ['role', RUNTIME_ROLE_NAME],
    ...GUC_KEYS.map((key) => [key, clampGucValue(values[key])] as [string, string]),
  ];
  const selectors = pairs
    .map((_, index) => `set_config($${index * 2 + 1}, $${index * 2 + 2}, true)`)
    .join(', ');
  return {
    sql: `SELECT ${selectors}`,
    params: pairs.flatMap(([key, value]) => [key, value]),
  };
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
        const raw = tx as unknown as {
          $executeRawUnsafe: (sql: string, ...params: unknown[]) => Promise<unknown>;
        };
        // One parameterised round trip: role switch + all tenant GUCs. Every
        // value (including the compile-time-constant role name) travels as a
        // bind parameter; nothing user-derived is concatenated into SQL.
        const batch = buildGucBatch(ctx);
        await raw.$executeRawUnsafe(batch.sql, ...batch.params);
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
