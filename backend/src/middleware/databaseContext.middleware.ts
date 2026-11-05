// ============================================================
// WMPC — Database Context Middleware (Final Request Wrapper)
// Bridges Express request → AsyncLocalStorage tenant context
// and ensures every request executes inside `withTenantContext`
// with PostgreSQL GUCs (app.tenant_id, app.user_id, etc.)
// set via `SET LOCAL` for RLS policy evaluation.
// Mount this BEFORE any route handler that touches the DB.
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { tenantContextStorage, type RequestContext } from '../config/database.js';

/**
 * Derive platform role from the authenticated user payload.
 * The JWT payload is attached by `authenticate` middleware when present.
 */
function derivePlatformRole(req: Request): string | null {
  const user = (req as unknown as { user?: { role?: string; roleName?: string; platformRole?: string } }).user;
  if (!user) return null;
  return (user.platformRole as string) || (user.roleName as string) || (user.role as string) || null;
}

/**
 * D-25 (AUTHZ-16, AUTHZ-18): request headers are NOT database authority.
 * `x-tenant-role` and `x-service-identity` used to be copied into the
 * `app.tenant_role` / `app.service_identity` GUCs, so any unauthenticated caller
 * could set `app.service_identity = 'realtime.outbox'` and widen realtime_events
 * reads. Those two fields are now set only by server code
 * (getServiceContext / runWithTenantContext) and are null for every request.
 * The realtime_events policy itself still trusts app.service_identity; changing it
 * needs a separately approved database migration (D-25 boundary).
 */
export function databaseContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const tenantId: number | null = (req as unknown as { tenantId?: number | null }).tenantId ?? null;
  const userId: number | null = (req as unknown as { user?: { userId?: number; id?: number } }).user?.userId
    ?? (req as unknown as { user?: { userId?: number; id?: number } }).user?.id
    ?? null;
  const platformRole: string | null = derivePlatformRole(req);
  const ctx: RequestContext = {
    tenantId,
    userId,
    platformRole,
    // D-25: never derived from request headers.
    tenantRole: null,
    serviceIdentity: null,
    requestId: (req.headers['x-request-id'] as string) || undefined,
  };

  // Run the remainder of the request inside the AsyncLocalStorage context.
  // Downstream code can call `getTenantContext()` / `getCurrentTenantId()`
  // and `withTenantContext()` will reuse this context for transactions.
  tenantContextStorage.run(ctx, () => next());
}

export default databaseContextMiddleware;
