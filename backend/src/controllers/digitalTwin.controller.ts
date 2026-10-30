
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/digitalTwin.service.js';
import { successResponse } from '../utils/response.js';

const assetSchema = z.object({ assetType:z.string(), name:z.string().min(1), properties:z.record(z.string(), z.unknown()).optional(), status:z.string().optional() });
export async function createAsset(req: Request, res: Response, next: NextFunction) { try { const d=assetSchema.parse(req.body); successResponse(res, await svc.createTwinAsset(d.assetType, d.name, d.properties, d.status),201); } catch (e) { next(e); } }
export async function listAssets(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTwinAssets(req.query.assetType as string, req.query.status as string)); } catch (e) { next(e); } }
const eventSchema = z.object({ eventType:z.string(), data:z.record(z.string(), z.unknown()).optional() });
export async function recordEvent(req: Request, res: Response, next: NextFunction) { try { const d=eventSchema.parse(req.body); successResponse(res, await svc.recordEvent(Number(req.params.id), d.eventType, d.data),201); } catch (e) { next(e); } }
const metricSchema = z.object({ metricName:z.string(), value:z.number() });
export async function recordMetric(req: Request, res: Response, next: NextFunction) { try { const d=metricSchema.parse(req.body); successResponse(res, await svc.recordMetric(Number(req.params.id), d.metricName, d.value),201); } catch (e) { next(e); } }
const simSchema = z.object({ simulationType:z.string(), input:z.record(z.string(), z.unknown()) });
export async function simulate(req: Request, res: Response, next: NextFunction) { try { const d=simSchema.parse(req.body); successResponse(res, await svc.simulate(Number(req.params.id), d.simulationType, d.input),201); } catch (e) { next(e); } }
