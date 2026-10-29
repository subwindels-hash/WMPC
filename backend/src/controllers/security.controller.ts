import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as twoFactorService from '../services/twoFactor.service.js';
import { authIdentityContext } from '../services/authContext.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { verifyPassword } from '../utils/hash.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { withTenantContext, getServiceContext, type RequestContext } from '../config/database.js';

function securityUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'security.user',
    requestId: undefined,
  };
}

function securityAdminPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'security.admin',
    requestId: undefined,
  };
}

async function resolveSecurityUserTenant(userId: number): Promise<number | null> {
  const user = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return user?.tenant_id ?? null;
}

// ---- Step 24 — Security center: 2FA, login activity, devices ----

export async function startTwoFactorSetup(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await twoFactorService.startTwoFactorSetup(req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function confirmTwoFactorSetup(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ token: z.string().min(6).max(8) }).parse(req.body);
    const result = await twoFactorService.confirmTwoFactorSetup(req.user.userId, data.token);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function disableTwoFactor(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ password: z.string().min(1) }).parse(req.body);
    const userId = req.user.userId;
    const user = await withTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({ where: { id: userId }, select: { password_hash: true } }),
    );
    if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
    const valid = await verifyPassword(data.password, user.password_hash);
    if (!valid) throw createError(403, 'INVALID_PASSWORD', 'Password is incorrect');
    const result = await twoFactorService.disableTwoFactor(userId, true);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getTwoFactorStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = req.user.userId;
    const user = await withTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({
        where: { id: userId },
        select: { two_factor_enabled: true },
      }),
    );
    if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
    successResponse(res, { enabled: user.two_factor_enabled });
  } catch (error) {
    next(error);
  }
}

export async function getLoginActivity(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = req.user.userId;
    const { page, limit, skip } = getPagination(req.query as never);
    const where = { user_id: userId };
    const tenantId = await resolveSecurityUserTenant(userId);
    const [items, total] = await withTenantContext(securityUserContext(tenantId), (tx) =>
      Promise.all([
        tx.loginActivity.findMany({ where, orderBy: { created_at: 'desc' }, skip, take: limit }),
        tx.loginActivity.count({ where }),
      ]),
    );
    successResponse(res, items, 200, paginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
}

export async function getDevices(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = req.user.userId;
    const tenantId = await resolveSecurityUserTenant(userId);
    const devices = await withTenantContext(securityUserContext(tenantId), (tx) =>
      tx.deviceFingerprint.findMany({
        where: { user_id: userId },
        orderBy: { last_seen: 'desc' },
      }),
    );
    successResponse(res, devices);
  } catch (error) {
    next(error);
  }
}

export async function revokeDevice(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const deviceId = Number(req.params.id);
    const userId = req.user.userId;
    // FORCE-RLS phase 5a: ownership check + delete in ONE tenant-scoped tx
    // (ambient request ALS context) — TOCTOU-safe and tenant-checked.
    await withTenantContext(getServiceContext('controller.security'), async (dbtx) => {
      const prisma = dbtx;
      const device = await prisma.deviceFingerprint.findFirst({
        where: { id: deviceId, user_id: userId },
      });
      if (!device) throw createError(404, 'NOT_FOUND', 'Device not found');
      await prisma.deviceFingerprint.delete({ where: { id: deviceId } });
    });
    successResponse(res, { revoked: true });
  } catch (error) {
    next(error);
  }
}

// ---- IP tracking (admin: risk view) ----

export async function adminIpOverview(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await withTenantContext(securityAdminPlatformContext(), (tx) =>
      tx.loginActivity.groupBy({
        by: ['ip_address'],
        _count: true,
        where: { success: false },
        orderBy: { ip_address: 'desc' },
        take: 50,
      }),
    );
    const rows = result.filter((r) => r.ip_address);
    successResponse(res, rows);
  } catch (error) {
    next(error);
  }
}
