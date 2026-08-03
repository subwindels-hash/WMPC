import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as commissionService from '../services/commission.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function vendorSummary(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await commissionService.vendorCommissionSummary(req.user.userId);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function adminList(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      status: z.enum(['PENDING', 'PAID', 'VOID']).optional(),
      vendorId: z.coerce.number().int().optional(),
    }).parse(req.query);
    const result = await commissionService.adminListCommissions(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function listRules(_req: Request, res: Response, next: NextFunction) {
  try {
    const rules = await commissionService.listRules();
    successResponse(res, rules);
  } catch (error) {
    next(error);
  }
}

export async function createRule(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      name: z.string().min(2),
      scope: z.enum(['GLOBAL', 'CATEGORY', 'VENDOR']),
      categoryId: z.number().int().optional(),
      vendorId: z.number().int().optional(),
      rate: z.number().min(0).max(100),
      priority: z.number().int().optional(),
    }).parse(req.body);
    const rule = await commissionService.createRule(data);
    successResponse(res, rule, 201);
  } catch (error) {
    next(error);
  }
}

export async function updateRule(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      name: z.string().optional(),
      rate: z.number().min(0).max(100).optional(),
      isActive: z.boolean().optional(),
      priority: z.number().int().optional(),
    }).parse(req.body);
    const rule = await commissionService.updateRule(Number(req.params.id), data);
    successResponse(res, rule);
  } catch (error) {
    next(error);
  }
}

export async function resolveRate(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      vendorId: z.number().int(),
      categoryId: z.number().int().nullable().optional(),
      orderAmount: z.number().nonnegative(),
    }).parse(req.body);
    const result = await commissionService.resolveCommissionRate(data);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}
