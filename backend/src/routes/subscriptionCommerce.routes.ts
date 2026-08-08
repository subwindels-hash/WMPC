import { Router } from 'express';
import { z } from 'zod';
import * as svc from '../services/subscriptionCommerce.service.js';
import { successResponse } from '../utils/response.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/boxes', async (req, res, next) => {
  try { successResponse(res, await svc.listBoxes(req.query.planId ? Number(req.query.planId) : undefined)); } catch (e) { next(e); }
});

router.post('/boxes', async (req, res, next) => {
  try {
    const data = z.object({ planId: z.number(), name: z.string(), description: z.string().optional(), items: z.array(z.object({ productId: z.number(), quantity: z.number() })), price: z.number(), billingCycle: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createBox(data.planId, { name: data.name, description: data.description, items: data.items, price: data.price, billingCycle: data.billingCycle }), 201);
  } catch (e) { next(e); }
});

router.post('/usage', async (req, res, next) => {
  try {
    const data = z.object({ subscriptionId: z.number(), metric: z.string(), quantity: z.number() }).parse(req.body);
    successResponse(res, await svc.recordUsage(data.subscriptionId, data.metric, data.quantity), 201);
  } catch (e) { next(e); }
});

router.get('/usage/:subscriptionId', async (req, res, next) => {
  try { successResponse(res, await svc.usageSummary(Number(req.params.subscriptionId))); } catch (e) { next(e); }
});

export { router as subscriptionCommerceRoutes };
