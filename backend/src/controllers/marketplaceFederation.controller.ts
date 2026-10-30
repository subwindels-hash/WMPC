
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/marketplaceFederation.service.js';
import { successResponse } from '../utils/response.js';

const createSchema = z.object({ name:z.string().min(1), slug:z.string().min(1), type:z.string().optional(), description:z.string().optional(), settings:z.record(z.string(), z.unknown()).optional() });
export async function createMarketplace(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.createMarketplace(createSchema.parse(req.body)),201); } catch (e) { next(e); } }
export async function listMarketplaces(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listMarketplaces(req.query.type as string)); } catch (e) { next(e); } }
const regionSchema = z.object({ regionCode:z.string().min(1), countryCode:z.string().optional(), config:z.record(z.string(), z.unknown()).optional() });
export async function addRegion(req: Request, res: Response, next: NextFunction) { try { const d=regionSchema.parse(req.body); successResponse(res, await svc.addRegion(Number(req.params.id), d.regionCode, d.countryCode, d.config),201); } catch (e) { next(e); } }
