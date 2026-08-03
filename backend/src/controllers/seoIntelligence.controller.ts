import { Request, Response, NextFunction } from 'express';
import * as seo from '../services/seoIntelligence.service.js';
import { successResponse } from '../utils/response.js';

export async function getProductSeo(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await seo.getProductSeo(Number(req.params.productId))); }
  catch (e) { next(e); }
}
