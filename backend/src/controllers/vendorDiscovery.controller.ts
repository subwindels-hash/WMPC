import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as discoveryService from '../services/vendorDiscovery.service.js';
import { successResponse } from '../utils/response.js';

const querySchema = z.object({
  q: z.string().max(120).optional(),
  countryId: z.coerce.number().int().positive().optional(),
  stateId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  verifiedOnly: z.coerce.boolean().optional(),
  sort: z.enum(discoveryService.VENDOR_SORTS).optional(),
  page: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().positive().max(60).optional(),
});

export async function discover(req: Request, res: Response, next: NextFunction) {
  try {
    const query = querySchema.parse(req.query);
    successResponse(res, await discoveryService.discoverVendors(query));
  } catch (e) { next(e); }
}
