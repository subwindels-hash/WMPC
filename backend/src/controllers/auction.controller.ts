import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as auctionService from '../services/auction.service.js';
import * as auctionConfigService from '../services/auctionConfig.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';

// ============================================================
// Auction Module controllers (Session 37)
// Thin HTTP layer only: parse/validate the shape, call the
// service, return the standard WMPC envelope. Every authorization
// and business decision lives in the service (routes add RBAC).
// NOTE: no controller accepts a client-supplied `status` — the
// frontend cannot arbitrarily set auction state.
// ============================================================

const rulesSchema = z.object({
  description: z.string().max(4000).optional(),
  cancellation_policy: z.string().max(2000).optional(),
  buy_now_rules: z.string().max(2000).optional(),
  fallback_to_next_bidder: z.boolean().optional(),
}).passthrough().optional().nullable();

const createAuctionSchema = z.object({
  productId: z.number().int().positive(),
  startPrice: z.number().positive(),
  minIncrement: z.number().positive(),
  reservePrice: z.number().positive().optional().nullable(),
  buyNowPrice: z.number().positive().optional().nullable(),
  startsAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
  endsAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
  quantity: z.number().int().min(1).max(100).optional(),
  antiSnipingEnabled: z.boolean().optional(),
  antiSnipingWindowMinutes: z.number().int().min(0).max(60).optional(),
  antiSnipingExtensionMinutes: z.number().int().min(0).max(60).optional(),
  paymentDeadlineMinutes: z.number().int().min(0).max(20160).optional(),
  rules: rulesSchema,
});

const updateAuctionSchema = createAuctionSchema.partial().omit({ productId: true });

const placeBidSchema = z.object({
  amount: z.number().positive(),
  idempotencyKey: z.string().min(8).max(200).optional(),
  deviceFingerprint: z.string().max(200).optional(),
});

const buyNowSchema = z.object({
  idempotencyKey: z.string().min(8).max(200).optional(),
});

const finalizeSchema = z.object({
  shippingAddress: z.record(z.string(), z.unknown()).optional(),
  paymentMethod: z.string().max(40).optional(),
  idempotencyKey: z.string().min(8).max(200).optional(),
});

function parseId(raw: string | undefined): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw createError(400, 'INVALID_ID', 'A valid numeric id is required');
  }
  return id;
}

// ---------------- Public reads ----------------

export async function listAuctions(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await auctionService.listAuctions({
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      categoryId: req.query.categoryId ? Number(req.query.categoryId) : undefined,
      vendorId: req.query.vendorId ? Number(req.query.vendorId) : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    successResponse(res, result.items, 200, {
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit),
      },
    });
  } catch (e) { next(e); }
}

export async function getAuction(req: Request, res: Response, next: NextFunction) {
  try {
    const view = await auctionService.getAuctionPublicView(parseId(req.params.id), req.user?.userId ?? null);
    successResponse(res, view);
  } catch (e) { next(e); }
}

export async function getAuctionForProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const view = await auctionService.getAuctionByProductId(parseId(req.params.productId), req.user?.userId ?? null);
    successResponse(res, view);
  } catch (e) { next(e); }
}

export async function listAuctionBids(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseId(req.params.id);
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const result = await auctionService.listBids(id, page, limit);
    successResponse(res, result.items, 200, {
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit),
      },
    });
  } catch (e) { next(e); }
}

// ---------------- Bid / buy ----------------

export async function placeBid(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = parseId(req.params.id);
    const body = placeBidSchema.parse(req.body);
    const result = await auctionService.placeBid(id, req.user.userId, body.amount, {
      idempotencyKey: body.idempotencyKey ?? (req.headers['idempotency-key'] as string | undefined),
      ipAddress: req.ip,
      deviceFingerprint: body.deviceFingerprint,
      userAgent: req.headers['user-agent'],
    });
    successResponse(res, result, 201);
  } catch (e) {
    // Prisma unique-constraint on idempotency_key → friendly replay/conflict.
    const code = (e as { code?: string }).code;
    if (code === 'P2002') {
      return next(createError(409, 'AUCTION_BID_REPLAY', 'This bid was already submitted'));
    }
    next(e);
  }
}

