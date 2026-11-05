
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/logisticsNetwork.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
export async function createCourier(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); const { name }=z.object({ name:z.string().trim().min(1).max(120) }).strict().parse(req.body); successResponse(res, await svc.createCourier(name, req.user.userId),201); } catch (e) { next(e); } }
export async function listCouriers(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listCouriers()); } catch (e) { next(e); } }
export async function createRoute(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required'); const { fleetId, waypoints }=z.object({ fleetId:z.number().int().positive().optional(), waypoints:z.array(z.object({ lat:z.number().min(-90).max(90), lng:z.number().min(-180).max(180), order_id:z.number().int().positive().optional() }).strict()).min(1).max(100) }).parse(req.body); successResponse(res, await svc.createRoute(fleetId,waypoints,req.user.userId),201); } catch (e) { next(e); } }
