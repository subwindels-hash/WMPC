/**
 * WMPC WINDELS Integration Gateway — middleware.
 *
 * Adds service authentication (machine JWT), capability authorization,
 * correlation-id handling and tenant/user-context validation for the WINDELS
 * integration. WMPC independently verifies authorization — a user/tenant id
 * supplied by WINDELS is validated against the authenticated service and the
 * WMPC user/tenant registry, never trusted blindly.
 */
import { Request, Response, NextFunction } from 'express';
import { createError } from './errorHandler.js';
import { verifyServiceToken, assertCapability, type ServiceIdentity } from '../services/windels/windels.auth.service.js';
import { WINDELS_HEADERS, type WindelsCapability } from '../services/windels/windels.constants.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { getTenantContext, tenantContextStorage, withTenantContext, type RequestContext } from '../config/database.js';
import { authIdentityContext } from '../services/auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      serviceIdentity?: ServiceIdentity;
      correlationId?: string;
      /** WINDELS-supplied user id, validated against WMPC by the gateway. */
      windelsUserId?: number;
      /** Idempotency-Key header for state-changing endpoints (spec §31). */
      idempotencyKey?: string;
    }
  }
}

/** Parse a Bearer token from the Authorization header. */
function bearer(req: Request): string | undefined {
  const h = req.headers.authorization;
  if (!h || !h.startsWith('Bearer ')) return undefined;
  return h.slice('Bearer '.length).trim();
}

/** Authenticate the WINDELS service on a request. Attaches req.serviceIdentity. */
export async function authenticateWindelsService(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = bearer(req);
    if (!token) throw createError(401, 'UNAUTHORIZED', 'Missing WINDELS service token');
    req.serviceIdentity = verifyServiceToken(token);
    next();
  } catch (error) {
    next(error);
  }
}

/**
 * Capability authorization factory. Example: requireCapability('cart:read').
 * Only operates when a service identity is present.
 */
export function requireCapability(capability: WindelsCapability) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.serviceIdentity) throw createError(401, 'UNAUTHORIZED', 'WINDELS service not authenticated');
      assertCapability(req.serviceIdentity.scope, capability);
      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Correlation middleware: reads/creates request_id and correlation_id, attaches
 * them to the request and to response headers so a WINDELS request can be traced
 * end-to-end through WMPC → payment → order → ledger.
 */
export function windelsCorrelation(req: Request, res: Response, next: NextFunction): void {
  const rid = (req.headers[WINDELS_HEADERS.requestId] as string) || `req_${Math.random().toString(36).slice(2, 12)}`;
  const cid = (req.headers[WINDELS_HEADERS.correlationId] as string) || rid;
  req.correlationId = cid;
  res.setHeader(WINDELS_HEADERS.requestId, rid);
  res.setHeader(WINDELS_HEADERS.correlationId, cid);
  (req as Request & { requestId?: string }).requestId = rid;
  next();
}

/**
 * Idempotency middleware for state-changing WINDELS endpoints. Reads the
 * `Idempotency-Key` header (optional — endpoints enforce presence where the
 * operation is financial) and attaches it to the request; the gateway service
 * replays the cached result for duplicate keys within the TTL, and the
 * underlying WMPC services add DB-level unique guards.
 */
export function windelsIdempotency(req: Request, _res: Response, next: NextFunction): void {
  const raw = req.headers['idempotency-key'];
  if (raw) {
    const value = (Array.isArray(raw) ? raw[0] : raw).trim().slice(0, 200);
    if (value) req.idempotencyKey = value;
  }
  next();
}

function continueWithWindelsRequestContext(req: Request, next: NextFunction): void {
  const current = getTenantContext();
  const context: RequestContext = {
    tenantId: req.tenantId ?? current?.tenantId ?? null,
    userId: req.windelsUserId ?? current?.userId ?? null,
    platformRole: current?.platformRole ?? null,
    tenantRole: current?.tenantRole ?? null,
    serviceIdentity: 'windels.gateway',
    requestId: (req as Request & { requestId?: string }).requestId ?? current?.requestId,
  };
  // databaseContextMiddleware runs before the WINDELS machine-auth guard.
  // Re-enter ALS after the guard has validated/derived the user tenant so
  // every downstream service sees the trusted context, not the pre-guard NULL.
  tenantContextStorage.run(context, () => next());
}

/**
 * Tenant + user context guard. Validates that:
 *   - the X-Tenant-ID header refers to an ACTIVE tenant, and
 *   - any WINDELS-supplied user id refers to an ACTIVE WMPC user.
 * Never trusts a user id without validating it against WMPC's registry.
 */
export async function windelsTenantUserGuard(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const tenantHeader = req.headers[WINDELS_HEADERS.tenantId];
    if (tenantHeader) {
      const raw = Array.isArray(tenantHeader) ? tenantHeader[0] : tenantHeader;
      const parsed = Number(raw);
      if (Number.isNaN(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        throw createError(400, 'VALIDATION_ERROR', 'Invalid X-WMPC-Tenant-Id header');
      }
      const t = await prisma.tenant.findUnique({ where: { id: parsed }, select: { id: true, status: true } });
      if (!t || t.status !== 'ACTIVE') throw createError(403, 'FORBIDDEN', 'Tenant not found or inactive');
      (req as Request & { tenantId?: number | null }).tenantId = t.id;
    }

    const userHeader = req.headers[WINDELS_HEADERS.userId];
    if (userHeader) {
      const raw = Array.isArray(userHeader) ? userHeader[0] : userHeader;
      const parsed = Number(raw);
      if (Number.isNaN(parsed) || parsed <= 0 || !Number.isInteger(parsed)) {
        throw createError(400, 'VALIDATION_ERROR', 'Invalid X-WMPC-User-Id header');
      }
      // Module 12 — platform identity read (WINDELS supplies a WMPC user
      // id; the row must resolve regardless of any tenant header).
      // Module 16 — record-derived tenant: when WINDELS omits the tenant
      // header, derive req.tenantId from the user's OWN tenant_id so the
      // ambient GUC scopes user-owned rows correctly post-FORCE (a NULL
      // GUC would return zero rows for tenant-attributed users).
      const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
        dbtx.user.findUnique({ where: { id: parsed }, select: { id: true, account_status: true, tenant_id: true } }),
      );
      if (!u || u.account_status !== 'ACTIVE') throw createError(403, 'FORBIDDEN', 'WINDELS-supplied user is not an active WMPC user');
      const reqWithTenant = req as Request & { tenantId?: number | null };
      if (
        reqWithTenant.tenantId != null &&
        reqWithTenant.tenantId !== u.tenant_id
      ) {
        throw createError(403, 'FORBIDDEN', 'WINDELS user does not belong to the requested tenant');
      }
      req.windelsUserId = u.id;
      if (reqWithTenant.tenantId == null && u.tenant_id != null) {
        reqWithTenant.tenantId = u.tenant_id;
      }
    }
    continueWithWindelsRequestContext(req, next);
  } catch (error) {
    next(error);
  }
}

/** Resolve the acting WMPC user for a WINDELS request (header user or throw). */
export function actingUserId(req: Request): number {
  if (!req.windelsUserId) throw createError(403, 'FORBIDDEN', 'A verified user id is required for this operation');
  return req.windelsUserId;
}
