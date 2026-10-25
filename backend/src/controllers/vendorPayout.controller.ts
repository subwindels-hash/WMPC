import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  approvePayout,
  cancelPayout,
  confirmCompletion,
  confirmDelivery,
  getPayoutSettlement,
  handlePayoutWebhook,
  listPayoutSettlements,
  payoutDashboard,
  releasePayoutHold,
  retryPayout,
  runVendorPayoutSweep,
  settlementLedgerEvidence,
} from '../services/vendorPayout.service.js';
import {
  PAYOUT_CATEGORIES,
  PAYOUT_MODES,
  PAYOUT_PROVIDERS,
  PAYOUT_TRIGGERS,
  loadVendorPayoutPolicy,
  payoutPolicyView,
  saveVendorPayoutPolicy,
} from '../services/payoutPolicy.service.js';
import { payoutProviderStatus } from '../services/payouts/index.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Session 38 — Automatic Vendor Payout API
//
// Authorization is the route's job (see vendorPayout.routes.ts); this layer
// only validates input and never widens what a caller may see:
//   • a VENDOR always sees its OWN settlements/dashboard (the vendor id is
//     taken from the authenticated principal, never from the query string)
//   • operator actions (approve/release/retry/cancel/sweep/policy) are
//     SUPER_ADMIN/ADMIN only and additionally refuse a vendor acting on its
//     own payout inside the service
// • a vendor cannot confirm its own delivery/completion: only the order
//   customer, an administrator or an authorised delivery actor can.
// ============================================================

function actor(req: Request): { id: number; role: string; tenantId: number | null } {
  const user = (req as { user?: { userId?: number; roleName?: string; tenantId?: number | null } }).user;
  if (!user?.userId) throw createError(401, 'UNAUTHORIZED', 'Authentication is required');
  return { id: user.userId, role: user.roleName ?? 'CUSTOMER', tenantId: user.tenantId ?? null };
}

const listQuery = z.object({
  status: z.string().max(40).optional(),
  category: z.enum(PAYOUT_CATEGORIES).optional(),
  orderId: z.coerce.number().int().positive().optional(),
  vendorId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

const confirmationBody = z.object({ note: z.string().max(500).optional() });

const cancelBody = z.object({ reason: z.string().min(3).max(300) });

const sweeepBody = z.object({
  dryRun: z.boolean().optional(),
  limit: z.number().int().min(1).max(500).optional(),
});

const categoryRule = z.object({
  enabled: z.boolean().optional(),
  trigger: z.enum(PAYOUT_TRIGGERS).optional(),
  delay_days: z.number().int().min(0).max(90).optional(),
  delay_minutes: z.number().int().min(0).max(60 * 24 * 90).optional(),
  min_amount: z.number().min(0).optional(),
});

const policyBody = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(PAYOUT_MODES).optional(),
  timezone: z.string().min(1).max(60).optional(),
  min_payout_amount: z.number().min(0).optional(),
  max_payout_amount: z.number().min(0).nullable().optional(),
  manual_review_above: z.number().min(0).nullable().optional(),
  processing_fee_pct: z.number().min(0).max(100).optional(),
  tax_withholding_pct: z.number().min(0).max(100).optional(),
  reserve_pct: z.number().min(0).max(100).optional(),
  allowed_providers: z.array(z.enum(PAYOUT_PROVIDERS)).optional(),
  require_verified_bank_account: z.boolean().optional(),
  categories: z.record(categoryRule).optional(),
  retry: z
    .object({
      max_attempts: z.number().int().min(1).max(10).optional(),
      base_delay_minutes: z.number().int().min(1).max(1440).optional(),
    })
    .optional(),
  sweep_interval_seconds: z.number().int().min(10).max(3600).optional(),
  confirmLivePayouts: z.boolean().optional(),
});

// ---------------------------------------------------------------- reads

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    const view = await payoutDashboard({
      tenantId: who.role === 'VENDOR' ? who.tenantId ?? undefined : undefined,
      vendorId: who.role === 'VENDOR' ? who.id : undefined,
    });
    successResponse(res, view);
  } catch (error) {
    next(error);
  }
}

