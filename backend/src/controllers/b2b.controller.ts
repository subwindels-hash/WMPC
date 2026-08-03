import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/b2b.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const acctSchema = z.object({ companyName: z.string().min(1), regNumber: z.string().optional(), contactEmail: z.string().email(), contactPhone: z.string().optional(), creditLimit: z.number().optional(), paymentTerms: z.string().optional() });
const poSchema = z.object({ vendorId: z.number().int(), items: z.array(z.object({ productId: z.number().int(), quantity: z.number().int().positive(), unitPrice: z.number().positive() })).min(1), notes: z.string().optional() });

export async function createAcct(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.createB2BAccount(req.user.userId, acctSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listAccts(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listB2BAccounts({ ownerId: req.user.roleName === 'ADMIN' || req.user.roleName === 'SUPER_ADMIN' ? undefined : req.user.userId, status: typeof req.query.status === 'string' ? req.query.status : undefined })); } catch (e) { next(e); } }
export async function approveAcct(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.approveB2BAccount(Number(req.params.id))); } catch (e) { next(e); } }
export async function createPO(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const data = poSchema.parse(req.body); successResponse(res, await svc.createPurchaseOrder(Number(req.params.accountId), data.vendorId, { items: data.items, notes: data.notes }), 201); } catch (e) { next(e); } }
export async function listPOs(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listPurchaseOrders({ vendorId: req.user.roleName === 'VENDOR' ? req.user.userId : undefined, status: typeof req.query.status === 'string' ? req.query.status : undefined })); } catch (e) { next(e); } }
export async function updatePO(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const { status } = z.object({ status: z.string() }).parse(req.body); successResponse(res, await svc.updatePOStatus(Number(req.params.id), status)); } catch (e) { next(e); } }
