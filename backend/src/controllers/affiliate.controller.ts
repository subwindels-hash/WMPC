import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as affiliateService from '../services/affiliate.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function createOrUpdateProgram(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      commissionRate: z.number().positive().max(100).optional(),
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
    const data = z.object({ programId: z.number().int(), productId: z.number().int().positive().optional() }).parse(req.body);
    const link = await affiliateService.generateLink(data.programId, req.user.userId, data.productId);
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
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const referral = await affiliateService.adminApproveReferral(Number(req.params.id), req.user.userId);
    successResponse(res, referral);
  } catch (error) {
    next(error);
  }
}

export async function adminRejectReferral(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ reason: z.string().min(1).optional() }).parse(req.body ?? {});
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const referral = await affiliateService.adminRejectReferral(Number(req.params.id), data.reason ?? '', req.user.userId);
    successResponse(res, referral);
  } catch (error) {
    next(error);
  }
}


export async function getVendorSettings(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await affiliateService.getVendorAffiliateSettings(req.user.userId));
  } catch (error) { next(error); }
}

export async function updateVendorSettings(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const method = z.enum(['PERCENTAGE', 'FIXED_PER_UNIT']);
    const data = z.object({
      enabled: z.boolean().optional(),
      commissionRate: z.number().positive().max(100).optional(),
      calculationMethod: method.optional(),
      description: z.string().max(2000).optional(),
      products: z.array(z.object({
        productId: z.number().int().positive(), enabled: z.boolean(),
        commissionRate: z.number().positive().max(100).nullable().optional(),
        calculationMethod: method.nullable().optional(),
        terms: z.string().max(2000).nullable().optional(),
      })).max(500).optional(),
    }).strict().parse(req.body);
    successResponse(res, await affiliateService.saveVendorAffiliateSettings(req.user.userId, data));
  } catch (error) { next(error); }
}

export async function eligibleProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 100) : undefined;
    successResponse(res, await affiliateService.listEligibleAffiliateProducts({ search }));
  } catch (error) { next(error); }
}

export async function reviewAffiliateProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { approved } = z.object({ approved: z.boolean() }).parse(req.body);
    successResponse(res, await affiliateService.setAffiliateProductApproval(Number(req.params.productId), approved, req.user.userId));
  } catch (error) { next(error); }
}

export async function updateAffiliatePolicy(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({ minRate: z.number().nonnegative(), maxRate: z.number().positive().max(100), defaultRate: z.number().nonnegative().max(100), methods: z.array(z.enum(['PERCENTAGE', 'FIXED_PER_UNIT'])).min(1) }).parse(req.body);
    successResponse(res, await affiliateService.setAffiliatePolicy(data, req.user.userId));
  } catch (error) { next(error); }
}


export async function getAffiliateAdminSettings(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await affiliateService.getAffiliateAdminSettings()); }
  catch (error) { next(error); }
}


export async function updateAffiliateAccountStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) }).parse(req.body);
    successResponse(res, await affiliateService.setAffiliateAccountStatus(Number(req.params.affiliateId), status, req.user.userId));
  } catch (error) { next(error); }
}
