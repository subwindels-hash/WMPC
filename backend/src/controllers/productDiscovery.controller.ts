import { Request, Response, NextFunction } from 'express';
import {
  similarProducts,
  frequentlyPurchasedWith,
  recomputeDiscovery,
} from '../services/productDiscovery.service.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

export async function similarHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await similarProducts(Number(req.params.id), Number(req.query?.limit) || 10);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function frequentlyPurchasedHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await frequentlyPurchasedWith(Number(req.params.id), Number(req.query?.limit) || 10);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function recomputeHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await recomputeDiscovery(Number(req.body?.limitOrders) || 1000);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export const recomputeGuard = requireRoles('ADMIN', 'SUPER_ADMIN');
