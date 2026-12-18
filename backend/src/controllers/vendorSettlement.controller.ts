import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/vendorSettlement.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function assertSettlementAdmin(req: Request): void {
  const role = req.user?.roleName;
  if (role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Admin access required for settlement operations');
  }
}

function assertVendorOrSettlementAdmin(req: Request): void {
  const role = req.user?.roleName;
  if (role !== 'VENDOR' && role !== 'ADMIN' && role !== 'SUPER_ADMIN') {
    throw createError(403, 'FORBIDDEN', 'Vendor or admin access required');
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

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try {
    assertVendorOrSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.settlementDashboard(tenantId));
  } catch (e) { next(e); }
}
export async function upsertAccount(req: Request, res: Response, next: NextFunction) {
  try {
    assertVendorOrSettlementAdmin(req);
    const d = z.object({
      vendorId: z.number(),
      tenantId: z.number().optional(),
      legalBusinessName: z.string(),
      settlementCurrency: z.string().optional(),
      bankCountry: z.string().optional(),
      bankName: z.string().optional(),
      bankCode: z.string().optional(),
      bankAccountIdentifier: z.string().optional(),
      accountHolderName: z.string().optional(),
      providerConnection: z.string().optional(),
      verificationStatus: z.string().optional(),
      gateway: z.enum(['PAYSTACK', 'FLUTTERWAVE']).optional(),
      previousAccountNumber: z.string().min(1).max(128).optional(),
      previousAccountVerificationToken: z.string().min(1).max(2048).optional(),
      stepUpToken: z.string().min(1).max(2048).optional(),
    }).parse(req.body);
    if (req.user?.roleName === 'VENDOR') {
      if (d.vendorId !== req.user.userId) {
        throw createError(403, 'FORBIDDEN', 'Vendors can only manage their own settlement account');
      }
      if (d.verificationStatus && d.verificationStatus !== 'PENDING') {
        throw createError(403, 'FORBIDDEN', 'Vendors cannot self-verify settlement accounts');
      }
    }
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.upsertSettlementAccount({
      ...d,
      tenantId,
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
    }), 201);
  } catch (e) { next(e); }
}
export async function listPendingAccounts(req: Request, res: Response, next: NextFunction) {
  try {
    assertVendorOrSettlementAdmin(req);
    const requested = req.query.vendorId !== undefined ? Number(req.query.vendorId) : undefined;
    const requestedTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, requestedTenant);
    if (req.user?.roleName === 'VENDOR') {
      if (requested !== undefined && requested !== req.user.userId) {
        throw createError(403, 'FORBIDDEN', 'Vendors can only view their own pending payout accounts');
      }
    }
    const vendorId = req.user?.roleName === 'VENDOR' ? req.user.userId : requested;
    if (!vendorId) throw createError(400, 'VENDOR_ID_REQUIRED', 'A vendor ID is required for administrators');
    successResponse(res, await svc.listPendingVendorPayoutAccounts(vendorId, tenantId));
  } catch (e) { next(e); }
}

