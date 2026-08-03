import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as adminService from '../services/admin.service.js';
import * as financialOverviewService from '../services/financialOverview.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Create Admin Account ----

const createAdminSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  roleName: z.enum(['ADMIN', 'SUPER_ADMIN']).default('ADMIN'),
});

export async function createAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createAdminSchema.parse(req.body);
    const admin = await adminService.createAdminAccount(req.user.userId, {
      email: data.email,
      password: data.password,
      firstName: data.firstName,
      lastName: data.lastName,
      roleName: data.roleName,
    });
    successResponse(res, admin, 201);
  } catch (error) {
    next(error);
  }
}

// ---- List Admin Accounts ----

export async function listAdmins(req: Request, res: Response, next: NextFunction) {
  try {
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 20;
    const result = await adminService.listAdminAccounts(page, limit);
    successResponse(res, result.admins, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

// ---- Platform Stats ----

export async function getPlatformStats(req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await adminService.getPlatformStats();
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}

// ---- Financial Overview (Session 4, Steps 34–35) ----
// Enriches the existing Admin/Super Admin dashboards with a financial widget.

const financialOverviewQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export async function getFinancialOverview(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    financialOverviewService.assertAdmin(req.user.roleName);
    const query = financialOverviewQuerySchema.parse(req.query);
    const overview = await financialOverviewService.getFinancialOverview({
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
    successResponse(res, overview);
  } catch (error) {
    next(error);
  }
}
