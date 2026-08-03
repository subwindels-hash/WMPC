import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/warehouse.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const whSchema = z.object({ name: z.string().min(1), code: z.string().min(1), address: z.string().optional(), region: z.string().optional() });
const stockSchema = z.object({ warehouseId: z.number().int(), productId: z.number().int(), quantity: z.number().int(), binLocation: z.string().optional(), batchCode: z.string().optional() });
const pickSchema = z.object({ warehouseId: z.number().int(), orderId: z.number().int().optional(), items: z.array(z.object({ productId: z.number().int(), quantity: z.number().int(), binLocation: z.string().optional() })) });

export async function createWH(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.createWarehouse(req.user.userId, whSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listWH(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listWarehouses(req.user.userId)); } catch (e) { next(e); } }
export async function upsertStock(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.upsertStock(req.user.userId, stockSchema.parse(req.body))); } catch (e) { next(e); } }
export async function listStock(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listStock(req.user.userId)); } catch (e) { next(e); } }
export async function createPick(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.createPickList(req.user.userId, pickSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listPicks(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listPickLists(req.user.userId, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }
export async function advancePick(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const { status } = z.object({ status: z.string() }).parse(req.body); successResponse(res, await svc.advancePickList(req.user.userId, Number(req.params.id), status)); } catch (e) { next(e); } }
