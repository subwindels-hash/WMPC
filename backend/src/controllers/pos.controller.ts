import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as pos from '../services/retail/retailPos.service.js';
import * as stores from '../services/retail/retailStores.service.js';
import * as inventory from '../services/retail/retailInventory.service.js';
import { hardwareTestGuidance, HARDWARE_DEVICE_KINDS } from '../services/retail/retailTypes.js';

function userId(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
  return req.user.userId;
}

const lineSchema = z.object({
  productId: z.number().int().optional(),
  sku: z.string().max(120).optional(),
  barcode: z.string().max(64).optional(),
  quantity: z.number().int().min(1).max(10000),
  discount: z.number().min(0).optional(),
  taxRatePct: z.number().min(0).max(100).optional(),
});

const checkoutSchema = z.object({
  terminalId: z.number().int(),
  clientTxnId: z.string().min(8).max(120),
  offline: z.boolean().optional(),
  lines: z.array(lineSchema).min(1).max(200),
  payments: z
    .array(z.object({ method: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'WALLET', 'OTHER']), amount: z.number().min(0.01), reference: z.string().max(160).optional() }))
    .min(1)
    .max(10),
  cartDiscount: z.number().min(0).optional(),
  shiftId: z.number().int().optional(),
  customerId: z.number().int().optional(),
  allowPartial: z.boolean().optional(),
});

export async function ping(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, { pong: true, serverTime: new Date().toISOString() });
  } catch (e) { next(e); }
}

/** Product lookup by productId / sku / barcode. Terminal must be active. */
export async function lookup(req: Request, res: Response, next: NextFunction) {
  try {
    const q = z
      .object({
        terminalId: z.coerce.number().int().optional(),
        productId: z.coerce.number().int().optional(),
        sku: z.string().max(120).optional(),
        barcode: z.string().max(64).optional(),
      })
      .parse(req.query);
    successResponse(res, await pos.lookupForCashier(userId(req), {
      productId: q.productId,
      sku: q.sku,
      barcode: q.barcode,
    }));
  } catch (e) { next(e); }
}

export async function checkout(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = checkoutSchema.parse(req.body);
    const result = await pos.posCheckout({ ...parsed, cashierUserId: userId(req) });
    successResponse(res, result, result.replay ? 200 : 201);
  } catch (e) { next(e); }
}

export async function syncOffline(req: Request, res: Response, next: NextFunction) {
  try {
    const { terminalId } = z.object({ terminalId: z.number().int() }).parse(req.body);
    // Terminal binding check happens inside; actor is the cashier/user.
    successResponse(res, await pos.syncOfflineTransactions({ cashierUserId: userId(req), terminalId }));
  } catch (e) { next(e); }
}

export async function cancelTransaction(req: Request, res: Response, next: NextFunction) {
  try {
    const { reason } = z.object({ reason: z.string().max(300).optional() }).optional().default({}).parse(req.body ?? {});
    successResponse(res, await pos.cancelPosTransaction({ cashierUserId: userId(req), transactionId: Number(req.params.id), reason }));
  } catch (e) { next(e); }
}

export async function openShift(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ terminalId: z.number().int().optional(), openingFloat: z.number().min(0) }).parse(req.body);
    successResponse(res, await stores.openShift({ cashierUserId: userId(req), ...parsed }), 201);
  } catch (e) { next(e); }
}

export async function closeShift(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ shiftId: z.number().int(), actualClosing: z.number().min(0), notes: z.string().max(500).optional() }).parse(req.body);
    successResponse(res, await stores.closeShift({ cashierUserId: userId(req), ...parsed }));
  } catch (e) { next(e); }
}

export async function cashMovement(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z
      .object({
        vendorId: z.number().int(),
        shiftId: z.number().int(),
        type: z.enum(['WITHDRAWAL', 'REFUND']),
        amount: z.number().min(0.01),
        reason: z.string().max(300).optional(),
        authorizedBy: z.number().int().optional(),
      })
      .parse(req.body);
    successResponse(res, await stores.recordCashMovement({ ...parsed, method: 'CASH', actorUserId: userId(req) }), 201);
  } catch (e) { next(e); }
}

