import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as stores from '../services/retail/retailStores.service.js';
import * as suppliers from '../services/retail/retailSuppliers.service.js';
import * as transfers from '../services/retail/retailTransfers.service.js';
import * as reporting from '../services/retail/retailReporting.service.js';
import * as inventory from '../services/retail/retailInventory.service.js';
import * as demo from '../services/retail/retailDemo.service.js';

function vendorId(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
  return req.user.userId;
}

const storeSchema = z.object({
  name: z.string().min(1).max(160),
  code: z.string().min(2).max(40),
  logoUrl: z.string().url().optional(),
  coverImageUrl: z.string().url().optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().max(40).optional(),
  country: z.string().length(2).optional(),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  address: z.string().max(400).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  operatingHours: z.record(z.string(), z.unknown()).optional(),
  allowPickup: z.boolean().optional(),
  allowDelivery: z.boolean().optional(),
});

const branchSchema = z.object({
  storeId: z.number().int(),
  name: z.string().min(1).max(160),
  code: z.string().min(2).max(40),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().max(40).optional(),
  country: z.string().length(2).optional(),
  state: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  address: z.string().max(400).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  operatingHours: z.record(z.string(), z.unknown()).optional(),
  onlineFulfilment: z.boolean().optional(),
  pickupEnabled: z.boolean().optional(),
  stockroom: z.boolean().optional(),
});

const terminalSchema = z.object({
  storeId: z.number().int(),
  branchId: z.number().int(),
  name: z.string().min(1).max(120),
  code: z.string().min(2).max(40),
  enableOffline: z.boolean().optional(),
  offlineCreditLimit: z.number().int().min(0).max(10000).optional(),
  appVersion: z.string().max(40).optional(),
});

const cashierSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1).max(80),
  lastName: z.string().min(1).max(80),
  password: z.string().min(8).max(200),
  phone: z.string().max(40).optional(),
  storeId: z.number().int(),
  branchId: z.number().int(),
  terminalId: z.number().int().optional(),
  name: z.string().max(120).optional(),
  permissionLevel: z.enum(['CASHIER', 'SUPERVISOR', 'MANAGER']).optional(),
  pin: z.string().min(4).max(12).optional(),
});

const stockSchema = z.object({
  branchId: z.number().int(),
  productId: z.number().int(),
  onHand: z.number().int().min(0).max(1_000_000),
  costPrice: z.number().min(0).optional(),
  reason: z.string().max(300).optional(),
});

const supplierSchema = z.object({
  name: z.string().min(1).max(160),
  code: z.string().min(2).max(40).optional(),
  contactName: z.string().max(120).optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().max(40).optional(),
  address: z.string().max(400).optional(),
  country: z.string().length(2).optional(),
  paymentTerms: z.string().max(40).optional(),
  notes: z.string().max(1000).optional(),
});

const poSchema = z.object({
  supplierId: z.number().int(),
  branchId: z.number().int(),
  notes: z.string().max(1000).optional(),
  expectedAt: z.coerce.date().optional(),
  taxTotal: z.number().min(0).optional(),
  items: z
    .array(z.object({ productId: z.number().int(), quantity: z.number().int().min(1).max(1_000_000), unitCost: z.number().min(0) }))
    .min(1),
});

const receiveSchema = z.object({
  receipts: z.array(z.object({ productId: z.number().int(), quantity: z.number().int().min(0), unitCost: z.number().min(0).optional() })).min(1),
  note: z.string().max(300).optional(),
});

const transferSchema = z.object({
  fromBranchId: z.number().int(),
  toBranchId: z.number().int(),
  notes: z.string().max(500).optional(),
  items: z.array(z.object({ productId: z.number().int(), quantity: z.number().int().min(1).max(1_000_000) })).min(1),
});

const transferActionSchema = z.object({
  action: z.enum(['APPROVE', 'DISPATCH', 'RECEIVE', 'CANCEL']),
  receipts: z.array(z.object({ productId: z.number().int(), quantity: z.number().int().min(0) })).optional(),
  notes: z.string().max(500).optional(),
});

