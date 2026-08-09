import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/organizationBuilder.service.js';
import { successResponse } from '../utils/response.js';

export async function createOrg(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), orgType: z.string().optional(), parentId: z.number().optional(), country: z.string().optional(), isMultiBrand: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.createOrganization(d.name, d.orgType, d.parentId, d.country, d.isMultiBrand), 201);
  } catch (e) { next(e); }
}
export async function listOrgs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listOrganizations(typeof req.query.orgType === 'string' ? req.query.orgType : undefined)); } catch (e) { next(e); }
}
export async function addUnit(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ orgId: z.number(), name: z.string(), unitType: z.string().optional(), parentId: z.number().optional(), managerId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.addUnit(d.orgId, d.name, d.unitType, d.parentId, d.managerId), 201);
  } catch (e) { next(e); }
}
export async function addMember(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ orgId: z.number(), userId: z.number(), role: z.string().optional(), unitId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.addMember(d.orgId, d.userId, d.role, d.unitId), 201);
  } catch (e) { next(e); }
}
export async function listMembers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMembers(Number(req.params.orgId))); } catch (e) { next(e); }
}
