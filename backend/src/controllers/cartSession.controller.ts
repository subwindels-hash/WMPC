import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/cartSession.service.js';
import { successResponse } from '../utils/response.js';

const CartSessionStatus = z.enum(['ACTIVE', 'CHECKED_OUT', 'ABANDONED']);

export async function createCartSession(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      userId: z.number(),
      items: z.array(z.record(z.unknown())).optional(),
      status: CartSessionStatus.optional(),
      total: z.number().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCartSession(data), 201);
  } catch (e) { next(e); }
}

export async function listCartSessions(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status as any : undefined;
    successResponse(res, await svc.listCartSessions(userId, status));
  } catch (e) { next(e); }
}

export async function getCartSession(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getCartSession(id));
  } catch (e) { next(e); }
}

export async function getActiveCartSession(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = z.number().parse(Number(req.params.userId));
    successResponse(res, await svc.getActiveCartSession(userId));
  } catch (e) { next(e); }
}

export async function addItemToCart(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.record(z.unknown());
    const item = schema.parse(req.body);
    successResponse(res, await svc.addItemToCart(id, item));
  } catch (e) { next(e); }
}

export async function removeItemFromCart(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const productId = z.number().parse(Number(req.params.productId));
    successResponse(res, await svc.removeItemFromCart(id, productId));
  } catch (e) { next(e); }
}

export async function clearCart(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.clearCart(id));
  } catch (e) { next(e); }
}

export async function checkoutCart(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.checkoutCart(id));
  } catch (e) { next(e); }
}

export async function abandonCart(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.abandonCart(id));
  } catch (e) { next(e); }
}

export async function getAbandonedCartsNeedingReminders(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getAbandonedCartsNeedingReminders());
  } catch (e) { next(e); }
}

export async function updateCartSession(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      userId: z.number().optional(),
      items: z.array(z.record(z.unknown())).optional(),
      status: CartSessionStatus.optional(),
      total: z.number().optional(),
      reminder1hSentAt: z.date().optional(),
      reminder24hSentAt: z.date().optional(),
      reminder72hSentAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateCartSession(id, data));
  } catch (e) { next(e); }
}

export async function deleteCartSession(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteCartSession(id));
  } catch (e) { next(e); }
}