function dateParam(v: unknown): Date | undefined {
  if (typeof v !== 'string' || !v) return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

// ---------------- Stores ----------------
export async function createStore(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.createRetailStore(vendorId(req), storeSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}
export async function listStores(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await stores.listRetailStores(vendorId(req))); } catch (e) { next(e); }
}
export async function updateStore(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.updateRetailStore(vendorId(req), Number(req.params.id), storeSchema.partial().extend({ status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(), posEnabled: z.boolean().optional() }).parse(req.body)));
  } catch (e) { next(e); }
}
export async function createBranch(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await stores.createRetailBranch(vendorId(req), branchSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listBranches(req: Request, res: Response, next: NextFunction) {
  try {
    const storeId = req.query.storeId ? Number(req.query.storeId) : undefined;
    successResponse(res, await stores.listRetailBranches(vendorId(req), storeId));
  } catch (e) { next(e); }
}
export async function updateBranch(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.updateRetailBranch(vendorId(req), Number(req.params.id), branchSchema.partial().omit({ storeId: true, code: true }).extend({ status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional() }).parse(req.body)));
  } catch (e) { next(e); }
}

// ---------------- Terminals ----------------
export async function registerTerminal(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await stores.registerPosTerminal(vendorId(req), terminalSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listTerminals(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.listPosTerminals(vendorId(req), {
      storeId: req.query.storeId ? Number(req.query.storeId) : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
    }));
  } catch (e) { next(e); }
}
export async function setTerminalStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']) }).parse(req.body);
    successResponse(res, await stores.setPosTerminalStatus(vendorId(req), Number(req.params.id), status));
  } catch (e) { next(e); }
}

// ---------------- Cashiers ----------------
export async function createCashier(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await stores.createCashier(vendorId(req), cashierSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listCashiers(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.listCashiers(vendorId(req), {
      storeId: req.query.storeId ? Number(req.query.storeId) : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
    }));
  } catch (e) { next(e); }
}
export async function setCashierStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']) }).parse(req.body);
    successResponse(res, await stores.setCashierStatus(vendorId(req), Number(req.params.id), status));
  } catch (e) { next(e); }
}

// ---------------- Inventory ----------------
export async function setStock(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = stockSchema.parse(req.body);
    successResponse(res, await stores.setBranchStock({ ...parsed, vendorId: vendorId(req), actorUserId: vendorId(req) }));
  } catch (e) { next(e); }
}
export async function listInventory(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.listBranchInventory(vendorId(req), {
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      productId: req.query.productId ? Number(req.query.productId) : undefined,
      lowStock: req.query.lowStock === 'true',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    }));
  } catch (e) { next(e); }
}
export async function listMovements(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await stores.listInventoryMovements(vendorId(req), {
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      productId: req.query.productId ? Number(req.query.productId) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}
export async function availability(req: Request, res: Response, next: NextFunction) {
  try {
    const productIds = typeof req.query.productIds === 'string' ? req.query.productIds.split(',').map(Number).filter(Boolean) : undefined;
    successResponse(res, await inventory.readAvailabilityForVendor(vendorId(req), {
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      productIds,
    }));
  } catch (e) { next(e); }
}

// ---------------- Suppliers & POs ----------------
export async function createSupplier(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await suppliers.createSupplier(vendorId(req), supplierSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listSuppliers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await suppliers.listSuppliers(vendorId(req))); } catch (e) { next(e); }
}
export async function updateSupplier(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await suppliers.updateSupplier(vendorId(req), Number(req.params.id), req.body)); } catch (e) { next(e); }
}
export async function createPo(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await suppliers.createPurchaseOrder(vendorId(req), poSchema.parse(req.body)), 201); } catch (e) { next(e); }
}
export async function listPos(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await suppliers.listPurchaseOrders(vendorId(req), {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      supplierId: req.query.supplierId ? Number(req.query.supplierId) : undefined,
    }));
  } catch (e) { next(e); }
}
export async function advancePo(req: Request, res: Response, next: NextFunction) {
  try {
    const { action } = z.object({ action: z.enum(['SUBMIT', 'APPROVE', 'CANCEL']) }).parse(req.body);
    successResponse(res, await suppliers.advancePurchaseOrder(vendorId(req), Number(req.params.id), action));
  } catch (e) { next(e); }
}
export async function receivePo(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await suppliers.receivePurchaseOrder(vendorId(req), Number(req.params.id), { ...receiveSchema.parse(req.body), actorUserId: vendorId(req) }));
  } catch (e) { next(e); }
}
export async function listReceipts(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await suppliers.listGoodsReceipts(vendorId(req), req.query.poId ? Number(req.query.poId) : undefined));
  } catch (e) { next(e); }
}
export async function supplierReturn(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ branchId: z.number().int(), productId: z.number().int(), quantity: z.number().int().min(1), reason: z.string().min(1).max(300) }).parse(req.body);
    successResponse(res, await suppliers.supplierReturn({ ...parsed, vendorId: vendorId(req), actorUserId: vendorId(req) }), 201);
  } catch (e) { next(e); }
}

