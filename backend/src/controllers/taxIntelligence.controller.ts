
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/taxIntelligence.service.js';
import { successResponse } from '../utils/response.js';
const createSchema = z.object({ jurisdiction:z.string(), taxType:z.string(), rate:z.number(), isInclusive:z.boolean().optional() });
export async function createRule(req: Request, res: Response, next: NextFunction) { try { const d=createSchema.parse(req.body); successResponse(res, await svc.createTaxRule(d.jurisdiction,d.taxType,d.rate,d.isInclusive),201); } catch (e) { next(e); } }
export async function listRules(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTaxRules(req.query.jurisdiction as string)); } catch (e) { next(e); } }
const invoiceSchema = z.object({ orderId:z.number(), taxType:z.string(), amount:z.number(), rate:z.number(), jurisdictionId:z.number().optional() });
export async function createInvoice(req: Request, res: Response, next: NextFunction) { try { const d=invoiceSchema.parse(req.body); successResponse(res, await svc.createTaxInvoice(d.orderId,d.taxType,d.amount,d.rate,d.jurisdictionId),201); } catch (e) { next(e); } }
