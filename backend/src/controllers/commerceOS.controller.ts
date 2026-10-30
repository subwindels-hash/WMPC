import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/commerceOS.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const agentSchema = z.object({ name: z.string().min(1), agentType: z.string().optional(), description: z.string().optional(), config: z.record(z.string(), z.unknown()).optional() });
const taskSchema = z.object({ agentId: z.number().int(), input: z.record(z.string(), z.unknown()) });
const completeTaskSchema = z.object({ output: z.record(z.string(), z.unknown()), costUnits: z.number().int() });
const identitySchema = z.object({ userId: z.number().int(), did: z.string().min(1), walletAddress: z.string().optional(), verificationLevel: z.string().optional() });
const credSchema = z.object({ credential: z.record(z.string(), z.unknown()) });
const contractSchema = z.object({ title: z.string().min(1), contractType: z.string().optional(), counterparty: z.string().min(1), value: z.number().optional(), fileUrl: z.string().optional(), startDate: z.string().optional(), endDate: z.string().optional(), metadata: z.record(z.string(), z.unknown()).optional() });
const dashSchema = z.object({ name: z.string().min(1), description: z.string().optional(), widgets: z.array(z.record(z.string(), z.unknown())).optional() });
const alertSchema = z.object({ severity: z.string().optional(), source: z.string().optional(), title: z.string().min(1), description: z.string().min(1), entityType: z.string().optional(), entityId: z.number().int().optional() });

export async function registerAgent(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.registerAgent(agentSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listAgents(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listAgents(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }
export async function activateAgent(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.activateAgent(Number(req.params.id))); } catch (e) { next(e); } }
export async function dispatchTask(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.dispatchTask(taskSchema.parse(req.body).agentId, taskSchema.parse(req.body).input), 201); } catch (e) { next(e); } }
export async function completeTask(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.completeTask(Number(req.params.id), completeTaskSchema.parse(req.body).output, completeTaskSchema.parse(req.body).costUnits)); } catch (e) { next(e); } }
export async function listTasks(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTasks(req.query.agentId ? Number(req.query.agentId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }
export async function createIdentity(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createIdentity(identitySchema.parse(req.body).userId, identitySchema.parse(req.body).did, { walletAddress: identitySchema.parse(req.body).walletAddress, verificationLevel: identitySchema.parse(req.body).verificationLevel }), 201); } catch (e) { next(e); } }
export async function listIdentities(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listIdentities()); } catch (e) { next(e); } }
export async function addCredential(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.addCredential(Number(req.params.id), credSchema.parse(req.body).credential)); } catch (e) { next(e); } }
export async function createContract(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createContract(contractSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listContracts(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listContracts(typeof req.query.status === 'string' ? req.query.status : undefined, typeof req.query.type === 'string' ? req.query.type : undefined)); } catch (e) { next(e); } }
export async function executeContract(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.executeContract(Number(req.params.id))); } catch (e) { next(e); } }
export async function createDashboard(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createDashboard(dashSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listDashboards(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listDashboards()); } catch (e) { next(e); } }
export async function createAlert(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createAlert(alertSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listAlerts(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listAlerts(typeof req.query.status === 'string' ? req.query.status : undefined, typeof req.query.severity === 'string' ? req.query.severity : undefined)); } catch (e) { next(e); } }
export async function acknowledgeAlert(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.acknowledgeAlert(Number(req.params.id), req.user.userId)); } catch (e) { next(e); } }
export async function resolveAlert(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.resolveAlert(Number(req.params.id))); } catch (e) { next(e); } }