// ---------------- Transfers ----------------
export async function createTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await transfers.createStockTransfer(vendorId(req), { ...transferSchema.parse(req.body), initiatedBy: vendorId(req) }), 201);
  } catch (e) { next(e); }
}
export async function listTransfers(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await transfers.listStockTransfers(vendorId(req), {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
    }));
  } catch (e) { next(e); }
}
export async function advanceTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = transferActionSchema.parse(req.body);
    const { action, ...rest } = parsed;
    successResponse(res, await transfers.advanceStockTransfer(vendorId(req), Number(req.params.id), action, { ...rest, actorUserId: vendorId(req) }));
  } catch (e) { next(e); }
}

// ---------------- POS transactions (vendor view) ----------------
export async function listTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const { listPosTransactions } = await import('../services/retail/retailPos.service.js');
    successResponse(res, await listPosTransactions(vendorId(req), {
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      terminalId: req.query.terminalId ? Number(req.query.terminalId) : undefined,
      cashierId: req.query.cashierId ? Number(req.query.cashierId) : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      from: req.query.from ? new Date(String(req.query.from)) : undefined,
      to: req.query.to ? new Date(String(req.query.to)) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}

// ---------------- Returns (vendor view) ----------------
export async function listReturns(req: Request, res: Response, next: NextFunction) {
  try {
    const { retailUserContext, resolveRetailUserTenant } = await import('../services/retail/retailStores.service.js');
    const { withTenantContext } = await import('../config/database.js');
    const rows = await withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId(req))), async (dbtx) =>
      dbtx.retailReturn.findMany({
        where: { vendor_id: vendorId(req) },
        include: { items: true, refunds: true, transaction: { select: { id: true, transaction_number: true } } },
        orderBy: { created_at: 'desc' },
        take: 200,
      }),
    );
    successResponse(res, rows);
  } catch (e) { next(e); }
}

// ---------------- Reporting ----------------
export async function salesOverview(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await reporting.retailSalesOverview({
      vendorId: vendorId(req),
      from: dateParam(req.query.from),
      to: dateParam(req.query.to),
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      terminalId: req.query.terminalId ? Number(req.query.terminalId) : undefined,
      cashierId: req.query.cashierId ? Number(req.query.cashierId) : undefined,
      channel: (req.query.channel as 'ALL' | 'POS' | 'ONLINE' | undefined) ?? 'ALL',
    }));
  } catch (e) { next(e); }
}
export async function productPerformance(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await reporting.retailProductPerformance({
      vendorId: vendorId(req),
      from: dateParam(req.query.from),
      to: dateParam(req.query.to),
      branchId: req.query.branchId ? Number(req.query.branchId) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}
export async function inventoryValuation(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await reporting.retailInventoryValuation(vendorId(req))); } catch (e) { next(e); }
}
export async function discrepancies(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await reporting.retailDiscrepancies(vendorId(req))); } catch (e) { next(e); }
}

// ---------------- Demo ----------------
export async function seedDemo(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await demo.seedDemoSupermarket(vendorId(req)), 201); } catch (e) { next(e); }
}
