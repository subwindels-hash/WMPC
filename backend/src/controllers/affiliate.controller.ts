import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as affiliateService from '../services/affiliate.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function createOrUpdateProgram(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      commissionRate: z.number().min(0).max(100).optional(),
      minPayout: z.number().positive().optional(),
      description: z.string().max(2000).optional(),
    }).parse(req.body ?? {});
    const program = await affiliateService.getOrCreateProgram(req.user.userId, data);
    successResponse(res, program, 201);
  } catch (error) {
    next(error);
  }
}

export async function getMyProgram(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const program = await affiliateService.getOrCreateProgram(req.user.userId);
    successResponse(res, program);
  } catch (error) {
    next(error);
  }
}

export async function listPrograms(_req: Request, res: Response, next: NextFunction) {
  try {
    const result = await affiliateService.listPrograms({});
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function getProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const program = await affiliateService.getProgram(Number(req.params.id));
    successResponse(res, program);
  } catch (error) {
    next(error);
  }
}

export async function generateLink(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ programId: z.number().int() }).parse(req.body);
    const link = await affiliateService.generateLink(data.programId, req.user.userId);
    successResponse(res, link, 201);
  } catch (error) {
    next(error);
  }
}

export async function myLinks(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const links = await affiliateService.myLinks(req.user.userId);
    successResponse(res, links);
  } catch (error) {
    next(error);
  }
}

export async function resolveLink(req: Request, res: Response, next: NextFunction) {
  try {
    const link = await affiliateService.getLinkByCode(req.params.code);
    if (!link) throw createError(404, 'NOT_FOUND', 'Invalid referral link');
    await affiliateService.recordClick(req.params.code);
    successResponse(res, {
      program: link.program,
      code: link.code,
      urlPath: link.url_path,
    });
  } catch (error) {
    next(error);
  }
}

export async function myReferrals(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await affiliateService.myReferrals(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, { ...result.meta, totals: result.totals });
  } catch (error) {
    next(error);
  }
}

export async function requestPayout(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ payoutMethod: z.string().min(2) }).parse(req.body);
    const payout = await affiliateService.requestPayout(req.user.userId, data.payoutMethod);
    successResponse(res, payout, 201);
  } catch (error) {
    next(error);
  }
}

export async function myPayouts(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const payouts = await affiliateService.myPayouts(req.user.userId);
    successResponse(res, payouts);
  } catch (error) {
    next(error);
  }
}

export async function adminListReferrals(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await affiliateService.adminListReferrals(req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function adminApproveReferral(req: Request, res: Response, next: NextFunction) {
  try {
    const referral = await affiliateService.adminApproveReferral(Number(req.params.id));
    successResponse(res, referral);
  } catch (error) {
    next(error);
  }
}

export async function adminRejectReferral(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ reason: z.string().min(1).optional() }).parse(req.body ?? {});
    const referral = await affiliateService.adminRejectReferral(Number(req.params.id), data.reason ?? '');
    successResponse(res, referral);
  } catch (error) {
    next(error);
  }
}