export async function buyNow(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = parseId(req.params.id);
    const body = buyNowSchema.parse(req.body ?? {});
    const result = await auctionService.buyNow(id, req.user.userId, {
      idempotencyKey: body.idempotencyKey ?? (req.headers['idempotency-key'] as string | undefined),
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function watchAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await auctionService.watchAuction(req.user.userId, parseId(req.params.id));
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function unwatchAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    await auctionService.unwatchAuction(req.user.userId, parseId(req.params.id));
    successResponse(res, { unwatched: true });
  } catch (e) { next(e); }
}

// ---------------- Winner payment ----------------

export async function finalizeWinnerPurchase(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = parseId(req.params.id);
    const body = finalizeSchema.parse(req.body ?? {});
    const result = await auctionService.finalizeWinnerPurchase(id, req.user.userId, {
      shippingAddress: body.shippingAddress,
      paymentMethod: body.paymentMethod,
      idempotencyKey: body.idempotencyKey ?? (req.headers['idempotency-key'] as string | undefined),
    });
    successResponse(res, result, result.createdOrder ? 201 : 200);
  } catch (e) { next(e); }
}

export async function acceptFallbackOffer(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await auctionService.acceptFallbackOffer(parseId(req.params.id), req.user.userId);
    successResponse(res, { accepted: true, auctionId: result.auction.id });
  } catch (e) { next(e); }
}

// ---------------- Vendor surface ----------------

export async function createAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = createAuctionSchema.parse(req.body);
    const auction = await auctionService.createAuction(
      req.user.userId,
      {
        productId: body.productId,
        startPrice: body.startPrice,
        minIncrement: body.minIncrement,
        reservePrice: body.reservePrice ?? null,
        buyNowPrice: body.buyNowPrice ?? null,
        startsAt: new Date(body.startsAt),
        endsAt: new Date(body.endsAt),
        quantity: body.quantity,
        antiSnipingEnabled: body.antiSnipingEnabled,
        antiSnipingWindowMinutes: body.antiSnipingWindowMinutes,
        antiSnipingExtensionMinutes: body.antiSnipingExtensionMinutes,
        paymentDeadlineMinutes: body.paymentDeadlineMinutes,
        rules: body.rules ?? null,
      },
      req.user.roleName
    );
    successResponse(res, auction, 201);
  } catch (e) { next(e); }
}

export async function updateAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = updateAuctionSchema.parse(req.body);
    const auction = await auctionService.updateAuction(req.user.userId, parseId(req.params.id), {
      ...(body.startPrice !== undefined ? { startPrice: body.startPrice } : {}),
      ...(body.minIncrement !== undefined ? { minIncrement: body.minIncrement } : {}),
      ...(body.reservePrice !== undefined ? { reservePrice: body.reservePrice } : {}),
      ...(body.buyNowPrice !== undefined ? { buyNowPrice: body.buyNowPrice } : {}),
      ...(body.startsAt !== undefined ? { startsAt: new Date(body.startsAt) } : {}),
      ...(body.endsAt !== undefined ? { endsAt: new Date(body.endsAt) } : {}),
      ...(body.quantity !== undefined ? { quantity: body.quantity } : {}),
      ...(body.antiSnipingEnabled !== undefined ? { antiSnipingEnabled: body.antiSnipingEnabled } : {}),
      ...(body.paymentDeadlineMinutes !== undefined ? { paymentDeadlineMinutes: body.paymentDeadlineMinutes } : {}),
      ...(body.rules !== undefined ? { rules: body.rules as never } : {}),
    });
    successResponse(res, auction);
  } catch (e) { next(e); }
}

export async function publishAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const auction = await auctionService.publishAuction(req.user.userId, parseId(req.params.id));
    successResponse(res, auction);
  } catch (e) { next(e); }
}