export async function myCashier(req: Request, res: Response, next: NextFunction) {
  try {
    const cashier = await stores.getCashierByUserId(userId(req));
    successResponse(res, cashier);
  } catch (e) { next(e); }
}

export async function myShifts(req: Request, res: Response, next: NextFunction) {
  try {
    const cashier = await stores.getCashierByUserId(userId(req));
    if (!cashier) throw createError(404, 'CASHIER_NOT_FOUND', 'Cashier profile not found');
    // Cashiers see their own shifts; vendors/managers use /retail/shifts.
    const shifts = await stores.listShifts(cashier.store.vendor_id, { branchId: cashier.branch_id });
    const mine = shifts.filter((s) => s.cashier_id === cashier.id);
    successResponse(res, mine);
  } catch (e) { next(e); }
}

export async function myTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const cashier = await stores.getCashierByUserId(userId(req));
    if (!cashier) throw createError(404, 'CASHIER_NOT_FOUND', 'Cashier profile not found');
    const txns = await pos.listPosTransactions(cashier.store.vendor_id, { cashierId: cashier.id, limit: 50 });
    successResponse(res, txns);
  } catch (e) { next(e); }
}

export async function branchAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    const cashier = await stores.getCashierByUserId(userId(req));
    if (!cashier) throw createError(403, 'CASHIER_REQUIRED', 'Requires cashier profile');
    const productIds = typeof req.query.productIds === 'string' ? req.query.productIds.split(',').map(Number).filter(Boolean) : undefined;
    successResponse(res, await inventory.readAvailabilityForVendor(cashier.store.vendor_id, { branchId: cashier.branch_id, productIds }));
  } catch (e) { next(e); }
}

export async function hardwareTest(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z
      .object({
        vendorId: z.number().int().optional(),
        terminalId: z.number().int(),
        deviceKind: z.enum(HARDWARE_DEVICE_KINDS),
        connection: z.enum(['USB', 'BLUETOOTH', 'NETWORK', 'BROWSER', 'BRIDGE']).optional(),
        brand: z.string().max(80).optional(),
        model: z.string().max(80).optional(),
        result: z.object({ ok: z.boolean(), detail: z.string().max(500).optional(), meta: z.record(z.string(), z.unknown()).optional() }),
      })
      .parse(req.body);
    // Cashiers don't carry vendorId — resolve it from their cashier profile.
    let vendorId = parsed.vendorId;
    if (!vendorId) {
      const cashier = await stores.getCashierByUserId(userId(req));
      vendorId = cashier?.store.vendor_id;
    }
    if (!vendorId) throw createError(400, 'VENDOR_REQUIRED', 'vendorId could not be resolved for this session');
    successResponse(res, await pos.recordHardwareTest({ ...parsed, vendorId }));
  } catch (e) { next(e); }
}

export async function hardwareList(req: Request, res: Response, next: NextFunction) {
  try {
    // Cashiers resolve their vendor from their own profile; vendors/admins pass ?vendorId.
    const cashier = await stores.getCashierByUserId(userId(req));
    const vendorId = cashier?.store.vendor_id ?? Number(req.query.vendorId);
    if (!vendorId) throw createError(400, 'VENDOR_REQUIRED', 'vendorId query is required');
    successResponse(res, await pos.listHardwareIntegrations(vendorId, req.query.terminalId ? Number(req.query.terminalId) : undefined));
  } catch (e) { next(e); }
}

export async function hardwareGuidance(req: Request, res: Response, next: NextFunction) {
  try {
    const kind = String(req.params.kind);
    successResponse(res, { deviceKind: kind, ...hardwareTestGuidance(kind) });
  } catch (e) { next(e); }
}
