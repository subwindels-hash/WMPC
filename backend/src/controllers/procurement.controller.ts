
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/procurement.service.js';
import { successResponse } from '../utils/response.js';

// ---- Step 165 Procurement Platform — HTTP layer (Session 18 Batch 2 gap fill) ----

export async function registerSupplier(req: Request, res: Response, next: NextFunction) {
  try {
    const { companyName, contactEmail, category } = z.object({
      companyName: z.string(), contactEmail: z.string().email(), category: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.registerSupplier(companyName, contactEmail, category), 201);
  } catch (e) { next(e); }
}

export async function listSuppliers(req: Request, res: Response, next: NextFunction) {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    successResponse(res, await prisma.supplierRegistration.findMany({ orderBy: { created_at: 'desc' }, take: 50 }));
  } catch (e) { next(e); }
}

export async function createTender(req: Request, res: Response, next: NextFunction) {
  try {
    const { title, description, type, deadline } = z.object({
      title: z.string(), description: z.string().optional(), type: z.string().optional().default('open'), deadline: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.createTender(title, description ?? '', type, deadline ? new Date(deadline) : undefined, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}

export async function listTenders(req: Request, res: Response, next: NextFunction) {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    successResponse(res, await prisma.tender.findMany({ orderBy: { created_at: 'desc' }, take: 50 }));
  } catch (e) { next(e); }
}

export async function submitBid(req: Request, res: Response, next: NextFunction) {
  try {
    const { tenderId, supplierId, amount, proposal } = z.object({
      tenderId: z.number(), supplierId: z.number(), amount: z.number(), proposal: z.record(z.unknown()).optional(),
    }).parse(req.body);
    successResponse(res, await svc.submitBid(tenderId, supplierId, amount, proposal), 201);
  } catch (e) { next(e); }
}

export async function listBids(req: Request, res: Response, next: NextFunction) {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    successResponse(res, await prisma.bid.findMany({ orderBy: { submitted_at: 'desc' }, take: 50 }));
  } catch (e) { next(e); }
}

export async function evaluateBid(req: Request, res: Response, next: NextFunction) {
  try {
    const { bidId, evaluatorId, score, criteria, comments } = z.object({
      bidId: z.number(), evaluatorId: z.number(), score: z.number(), criteria: z.record(z.unknown()).optional(), comments: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.evaluateBidRecord(bidId, evaluatorId, score, criteria, comments), 201);
  } catch (e) { next(e); }
}

export async function approvePurchase(req: Request, res: Response, next: NextFunction) {
  try {
    const { purchaseOrderId, requestId, level, status, comments } = z.object({
      purchaseOrderId: z.number().optional(), requestId: z.number().optional(), level: z.number().optional(), status: z.string().optional(), comments: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.approvePurchase(purchaseOrderId, requestId, (req as any).user?.userId, level, status, comments), 201);
  } catch (e) { next(e); }
}

export async function createContract(req: Request, res: Response, next: NextFunction) {
  try {
    const { supplierId, contractNumber, title, type, startDate, endDate, value, fileUrl } = z.object({
      supplierId: z.number(), contractNumber: z.string(), title: z.string(), type: z.string().optional().default('service'),
      startDate: z.string(), endDate: z.string().optional(), value: z.number().optional(), fileUrl: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.createContract(supplierId, contractNumber, title, type, new Date(startDate), endDate ? new Date(endDate) : undefined, value, fileUrl), 201);
  } catch (e) { next(e); }
}

export async function listContracts(req: Request, res: Response, next: NextFunction) {
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    successResponse(res, await prisma.contractManagement.findMany({ orderBy: { created_at: 'desc' }, take: 50 }));
  } catch (e) { next(e); }
}

export async function recordSupplierPerformance(req: Request, res: Response, next: NextFunction) {
  try {
    const { supplierId, period, quality, delivery, cost, responsiveness } = z.object({
      supplierId: z.number(), period: z.string(), quality: z.number(), delivery: z.number(), cost: z.number(), responsiveness: z.number().optional(),
    }).parse(req.body);
    successResponse(res, await svc.supplierPerformance(supplierId, period, quality, delivery, cost, responsiveness), 201);
  } catch (e) { next(e); }
}

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const { period } = z.object({ period: z.string() }).parse(req.body);
    successResponse(res, await svc.procurementDashboard(period), 201);
  } catch (e) { next(e); }
}
