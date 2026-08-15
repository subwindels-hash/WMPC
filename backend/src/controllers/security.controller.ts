import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import * as twoFactorService from '../services/twoFactor.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { verifyPassword } from '../utils/hash.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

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
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user.userId } });
    const valid = await verifyPassword(data.password, user.password_hash);
    if (!valid) throw createError(403, 'INVALID_PASSWORD', 'Password is incorrect');
    const result = await twoFactorService.disableTwoFactor(req.user.userId, true);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getTwoFactorStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: req.user.userId },
      select: { two_factor_enabled: true },
    });
    successResponse(res, { enabled: user.two_factor_enabled });
  } catch (error) {
    next(error);
  }
}

export async function getLoginActivity(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { page, limit, skip } = getPagination(req.query as never);
    const where = { user_id: req.user.userId };
    const [items, total] = await Promise.all([
      prisma.loginActivity.findMany({ where, orderBy: { created_at: 'desc' }, skip, take: limit }),
      prisma.loginActivity.count({ where }),
    ]);
    successResponse(res, items, 200, paginationMeta(page, limit, total));
  } catch (error) {
    next(error);
  }
}

export async function getDevices(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const devices = await prisma.deviceFingerprint.findMany({
      where: { user_id: req.user.userId },
      orderBy: { last_seen: 'desc' },
    });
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
    const result = await prisma.loginActivity.groupBy({
      by: ['ip_address'],
      _count: true,
      where: { success: false },
      orderBy: { ip_address: 'desc' },
      take: 50,
    });
    const rows = result.filter((r) => r.ip_address);
    successResponse(res, rows);
  } catch (error) {
    next(error);
  }
}
