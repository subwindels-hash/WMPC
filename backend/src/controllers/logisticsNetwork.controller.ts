
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/logisticsNetwork.service.js';
import { successResponse } from '../utils/response.js';
export async function createCourier(req: Request, res: Response, next: NextFunction) { try { const { name, config }=z.object({ name:z.string(), config:z.record(z.string(), z.unknown()).optional() }).parse(req.body); successResponse(res, await svc.createCourier(name,config),201); } catch (e) { next(e); } }
export async function listCouriers(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listCouriers()); } catch (e) { next(e); } }
export async function createRoute(req: Request, res: Response, next: NextFunction) { try { const { fleetId, waypoints }=z.object({ fleetId:z.number().optional(), waypoints:z.array(z.object({ lat:z.number(), lng:z.number(), order_id:z.number().optional() })) }).parse(req.body); successResponse(res, await svc.createRoute(fleetId,waypoints),201); } catch (e) { next(e); } }
