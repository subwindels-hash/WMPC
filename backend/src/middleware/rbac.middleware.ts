import { Request, Response, NextFunction } from 'express';
import { createError } from './errorHandler.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { authIdentityContext } from '../services/auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

type RoleName = 'SUPER_ADMIN' | 'ADMIN' | 'CONTROL_ADMIN' | 'LOGISTICS_COUNTRY_ADMIN' | 'VENDOR' | 'CUSTOMER' | 'DELIVERY' | 'CASHIER';

/**
 * Require one of the specified roles
 */
export function requireRoles(...allowedRoles: RoleName[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw createError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const userId = req.user.userId;

      // Fetch the user's role from DB (not just the JWT claim).
      // Module 12 — identity read is platform-level (the token already
      // proved identity; the row must resolve regardless of the request
      // tenant header, and roles/permissions are platform-global tables).
      const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
        dbtx.user.findUnique({
          where: { id: userId },
          select: {
            tenant_id: true,
            role: {
              select: { name: true },
            },
          },
        }),
      );

      if (!user) {
        throw createError(401, 'UNAUTHORIZED', 'User not found');
      }

      const userRole = user.role.name as RoleName;
      // X-Tenant-ID is client-controlled and is resolved before authentication
      // (tenant middleware can only validate that the tenant exists). Block a
      // tenant-bound user from operating inside a different tenant by simply
      // changing the header. Platform staff have no home tenant and may scope.
      if (
        req.tenantId != null &&
        user.tenant_id != null &&
        user.tenant_id !== req.tenantId &&
        !['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(userRole)
      ) {
        throw createError(403, 'TENANT_MISMATCH', 'The requested tenant does not match your account');
      }
      if (!allowedRoles.includes(userRole)) {
        // Log the unauthorized attempt. The write is attributed to the
        // CALLER's own tenant (record-derived, like authUserWriteContext):
        // a tenant-bound user calling without an X-Tenant-ID header has a
        // NULL ambient GUC, so the previous service-context write stamped a
        // NULL tenant_id, violated the audit_logs RLS WITH CHECK, and the
        // resulting 500 masked the 403 entirely (verified against a live
        // embedded-PG staging stack: every role denial returned 500).
        // The audit write is best-effort — it must never replace the denial.
        const auditUserId = req.user.userId;
        try {
          await withTenantContext(
            {
              tenantId: user.tenant_id,
              userId: auditUserId,
              platformRole: user.tenant_id === null ? 'SUPER_ADMIN' : null,
              tenantRole: null,
              serviceIdentity: 'middleware.rbac',
              requestId: undefined,
            },
            async (dbtx) => {
              await dbtx.auditLog.create({
                data: withTenantId({
                  user_id: auditUserId,
                  role: userRole,
                  action_type: 'unauthorized_access',
                  entity_type: 'route',
                  metadata: {
                    path: req.path,
                    method: req.method,
                    requiredRoles: allowedRoles,
                  },
                  ip_address: req.ip,
                }),
              });
            },
          );
        } catch (auditError) {
          console.error('[rbac] failed to audit unauthorized access attempt', auditError);
        }
        throw createError(403, 'FORBIDDEN', 'Insufficient permissions');
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Require specific permission on a resource
 */
export function requirePermission(resource: string, action: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw createError(401, 'UNAUTHORIZED', 'Authentication required');
      }
      const userId = req.user.userId;

      // Module 12 — platform identity read (same rationale as requireRoles).
      const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
        dbtx.user.findUnique({
          where: { id: userId },
          select: {
            role: {
              select: {
                name: true,
                permissions: {
                  where: { resource, action },
                  select: { id: true },
                },
              },
            },
          },
        }),
      );

      if (!user) {
        throw createError(401, 'UNAUTHORIZED', 'User not found');
      }

      // SUPER_ADMIN bypasses all permission checks
      if (user.role.name === 'SUPER_ADMIN') {
        return next();
      }

      if (user.role.permissions.length === 0) {
        throw createError(403, 'FORBIDDEN', `Missing permission: ${resource}:${action}`);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Verify vendor owns the product they're trying to modify
 * (pattern from spec Section 10)
 */
export async function verifyVendorProductOwnership(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) {
      throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    const userId = req.user.userId;

    const productId = parseInt(req.params.product_id || req.body.product_id);
    if (isNaN(productId)) {
      throw createError(400, 'INVALID_INPUT', 'Invalid product ID');
    }

    // Module 12 — the vendor's OWN profile, keyed by the caller's userId:
    // platform identity read (a vendor acting header-less must still pass;
    // this never reads another user's profile).
    const vendorProfile = await withTenantContext(authIdentityContext(), async (dbtx) =>
      dbtx.vendorProfile.findUnique({
        where: { user_id: userId },
        select: { id: true },
      }),
    );

    if (!vendorProfile) {
      throw createError(403, 'FORBIDDEN', 'Not a vendor account');
    }

    // Product ownership check would go here when products table exists
    // For now, this is the middleware pattern per spec

    next();
  } catch (error) {
    next(error);
  }
}
