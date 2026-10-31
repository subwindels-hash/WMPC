import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantContext } from '../config/database.js';
import * as demo from '../services/retail/retailDemo.service.js';
import { reconcileRetailInventory } from '../services/retail/retailInventory.service.js';
import { retailUserContext, resolveRetailUserTenant, setPosTerminalStatus } from '../services/retail/retailStores.service.js';

function adminUser(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
  return req.user.userId;
}

/** Platform-wide POS overview across every vendor (actual DB rows). */
export async function platformOverview(req: Request, res: Response, next: NextFunction) {
  try {
    // Platform reads run under a SUPER tenant context: with FORCE RLS, a NULL
    // tenant GUC would silently hide every row (verified live 2026-10-31).
    const [stores, terminals, cashiers, posAgg, onlineAgg, openShifts, pendingReturns, demoBatches] =
      await withTenantContext(retailUserContext(null), async (dbtx) =>
        Promise.all([
          dbtx.retailStore.groupBy({ by: ['status'], _count: true }),
          dbtx.posTerminal.groupBy({ by: ['status'], _count: true }),
          dbtx.cashierProfile.groupBy({ by: ['status'], _count: true }),
          dbtx.posTransaction.aggregate({
            where: { status: { in: ['COMPLETED', 'SYNCED', 'PARTIALLY_REFUNDED', 'REFUNDED'] } },
            _sum: { total: true },
            _count: true,
          }),
          dbtx.order.aggregate({ where: { status: { in: ['PAID', 'DELIVERED', 'COMPLETED'] } }, _sum: { total_amount: true }, _count: true }),
          dbtx.posShift.count({ where: { status: 'OPEN' } }),
          dbtx.retailReturn.count({ where: { status: { in: ['REQUESTED', 'APPROVED'] } } }),
          dbtx.retailStore.groupBy({ by: ['demo_batch_id'], where: { is_demo: true, demo_batch_id: { not: null } }, _count: true }),
        ]),
      );
    successResponse(res, {
      stores: stores.map((s) => ({ status: s.status, count: s._count })),
      terminals: terminals.map((t) => ({ status: t.status, count: t._count })),
      cashiers: cashiers.map((c) => ({ status: c.status, count: c._count })),
      physicalSales: { transactions: posAgg._count, gross: Number(posAgg._sum.total ?? 0) },
      onlineSales: { orders: onlineAgg._count, gross: Number(onlineAgg._sum.total_amount ?? 0) },
      openShifts,
      pendingReturns,
      demoBatches: demoBatches.map((d) => ({ demoBatchId: d.demo_batch_id, stores: d._count })),
    });
  } catch (e) { next(e); }
}

export async function platformTerminals(req: Request, res: Response, next: NextFunction) {
  try {
    const terminals = await withTenantContext(retailUserContext(null), (dbtx) =>
      dbtx.posTerminal.findMany({
        include: {
          store: { select: { id: true, name: true, vendor_id: true } },
          branch: { select: { id: true, name: true, code: true } },
          _count: { select: { cashiers: true, shifts: true } },
        },
        orderBy: { updated_at: 'desc' },
        take: 300,
      }),
    );
    successResponse(res, terminals);
  } catch (e) { next(e); }
}

export async function suspendTerminal(req: Request, res: Response, next: NextFunction) {
  try {
    const { status } = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'REVOKED']) }).parse(req.body);
    const terminal = await withTenantContext(retailUserContext(null), (dbtx) =>
      dbtx.posTerminal.findUnique({ where: { id: Number(req.params.id) }, select: { store: { select: { vendor_id: true } } } }),
    );
    if (!terminal) throw createError(404, 'TERMINAL_NOT_FOUND', 'Terminal not found');
    successResponse(res, await setPosTerminalStatus(terminal.store.vendor_id, Number(req.params.id), status));
  } catch (e) { next(e); }
}

export async function platformTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : undefined;
    const limit = Math.min(Number(req.query.limit ?? 100), 500);
    const rows = await withTenantContext(retailUserContext(vendorId ? await resolveRetailUserTenant(vendorId) : null), (dbtx) =>
      dbtx.posTransaction.findMany({
        where: { ...(vendorId ? { store: { vendor_id: vendorId } } : {}) },
        include: {
          store: { select: { id: true, name: true, vendor_id: true } },
          branch: { select: { id: true, name: true } },
          terminal: { select: { id: true, code: true } },
          cashier: { select: { id: true, name: true } },
          payments: true,
        },
        orderBy: { created_at: 'desc' },
        take: limit,
      }),
    );
    successResponse(res, rows);
  } catch (e) { next(e); }
}

export async function platformRefunds(req: Request, res: Response, next: NextFunction) {
  try {
    const rows = await withTenantContext(retailUserContext(null), (dbtx) =>
      dbtx.retailRefund.findMany({
        include: {
          return_request: { include: { items: true } },
          transaction: { select: { id: true, transaction_number: true } },
        },
        orderBy: { created_at: 'desc' },
        take: 200,
      }),
    );
    successResponse(res, rows);
  } catch (e) { next(e); }
}

export async function platformAuditMovements(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : undefined;
    const tenantId = vendorId ? await resolveRetailUserTenant(vendorId) : null;
    // LocationInventoryMovement has no modeled product relation — hydrate inside.
    const { hydrateLocationProducts } = await import('../services/retail/retailInventory.service.js');
    const rows = await withTenantContext(retailUserContext(tenantId), async (dbtx) => {
      const movements = await dbtx.locationInventoryMovement.findMany({
        where: vendorId ? { branch: { store: { vendor_id: vendorId } } } : {},
        include: {
          branch: { select: { id: true, name: true, store: { select: { name: true, vendor_id: true } } } },
        },
        orderBy: { created_at: 'desc' },
        take: Math.min(Number(req.query.limit ?? 200), 500),
      });
      return hydrateLocationProducts(dbtx, movements);
    });
    successResponse(res, rows);
  } catch (e) { next(e); }
}

export async function runReconciliation(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await reconcileRetailInventory());
  } catch (e) { next(e); }
}

export async function purgeDemo(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ demoBatchId: z.string().min(4).max(120).optional(), all: z.boolean().optional() }).parse(req.body);
    // Explicit, audited action — Super Admin only (route-enforced).
    void adminUser(req);
    successResponse(res, await demo.purgeDemoData(parsed));
  } catch (e) { next(e); }
}

export async function listDemos(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await demo.listDemoBatches()); } catch (e) { next(e); }
}
