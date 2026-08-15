import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/enterpriseMultiTenant.service.js';
import { successResponse } from '../utils/response.js';

// ---- Organization Management ----

export async function createOrganization(req: Request, res: Response, next: NextFunction) {
  try {
    const ownerId = req.user!.userId;
    const schema = z.object({
      name: z.string().min(1).max(100),
      country: z.string().length(2).optional(),
      orgType: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createOrganization({ ...data, ownerId }), 201);
  } catch (e) { next(e); }
}

export async function listOrganizations(req: Request, res: Response, next: NextFunction) {
  try {
    const page = typeof req.query.page === 'string' ? Number(req.query.page) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listOrganizations({ page, limit, status }));
  } catch (e) { next(e); }
}

export async function getOrganization(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    successResponse(res, await svc.getOrganization(orgId));
  } catch (e) { next(e); }
}

export async function updateOrganization(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    const schema = z.object({
      name: z.string().min(1).max(100).optional(),
      country: z.string().length(2).optional(),
      status: z.string().optional(),
      isMultiBrand: z.boolean().optional(),
    });
    successResponse(res, await svc.updateOrganization(orgId, schema.parse(req.body)));
  } catch (e) { next(e); }
}

// ---- Organization Unit Management ----

export async function createUnit(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    const schema = z.object({
      name: z.string().min(1).max(100),
      type: z.string().min(1).max(50),
      parentId: z.number().int().optional(),
    });
    successResponse(res, await svc.createUnit(orgId, schema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listUnits(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    const parentId = typeof req.query.parentId === 'string' ? Number(req.query.parentId) : undefined;
    successResponse(res, await svc.listUnits(orgId, parentId));
  } catch (e) { next(e); }
}

// ---- Organization Member Management ----

export async function addMember(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    const schema = z.object({
      userId: z.number().int(),
      role: z.string().min(1).max(50),
    });
    successResponse(res, await svc.addMember(orgId, schema.parse(req.body).userId, schema.parse(req.body).role), 201);
  } catch (e) { next(e); }
}

export async function removeMember(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    const userId = z.number().parse(Number(req.params.userId));
    successResponse(res, await svc.removeMember(orgId, userId));
  } catch (e) { next(e); }
}

export async function listMembers(req: Request, res: Response, next: NextFunction) {
  try {
    const orgId = z.number().parse(Number(req.params.orgId));
    successResponse(res, await svc.listMembers(orgId));
  } catch (e) { next(e); }
}