export async function cancelAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = z.object({ reason: z.string().min(5).max(1000) }).parse(req.body);
    const auction = await auctionService.cancelAuction(req.user.userId, parseId(req.params.id), body.reason, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
    successResponse(res, auction);
  } catch (e) { next(e); }
}

export async function listMyAuctions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const items = await auctionService.listMyAuctions(req.user.userId, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    successResponse(res, items);
  } catch (e) { next(e); }
}

export async function vendorBidHistory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await auctionService.getVendorBidHistory(parseId(req.params.id), req.user.userId);
    successResponse(res, result.items);
  } catch (e) { next(e); }
}

// ---------------- Customer surface ----------------

export async function listMyBids(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const items = await auctionService.listMyBids(req.user.userId, {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
    });
    successResponse(res, items);
  } catch (e) { next(e); }
}

// ---------------- Admin surface ----------------

export async function adminListAuctions(req: Request, res: Response, next: NextFunction) {
  try {
    const result = await auctionService.listAuctions({
      status: typeof req.query.status === 'string' ? req.query.status : 'ALL',
      // Staff see drafts; the public list never does.
      includeDraft: true,
      vendorId: req.query.vendorId ? Number(req.query.vendorId) : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });
    successResponse(res, result.items, 200, {
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: Math.ceil(result.total / result.limit),
      },
    });
  } catch (e) { next(e); }
}

export async function adminGetConfig(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await auctionConfigService.getAuctionConfig());
  } catch (e) { next(e); }
}

export async function adminUpdateConfig(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // `reason` is operator context for the audit trail, not configuration.
    // It is stripped here so it can never be merged into PlatformSetting.value.
    const { reason, ...patch } = (req.body ?? {}) as Record<string, unknown>;
    if (reason !== undefined && (typeof reason !== 'string' || reason.trim().length < 5)) {
      throw createError(400, 'AUCTION_CONFIG_REASON_REQUIRED',
        'A reason of at least 5 characters is required for a configuration change');
    }
    const config = await auctionConfigService.updateAuctionConfig(
      req.user.userId,
      patch as never
    );
    await recordAdminAudit(req.user.userId, 'AUCTION_CONFIG_UPDATED', 'auction_config', null, {
      reason: typeof reason === 'string' ? reason.trim() : undefined,
      patch,
      ip: req.ip,
    });
    successResponse(res, config);
  } catch (e) { next(e); }
}

export async function adminCancelAuction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = z.object({ reason: z.string().min(5).max(1000) }).parse(req.body);
    const auction = await auctionService.adminCancelAuction(req.user.userId, parseId(req.params.id), body.reason, {
      ipAddress: req.ip,
    });
    successResponse(res, auction);
  } catch (e) { next(e); }
}

export async function adminFlagDispute(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = z.object({ note: z.string().min(5).max(2000) }).parse(req.body);
    const auction = await auctionService.adminFlagDispute(parseId(req.params.id), req.user.userId, body.note);
    await recordAdminAudit(req.user.userId, 'AUCTION_DISPUTED', 'auction', parseId(req.params.id), { note: body.note });
    successResponse(res, auction);
  } catch (e) { next(e); }
}

export async function adminResolveDispute(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const body = z.object({
      status: z.enum(['SOLD', 'UNSOLD', 'CANCELLED', 'ENDED_AWAITING_PAYMENT']),
      note: z.string().min(5).max(2000),
    }).parse(req.body);
    const auction = await auctionService.adminResolveDispute(parseId(req.params.id), req.user.userId, body);
    successResponse(res, auction);
  } catch (e) { next(e); }
}

/** Manual lifecycle trigger — operational recovery for stuck auctions. */
export async function adminRunLifecycle(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { runAuctionLifecycleJob } = await import('../jobs/auctionLifecycle.job.js');
    const summary = await runAuctionLifecycleJob();
    await recordAdminAudit(req.user.userId, 'AUCTION_LIFECYCLE_RUN', 'auction', null, summary as unknown as Record<string, unknown>);
    successResponse(res, summary);
  } catch (e) { next(e); }
}
