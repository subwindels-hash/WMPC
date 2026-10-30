import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/operations.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// Tax
const taxSchema = z.object({ jurisdiction: z.string().min(1), taxType: z.string().optional(), rate: z.number().min(0).max(100), isInclusive: z.boolean().optional(), minAmount: z.number().optional(), maxAmount: z.number().optional() });
export async function upsertTax(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.upsertTaxRule(taxSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listTax(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTaxRules(typeof req.query.jurisdiction === 'string' ? req.query.jurisdiction : undefined)); } catch (e) { next(e); } }

// Compliance
const checkSchema = z.object({ userId: z.number().int(), checkType: z.string(), provider: z.string().optional() });
const resolveSchema = z.object({ status: z.string(), riskLevel: z.string(), result: z.record(z.string(), z.unknown()).optional() });
export async function createCheck(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createComplianceCheck(checkSchema.parse(req.body).userId, checkSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listChecks(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.listComplianceChecks({ status: typeof req.query.status === 'string' ? req.query.status : undefined })); } catch (e) { next(e); } }
export async function resolveCheck(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.resolveCheck(Number(req.params.id), req.user.userId, resolveSchema.parse(req.body).status, resolveSchema.parse(req.body).riskLevel, resolveSchema.parse(req.body).result)); } catch (e) { next(e); } }

// Procurement
const supplierSchema = z.object({ name: z.string().min(1), email: z.string().optional(), phone: z.string().optional(), category: z.string().optional() });
const procurementSchema = z.object({ requestType: z.string().optional(), title: z.string().min(1), description: z.string().optional(), supplierId: z.number().int().optional(), items: z.array(z.record(z.string(), z.unknown())).optional(), budget: z.number().optional(), deadline: z.string().datetime().optional() });
export async function createSupplier(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createSupplier(supplierSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listSuppliers(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listSuppliers()); } catch (e) { next(e); } }
export async function createProcurement(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); const data = procurementSchema.parse(req.body); successResponse(res, await svc.createProcurementRequest(req.user.userId, { ...data, deadline: data.deadline ? new Date(data.deadline) : undefined }), 201); } catch (e) { next(e); } }
export async function listProcurement(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listProcurementRequests(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }

// Certification
const programSchema = z.object({ name: z.string().min(1), description: z.string().optional(), modules: z.array(z.record(z.string(), z.unknown())).optional(), passingScore: z.number().int().optional() });
const certSchema = z.object({ programId: z.number().int(), userId: z.number().int(), score: z.number().int().min(0).max(100) });
export async function createProgram(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createProgram(programSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listPrograms(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listPrograms()); } catch (e) { next(e); } }
export async function issueCert(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); const data = certSchema.parse(req.body); successResponse(res, await svc.issueCertificate(data.programId, data.userId, data.score), 201); } catch (e) { next(e); } }
export async function myCerts(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.listMyCertificates(req.user.userId)); } catch (e) { next(e); } }
