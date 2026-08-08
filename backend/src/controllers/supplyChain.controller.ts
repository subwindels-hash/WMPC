
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/supplyChain.service.js';
import { successResponse } from '../utils/response.js';
export async function forecast(req: Request, res: Response, next: NextFunction) { try { const { productId, period, predictedDemand }=z.object({ productId:z.number(), period:z.string(), predictedDemand:z.number() }).parse(req.body); successResponse(res, await svc.createSupplyForecast(productId,period,predictedDemand),201); } catch (e) { next(e); } }
export async function optimization(req: Request, res: Response, next: NextFunction) { try { const { productId, currentStock, avgDailyDemand, leadTimeDays }=z.object({ productId:z.number(), currentStock:z.number(), avgDailyDemand:z.number(), leadTimeDays:z.number() }).parse(req.body); successResponse(res, await svc.createOptimization(productId,currentStock,avgDailyDemand,leadTimeDays),201); } catch (e) { next(e); } }
