import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/token.js';
import { createError } from './errorHandler.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, tenantContextStorage, type RequestContext } from '../config/database.js';
import { authIdentityContext } from '../services/auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

/**
 * Re-enter the AsyncLocalStorage request context once the caller's identity is
 * known. `databaseContextMiddleware` runs globally BEFORE per-route auth, so
 * at that point `req.user` does not exist yet and it could only record the
 * tenant (from X-Tenant-ID). That left `app.user_id` / `app.platform_role`
 * empty for every HTTP request, which silently disabled the RLS SUPER_ADMIN
 * bypass and any service that resolves its scope from the ambient context.
 * Re-running the remainder of the chain with the verified identity fixes the
 * GUCs without trusting anything the client sends beyond its token.
 */
function continueWithRequestContext(req: Request, next: NextFunction): void {
  const ctx: RequestContext = {
    tenantId: req.tenantId ?? null,
    userId: req.user?.userId ?? null,
    platformRole: req.user?.roleName ?? null,
    // D-25 (AUTHZ-16, AUTHZ-18): tenantRole and serviceIdentity are never taken
    // from request headers. Server code sets them via getServiceContext().
    tenantRole: null,
    serviceIdentity: null,
    requestId: (req.headers['x-request-id'] as string) || undefined,
  };
  tenantContextStorage.run(ctx, () => next());
}

/**
 * Verify JWT access token from Authorization header
 */
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw createError(401, 'UNAUTHORIZED', 'No access token provided');
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyAccessToken(token);

    // Module 12 — identity resolution is platform-level: the token's own
    // user row must resolve regardless of the request tenant header (a
    // header-less API client with a valid Bearer token must authenticate;
    // under a tenant/NULL GUC the tenant_isolation policy would hide the
    // row post-FORCE). Only ever reads the caller's OWN row by token userId.
    const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
      dbtx.user.findUnique({
        where: { id: payload.userId },
        select: {
          id: true,
          account_status: true,
          tenant_id: true,
          role_id: true,
          auth_token_version: true,
          email_verified: true,
          role: { select: { name: true } },
        },
      }),
    );

    // F-02 — access-token revocation: the token must carry the user's
    // current token version. Missing/mismatched version (including every
    // pre-F-02 token) is rejected; there is deliberately no legacy fallback.
    if (!user || payload.tokenVersion !== user.auth_token_version) {
      throw createError(401, 'TOKEN_REVOKED', 'Session has been revoked; sign in again');
    }

    const verificationException = req.baseUrl.endsWith('/auth') && (req.path === '/verify-email/resend' || req.path === '/verify-email/change-email' || req.path === '/logout');
    if (user && !user.email_verified && !verificationException) {
      throw createError(403, 'EMAIL_VERIFICATION_REQUIRED', 'Verify your email address before accessing protected account resources');
    }

    if (!user || user.account_status !== 'ACTIVE') {
      throw createError(401, 'ACCOUNT_INACTIVE', 'Account is not active');
    }

    const resolvedRoleName = user.role?.name ?? payload.roleName;
    const resolvedRoleId = user.role_id ?? payload.roleId;

    if (
      req.tenantId != null &&
      user.tenant_id != null &&
      user.tenant_id !== req.tenantId &&
      resolvedRoleName !== 'SUPER_ADMIN'
    ) {
      throw createError(403, 'TENANT_MISMATCH', 'The requested tenant does not match your account');
    }

    if (req.tenantId == null && user.tenant_id != null && resolvedRoleName !== 'SUPER_ADMIN') {
      req.tenantId = user.tenant_id;
    }

    req.user = {
      ...payload,
      roleId: resolvedRoleId,
      roleName: resolvedRoleName,
    };
  } catch (error) {
    next(error);
    return;
  }
  continueWithRequestContext(req, next);
}

/**
 * Optional authentication — doesn't fail if no token present
 */
export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const payload = verifyAccessToken(token);
      // Module 12 — platform identity read (see authenticate above).
      const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
        dbtx.user.findUnique({
          where: { id: payload.userId },
          select: {
            id: true,
            account_status: true,
            tenant_id: true,
            role_id: true,
            auth_token_version: true,
            email_verified: true,
            role: { select: { name: true } },
          },
        }),
      );
      if (user && user.account_status === 'ACTIVE' && user.email_verified && payload.tokenVersion === user.auth_token_version) {
        const resolvedRoleName = user.role?.name ?? payload.roleName;
        const resolvedRoleId = user.role_id ?? payload.roleId;
        const tenantMismatch =
          req.tenantId != null &&
          user.tenant_id != null &&
          user.tenant_id !== req.tenantId &&
          resolvedRoleName !== 'SUPER_ADMIN';
        if (!tenantMismatch) {
          if (req.tenantId == null && user.tenant_id != null && resolvedRoleName !== 'SUPER_ADMIN') {
            req.tenantId = user.tenant_id;
          }
          req.user = {
            ...payload,
            roleId: resolvedRoleId,
            roleName: resolvedRoleName,
          };
        }
      }
    }
  } catch {
    // Silently continue without authentication
    next();
    return;
  }
  continueWithRequestContext(req, next);
}
