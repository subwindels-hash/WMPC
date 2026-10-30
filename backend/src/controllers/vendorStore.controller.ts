import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as vendorStoreService from '../services/vendorStore.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Session 4 — Vendor store settings controller (Step 31, spec §14)
// ============================================================

const updateByCategorySchema = z.object({
  category: z.string().min(1),
  value: z.record(z.string(), z.unknown()),
});

const updateBulkSchema = z.object({
  categories: z.record(z.string(), z.unknown()),
});

export async function getStoreSettings(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const settings = await vendorStoreService.getStoreSettings(req.user.userId);
    successResponse(res, settings);
  } catch (error) {
    next(error);
  }
}

export async function updateStoreSettings(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // Accept either { category, value } or { categories }
    let parsed: { categories?: Record<string, unknown>; category?: string; value?: Record<string, unknown> };
    if ('categories' in req.body) {
      parsed = updateBulkSchema.parse(req.body);
    } else {
      parsed = updateByCategorySchema.parse(req.body);
    }
    const settings = await vendorStoreService.updateStoreSettings(req.user.userId, req.user.userId, parsed);
    successResponse(res, settings);
  } catch (error) {
    next(error);
  }
}

export async function getStoreSettingsCategory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const settings = await vendorStoreService.getStoreSettings(req.user.userId);
    const category = req.params.category;
    const value = (settings.categories as Record<string, unknown>)[category];
    if (value === undefined) throw createError(404, 'CATEGORY_NOT_FOUND', `Unknown category: ${category}`);
    successResponse(res, { category, value });
  } catch (error) {
    next(error);
  }
}

export async function updateStoreSettingsCategory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const value = req.body?.value;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw createError(400, 'INVALID_VALUE', 'Body must be { value: {...} }');
    }
    const settings = await vendorStoreService.updateStoreSettings(req.user.userId, req.user.userId, {
      category: req.params.category,
      value,
    });
    successResponse(res, settings);
  } catch (error) {
    next(error);
  }
}
