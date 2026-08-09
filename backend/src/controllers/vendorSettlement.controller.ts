import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/vendorSettlement.service.js';
import { successResponse } from '../utils/response.js';

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.settlementDashboard(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function upsertAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ vendorId: z.number(), tenantId: z.number().optional(), legalBusinessName: z.string(), settlementCurrency: z.string().optional(), bankCountry: z.string().optional(), bankName: z.string().optional(), bankAccountIdentifier: z.string().optional(), accountHolderName: z.string().optional(), providerConnection: z.string().optional(), verificationStatus: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.upsertSettlementAccount(d), 201);
  } catch (e) { next(e); }
}
export async function listAccounts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSettlementAccounts(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.verificationStatus === 'string' ? req.query.verificationStatus : undefined)); } catch (e) { next(e); }
}
export async function upsertRule(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), vendorCategory: z.string(), productType: z.string().optional(), settlementDelayDays: z.number().optional(), settlementTrigger: z.string().optional(), minSettlementAmount: z.number().optional(), maxSettlementAmount: z.number().optional(), settlementFrequency: z.string().optional(), holdingPeriodDays: z.number().optional(), riskBasedHold: z.boolean().optional(), disputeHold: z.boolean().optional(), refundHold: z.boolean().optional(), manualReviewRequired: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.upsertSettlementRule(d), 201);
  } catch (e) { next(e); }
}
export async function listRules(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSettlementRules(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function createSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ vendorId: z.number(), tenantId: z.number().optional(), orderId: z.number().optional(), intentId: z.number().optional(), vendorCategory: z.string(), productType: z.string().optional(), grossAmount: z.number(), wmpcFeePct: z.number().optional(), processingFeePct: z.number().optional(), affiliateCommissionPct: z.number().optional(), taxPct: z.number().optional(), refundAdjustment: z.number().optional(), otherFees: z.number().optional(), paymentDate: z.string().optional(), settlementCurrency: z.string().optional(), exchangeRate: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createVendorSettlement({ ...d, paymentDate: d.paymentDate ? new Date(d.paymentDate) : undefined }), 201);
  } catch (e) { next(e); }
}
export async function listSettlements(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listVendorSettlements(req.query.tenantId ? Number(req.query.tenantId) : undefined, req.query.vendorId ? Number(req.query.vendorId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function checkEligibility(req: Request, res: Response, next: NextFunction) {
  try {
    // Session 31 DB2 — empty/omitted flags = auto-derive the 12 gates from real
    // records (fail-closed on unconfirmable gates); explicit flags = human
    // confirmation overriding derived state.
    const d = z.object({ flags: z.record(z.boolean()).optional(), dueDate: z.string().optional() }).parse(req.body ?? {});
    successResponse(res, await svc.checkEligibility(Number(req.params.id), d.flags ?? {}, d.dueDate ? new Date(d.dueDate) : new Date()));
  } catch (e) { next(e); }
}
export async function approveSettlement(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.approveSettlement(Number(req.params.id), (req as any).user?.userId)); } catch (e) { next(e); }
}
export async function createTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    // Session 31 DB2 — provider optional: omitted → multi-provider bank routing
    // over the S30 ProviderAccount catalog (fallback BANK_TRANSFER).
    const d = z.object({ provider: z.string().optional(), providerTransferId: z.string().optional() }).parse(req.body ?? {});
    successResponse(res, await svc.createTransferInstruction(Number(req.params.id), d.provider, d.providerTransferId), 201);
  } catch (e) { next(e); }
}
export async function submitTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ providerTransferId: z.string() }).parse(req.body);
    successResponse(res, await svc.submitTransfer(Number(req.params.id), d.providerTransferId));
  } catch (e) { next(e); }
}
export async function completeTransfer(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.completeTransfer(Number(req.params.id))); } catch (e) { next(e); }
}
export async function failTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ error: z.string() }).parse(req.body);
    successResponse(res, await svc.failTransfer(Number(req.params.id), d.error));
  } catch (e) { next(e); }
}
export async function holdSettlement(req: Request, res: Response, next: NextFunction) {
  try {
    // Session 31 DB2 — optional riskFlags map to the 9-code risk taxonomy.
    const d = z.object({ reason: z.string(), riskFlags: z.record(z.boolean()).optional() }).parse(req.body ?? {});
    successResponse(res, await svc.holdSettlement(Number(req.params.id), d.reason, 'ADMIN', (req as any).user?.userId, d.riskFlags));
  } catch (e) { next(e); }
}
export async function releaseSettlement(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.releaseSettlement(Number(req.params.id), 'ADMIN', (req as any).user?.userId)); } catch (e) { next(e); }
}
export async function listTransfers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTransfers(req.query.settlementId ? Number(req.query.settlementId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function createBatch(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), provider: z.string().optional(), currency: z.string().optional(), settlementIds: z.array(z.number()), totalAmount: z.number() }).parse(req.body);
    successResponse(res, await svc.createBatch(d), 201);
  } catch (e) { next(e); }
}
export async function submitBatch(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.submitBatch(Number(req.params.id))); } catch (e) { next(e); }
}
export async function listBatches(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listBatches(req.query.tenantId ? Number(req.query.tenantId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function recordFunds(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional(), provider: z.string().optional(), availableBalance: z.number(), requiredAmount: z.number() }).parse(req.body);
    successResponse(res, await svc.recordFundsCheck(d), 201);
  } catch (e) { next(e); }
}
export async function listFunds(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listFundsChecks(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function listAudit(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listAudit(req.query.settlementId ? Number(req.query.settlementId) : undefined, req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}
export async function runDailyJob(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional() }).parse(req.body ?? {});
    // Session 31 DB2 — the job auto-derives real gates (never all-true
    // defaults) and queues transfer instructions for due APPROVED settlements.
    successResponse(res, await svc.runDailySettlementJob(d.tenantId));
  } catch (e) { next(e); }
}
