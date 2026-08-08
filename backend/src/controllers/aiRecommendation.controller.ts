import { Request, Response, NextFunction } from 'express';
import * as svc from '../services/aiRecommendation.service.js';
import { successResponse } from '../utils/response.js';

export async function forYou(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getForYou(Number(req.params.userId), Number(req.query.limit) || 20)); } catch (e) { next(e); }
}
export async function frequentlyBought(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getFrequentlyBoughtTogether(Number(req.params.productId), Number(req.query.limit) || 10)); } catch (e) { next(e); }
}
export async function similar(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getSimilar(Number(req.params.productId), Number(req.query.limit) || 10)); } catch (e) { next(e); }
}