export async function listAccounts(req: Request, res: Response, next: NextFunction) {
  try {
    assertVendorOrSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listSettlementAccounts(tenantId, typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : undefined));
  } catch (e) { next(e); }
}
export async function upsertRule(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ tenantId: z.number().optional(), vendorCategory: z.string(), productType: z.string().optional(), settlementDelayDays: z.number().optional(), settlementTrigger: z.string().optional(), minSettlementAmount: z.number().optional(), maxSettlementAmount: z.number().optional(), settlementFrequency: z.string().optional(), holdingPeriodDays: z.number().optional(), riskBasedHold: z.boolean().optional(), disputeHold: z.boolean().optional(), refundHold: z.boolean().optional(), manualReviewRequired: z.boolean().optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.upsertSettlementRule({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listRules(req: Request, res: Response, next: NextFunction) {
  try {
    assertVendorOrSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listSettlementRules(tenantId));
  } catch (e) { next(e); }
}
export async function createSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ vendorId: z.number(), tenantId: z.number().optional(), orderId: z.number().optional(), intentId: z.number().optional(), vendorCategory: z.string(), productType: z.string().optional(), grossAmount: z.number(), wmpcFeePct: z.number().optional(), processingFeePct: z.number().optional(), affiliateCommissionPct: z.number().optional(), taxPct: z.number().optional(), refundAdjustment: z.number().optional(), otherFees: z.number().optional(), paymentDate: z.string().optional(), settlementCurrency: z.string().optional(), exchangeRate: z.number().optional() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.createVendorSettlement({ ...d, tenantId, paymentDate: d.paymentDate ? new Date(d.paymentDate) : undefined }), 201);
  } catch (e) { next(e); }
}
export async function listSettlements(req: Request, res: Response, next: NextFunction) {
  try {
    assertVendorOrSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    const qVendor = req.query.vendorId !== undefined ? Number(req.query.vendorId) : undefined;
    if (req.user?.roleName === 'VENDOR' && qVendor !== undefined && qVendor !== req.user.userId) {
      throw createError(403, 'FORBIDDEN', 'Vendors can only view their own settlements');
    }
    const vendorId = req.user?.roleName === 'VENDOR' ? req.user.userId : qVendor;
    successResponse(res, await svc.listVendorSettlements(tenantId, vendorId, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function checkEligibility(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    // Session 31 DB2 — empty/omitted flags = auto-derive the 12 gates from real
    // records (fail-closed on unconfirmable gates); explicit flags = human
    // confirmation overriding derived state.
    const d = z.object({ flags: z.record(z.string(), z.boolean()).optional(), dueDate: z.string().optional() }).parse(req.body ?? {});
    successResponse(res, await svc.checkEligibility(Number(req.params.id), d.flags ?? {}, d.dueDate ? new Date(d.dueDate) : new Date()));
  } catch (e) { next(e); }
}
export async function approveSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    successResponse(res, await svc.approveSettlement(Number(req.params.id), (req as any).user?.userId));
  } catch (e) { next(e); }
}
export async function createTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    // Session 31 DB2 — provider optional: omitted → multi-provider bank routing
    // over the S30 ProviderAccount catalog (fallback BANK_TRANSFER).
    const d = z.object({ provider: z.string().optional(), providerTransferId: z.string().optional() }).parse(req.body ?? {});
    successResponse(res, await svc.createTransferInstruction(Number(req.params.id), d.provider, d.providerTransferId), 201);
  } catch (e) { next(e); }
}
export async function submitTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ providerTransferId: z.string() }).parse(req.body);
    successResponse(res, await svc.submitTransfer(Number(req.params.id), d.providerTransferId));
  } catch (e) { next(e); }
}
export async function completeTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    successResponse(res, await svc.completeTransfer(Number(req.params.id)));
  } catch (e) { next(e); }
}
export async function failTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ error: z.string() }).parse(req.body);
    successResponse(res, await svc.failTransfer(Number(req.params.id), d.error));
  } catch (e) { next(e); }
}
export async function holdSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    // Session 31 DB2 — optional riskFlags map to the 9-code risk taxonomy.
    const d = z.object({ reason: z.string(), riskFlags: z.record(z.string(), z.boolean()).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.holdSettlement(Number(req.params.id), d.reason, 'ADMIN', (req as any).user?.userId, d.riskFlags));
  } catch (e) { next(e); }
}
export async function releaseSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    successResponse(res, await svc.releaseSettlement(Number(req.params.id), 'ADMIN', (req as any).user?.userId));
  } catch (e) { next(e); }
}
export async function listTransfers(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    successResponse(res, await svc.listTransfers(req.query.settlementId ? Number(req.query.settlementId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function createBatch(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ tenantId: z.number().optional(), provider: z.string().optional(), currency: z.string().optional(), settlementIds: z.array(z.number()), totalAmount: z.number() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.createBatch({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function submitBatch(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    successResponse(res, await svc.submitBatch(Number(req.params.id)));
  } catch (e) { next(e); }
}
export async function listBatches(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listBatches(tenantId, typeof req.query.status === 'string' ? req.query.status : undefined));
  } catch (e) { next(e); }
}
export async function recordFunds(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ tenantId: z.number().optional(), provider: z.string().optional(), availableBalance: z.number(), requiredAmount: z.number() }).parse(req.body);
    const tenantId = resolveScopedTenant(req, d.tenantId);
    successResponse(res, await svc.recordFundsCheck({ ...d, tenantId }), 201);
  } catch (e) { next(e); }
}
export async function listFunds(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listFundsChecks(tenantId));
  } catch (e) { next(e); }
}
export async function listAudit(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const qTenant = req.query.tenantId !== undefined ? Number(req.query.tenantId) : undefined;
    const tenantId = resolveScopedTenant(req, qTenant);
    successResponse(res, await svc.listAudit(req.query.settlementId ? Number(req.query.settlementId) : undefined, tenantId));
  } catch (e) { next(e); }
}
export async function runDailyJob(req: Request, res: Response, next: NextFunction) {
  try {
    assertSettlementAdmin(req);
    const d = z.object({ tenantId: z.number().optional() }).parse(req.body ?? {});
    const tenantId = resolveScopedTenant(req, d.tenantId);
    // Session 31 DB2 — the job auto-derives real gates (never all-true
    // defaults) and queues transfer instructions for due APPROVED settlements.
    successResponse(res, await svc.runDailySettlementJob(tenantId));
  } catch (e) { next(e); }
}