export async function listSettlements(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    const query = listQuery.parse(req.query ?? {});
    const result = await listPayoutSettlements({
      ...query,
      tenantId: who.tenantId ?? undefined,
      vendorId: who.role === 'VENDOR' ? who.id : query.vendorId,
    });
    successResponse(res, result.items, 200, { pagination: result.meta, timezone: result.timezone });
  } catch (error) {
    next(error);
  }
}

export async function settlementDetail(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_INPUT', 'Invalid settlement id');
    successResponse(res, await getPayoutSettlement(id));
  } catch (error) {
    next(error);
  }
}

export async function settlementLedger(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw createError(400, 'INVALID_INPUT', 'Invalid settlement id');
    successResponse(res, await settlementLedgerEvidence(id));
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------- customer/admin confirmations

export async function deliveryConfirmation(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    const orderId = Number(req.params.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) throw createError(400, 'INVALID_INPUT', 'Invalid order id');
    const body = confirmationBody.parse(req.body ?? {});
    successResponse(
      res,
      await confirmDelivery({ orderId, actorId: who.id, actorRole: who.role, note: body.note }),
      201,
    );
  } catch (error) {
    next(error);
  }
}

export async function completionConfirmation(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    const orderId = Number(req.params.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) throw createError(400, 'INVALID_INPUT', 'Invalid order id');
    const body = confirmationBody.parse(req.body ?? {});
    successResponse(
      res,
      await confirmCompletion({ orderId, actorId: who.id, actorRole: who.role, note: body.note }),
      201,
    );
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------- operator actions

export async function approve(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    successResponse(res, await approvePayout(Number(req.params.id), { id: who.id, role: who.role }));
  } catch (error) {
    next(error);
  }
}

export async function release(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    successResponse(res, await releasePayoutHold(Number(req.params.id), { id: who.id, role: who.role }));
  } catch (error) {
    next(error);
  }
}

export async function retry(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    successResponse(res, await retryPayout(Number(req.params.id), { id: who.id, role: who.role }));
  } catch (error) {
    next(error);
  }
}

export async function cancel(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    const body = cancelBody.parse(req.body ?? {});
    successResponse(res, await cancelPayout(Number(req.params.id), { id: who.id, role: who.role }, body.reason));
  } catch (error) {
    next(error);
  }
}

export async function runSweep(req: Request, res: Response, next: NextFunction) {
  try {
    const body = sweeepBody.parse(req.body ?? {});
    const summary = await runVendorPayoutSweep({ dryRun: body.dryRun, limit: body.limit });
    successResponse(res, summary);
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------- policy (Super Admin)

export async function getPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const policy = await loadVendorPayoutPolicy({ fresh: req.query.fresh === 'true' });
    successResponse(res, { ...payoutPolicyView(policy), providers: payoutProviderStatus() });
  } catch (error) {
    next(error);
  }
}

export async function updatePolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const who = actor(req);
    const body = policyBody.parse(req.body ?? {});
    const saved = await saveVendorPayoutPolicy({ ...body, actorId: who.id } as Parameters<typeof saveVendorPayoutPolicy>[0]);
    successResponse(res, { ...payoutPolicyView(saved), providers: payoutProviderStatus() });
  } catch (error) {
    next(error);
  }
}

// ---------------------------------------------------------------- provider webhook

/**
 * Provider callback. Verification, idempotency and completion all live in the
 * service: `provider.verifyWebhook` (signature) → `payout_provider_events`
 * unique inbox → guarded settlement transition. A duplicate callback is a 200
 * with `DUPLICATE` so providers stop retrying, and it mutates nothing.
 */
export async function payoutWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const providerKey = String(req.params.provider ?? '').toUpperCase();
    const captured = (req as Request & { rawBody?: string | Buffer }).rawBody;
    const raw = Buffer.isBuffer(captured) ? captured.toString('utf8') : captured;
    const body = raw ?? (Buffer.isBuffer(req.body) ? req.body.toString('utf8') : typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
    const headers: Record<string, string | undefined> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      headers[key.toLowerCase()] = Array.isArray(value) ? value[0] : value;
    }
    const result = await handlePayoutWebhook(providerKey, headers, body);
    res.status(result.status === 'FAILED' ? 422 : 200).json({ success: result.status !== 'FAILED', data: result });
  } catch (error) {
    next(error);
  }
}
