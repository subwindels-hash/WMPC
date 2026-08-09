import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiAgentMarketplace.service.js';
import { successResponse } from '../utils/response.js';

export async function createListing(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ agentId: z.number().optional(), name: z.string(), slug: z.string(), listingType: z.string(), description: z.string().optional(), price: z.number().optional(), license: z.string().optional(), permissions: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.createListing({ ...d, publisherId: (req as any).user?.userId }), 201);
  } catch (e) { next(e); }
}
export async function listListings(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listListings(typeof req.query.listingType === 'string' ? req.query.listingType : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function approveListing(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.approveListing(Number(req.params.id))); } catch (e) { next(e); }
}
export async function installListing(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ listingId: z.number(), tenantId: z.number().optional(), grantedPermissions: z.array(z.string()).optional() }).parse(req.body);
    successResponse(res, await svc.installListing(d.listingId, d.tenantId, (req as any).user?.userId, d.grantedPermissions), 201);
  } catch (e) { next(e); }
}
export async function listInstallations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listInstallations(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
