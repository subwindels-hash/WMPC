import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/financialEvents.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// Session 32.2 — financial event bus read/replay endpoints (audit + ops)

function assertFinancialEventsAdmin(req: Request): void {
  const role = req.user?.roleName;
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for financial events console');
  }
}

function resolveScopedTenant(req: Request, explicitTenantId?: number): number | undefined {
  if (req.tenantId != null && req.user?.roleName !== 'SUPER_ADMIN') {
    if (explicitTenantId !== undefined && !Number.isNaN(explicitTenantId) && explicitTenantId !== req.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Cross-tenant access denied');
    }
    return req.tenantId;
  }
  return explicitTenantId !== undefined && !Number.isNaN(explicitTenantId) ? explicitTenantId : undefined;
}

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    assertFinancialEventsAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listFinancialEvents({
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      tenantId,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try {
    assertFinancialEventsAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.financialEventDashboard(tenantId));
  } catch (e) { next(e); }
}

export async function consumers(req: Request, res: Response, next: NextFunction) {
  try {
    assertFinancialEventsAdmin(req);
    successResponse(res, svc.financialConsumerRegistry());
  } catch (e) { next(e); }
}

export async function getEvent(req: Request, res: Response, next: NextFunction) {
  try {
    assertFinancialEventsAdmin(req);
    const event = await svc.getFinancialEvent(Number(req.params.id));
    if (req.tenantId != null && req.user?.roleName !== 'SUPER_ADMIN' && event.tenant_id != null && event.tenant_id !== req.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Financial event belongs to another tenant');
    }
    successResponse(res, event);
  } catch (e) { next(e); }
}

export async function replay(req: Request, res: Response, next: NextFunction) {
  try {
    assertFinancialEventsAdmin(req);
    z.object({}).passthrough().parse(req.body ?? {});
    const id = Number(req.params.id);
    if (req.tenantId != null && req.user?.roleName !== 'SUPER_ADMIN') {
      const event = await svc.getFinancialEvent(id);
      if (event.tenant_id != null && event.tenant_id !== req.tenantId) {
        throw createError(403, 'TENANT_MISMATCH', 'Financial event belongs to another tenant');
      }
    }
    successResponse(res, await svc.replayFinancialEvent(id));
  } catch (e) { next(e); }
}
