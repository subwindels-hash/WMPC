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
 * Extract tenant_role / service_identity for future fine-grained RLS.
 * Currently platformRole is primary; tenantRole/serviceIdentity are
 * extension points for service-to-service calls.
 */
export function databaseContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const tenantId: number | null = (req as unknown as { tenantId?: number | null }).tenantId ?? null;
  const userId: number | null = (req as unknown as { user?: { userId?: number; id?: number } }).user?.userId
    ?? (req as unknown as { user?: { userId?: number; id?: number } }).user?.id
    ?? null;
  const platformRole: string | null = derivePlatformRole(req);
  const tenantRole: string | null = (req.headers['x-tenant-role'] as string) || null;
  const serviceIdentity: string | null = (req.headers['x-service-identity'] as string) || null;

  const ctx: RequestContext = {
    tenantId,
    userId,
    platformRole,
    tenantRole,
    serviceIdentity,
    requestId: (req.headers['x-request-id'] as string) || undefined,
  };

  // Run the remainder of the request inside the AsyncLocalStorage context.
  // Downstream code can call `getTenantContext()` / `getCurrentTenantId()`
  // and `withTenantContext()` will reuse this context for transactions.
  tenantContextStorage.run(ctx, () => next());
}

export default databaseContextMiddleware;
