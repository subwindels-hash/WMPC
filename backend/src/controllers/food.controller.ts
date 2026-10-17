import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { KitchenOrderStatus } from '@prisma/client';
import * as foodService from '../services/food.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Session 5 — Food vendor controller (Steps 36–40)
// ============================================================

const createMenuSchema = z.object({ name: z.string().min(1).max(120), description: z.string().max(2000).optional() });
const createCategorySchema = z.object({ menuId: z.number().int().positive(), name: z.string().min(1).max(120), sortOrder: z.number().int().optional() });
const createDishSchema = z.object({
  productId: z.number().int().positive(),
  menuCategoryId: z.number().int().positive(),
  prepTimeMinutes: z.number().int().min(1).max(240).optional(),
  calories: z.number().int().min(0).optional(),
  spicyLevel: z.number().int().min(0).max(3).optional(),
  allergens: z.array(z.string().max(40)).max(20).optional(),
  storageTempMinC: z.number().optional(),
  storageTempMaxC: z.number().optional(),
});

export async function listMyMenus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const menus = await foodService.listMenus(req.user.userId);
    successResponse(res, menus);
  } catch (e) { next(e); }
}

export async function createMenu(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createMenuSchema.parse(req.body);
    const menu = await foodService.createMenu(req.user.userId, data);
    successResponse(res, menu, 201);
  } catch (e) { next(e); }
}

export async function createMenuCategory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createCategorySchema.parse(req.body);
    const cat = await foodService.createMenuCategory(req.user.userId, data);
    successResponse(res, cat, 201);
  } catch (e) { next(e); }
}

export async function createDish(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createDishSchema.parse(req.body);
    const dish = await foodService.createDish(req.user.userId, data);
    successResponse(res, dish, 201);
  } catch (e) { next(e); }
}

// Public: food vendors with an active menu (homepage rail + /food directory)
export async function listFoodVendors(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = Math.max(1, Math.min(24, Number(req.query.limit) || 8));
    const vendors = await foodService.listFoodVendors(limit);
    successResponse(res, { vendors });
  } catch (e) { next(e); }
}

// Public vendor menu (store page)
export async function getVendorMenu(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = Number(req.params.vendorId);
    if (!Number.isFinite(vendorId)) throw createError(400, 'INVALID_INPUT', 'Invalid vendor id');
    const menu = await foodService.getVendorMenu(vendorId);
    successResponse(res, menu);
  } catch (e) { next(e); }
}

// Public: the vendor's contact card (published phone + chat availability)
export async function getFoodVendorProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = Number(req.params.vendorId);
    if (!Number.isFinite(vendorId)) throw createError(400, 'INVALID_INPUT', 'Invalid vendor id');
    const contact = await foodService.getFoodVendorContact(vendorId);
    successResponse(res, contact);
  } catch (e) { next(e); }
}

// Authenticated: ask a kitchen to cook something not on the menu
const foodRequestSchema = z.object({
  food: z.string(),
  servings: z.union([z.number(), z.string()]).optional(),
  budget: z.union([z.number(), z.string()]).optional(),
  neededBy: z.string().max(20).optional(),
  notes: z.string().max(400).optional(),
});

export async function createFoodRequest(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Sign in to send a food request');
    const vendorId = Number(req.params.vendorId);
    if (!Number.isFinite(vendorId)) throw createError(400, 'INVALID_INPUT', 'Invalid vendor id');
    const data = foodRequestSchema.parse(req.body ?? {});
    const request = await foodService.createFoodRequest(req.user.userId, vendorId, data);
    successResponse(res, request, 201);
  } catch (e) { next(e); }
}

// Kitchen queue + workflow
export async function listKitchenQueue(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const status = req.query.status ? (String(req.query.status) as KitchenOrderStatus) : undefined;
    const queue = await foodService.listKitchenQueue(req.user.userId, status);
    successResponse(res, queue);
  } catch (e) { next(e); }
}

const advanceSchema = z.object({ status: z.enum(['PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']) });

export async function advanceKitchenOrder(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = Number(req.params.orderId);
    if (!Number.isFinite(orderId)) throw createError(400, 'INVALID_INPUT', 'Invalid order id');
    const data = advanceSchema.parse(req.body);
    const ko = await foodService.advanceKitchenOrder(orderId, req.user.userId, data.status as KitchenOrderStatus);
    successResponse(res, ko);
  } catch (e) { next(e); }
}
