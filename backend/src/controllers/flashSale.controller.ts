import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as flashSaleService from '../services/flashSale.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({
  productId: z.number().int().positive(),
  salePrice: z.number().positive(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime(),
  stockLimit: z.number().int().positive().optional(),
});

export async function listFlashSales(req: Request, res: Response, next: NextFunction) {
  try {
    const activeOnly = req.query.active === 'true';
    // Public can see active deals; vendors see their own (all).
    const vendorId = req.user?.roleName === 'VENDOR' && req.query.mine === 'true' ? req.user.userId : undefined;
    const departmentParam = typeof req.query.department === 'string'
      && ['marketplace', 'food', 'services', 'all'].includes(req.query.department)
      ? req.query.department
      : undefined;
    const sales = await flashSaleService.listFlashSales({ activeOnly, vendorId, department: departmentParam });
    successResponse(res, sales);
  } catch (e) { next(e); }
}

export async function createFlashSale(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createSchema.parse(req.body);
    const sale = await flashSaleService.createFlashSale(req.user.userId, {
      productId: data.productId,
      salePrice: data.salePrice,
      startsAt: data.startsAt ? new Date(data.startsAt) : undefined,
      endsAt: new Date(data.endsAt),
      stockLimit: data.stockLimit,
    });
    successResponse(res, sale, 201);
  } catch (e) { next(e); }
}

export async function stopFlashSale(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const sale = await flashSaleService.stopFlashSale(req.user.userId, Number(req.params.productId));
    successResponse(res, sale);
  } catch (e) { next(e); }
}
