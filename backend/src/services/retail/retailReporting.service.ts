// ============================================================
// WMPC Unified retail analytics — online + physical POS in one
// reporting layer, computed from the actual transaction tables.
// Profit uses cost_price (never selling price alone).
// ============================================================

import { OrderStatus, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext } from '../../config/database.js';
import { locationAvailable } from './retailTypes.js';
import { hydrateLocationProducts } from './retailInventory.service.js';
import { retailUserContext, resolveRetailUserTenant } from './retailStores.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface RetailSalesQuery {
  vendorId: number;
  from?: Date;
  to?: Date;
  branchId?: number;
  terminalId?: number;
  cashierId?: number;
  channel?: 'ALL' | 'POS' | 'ONLINE';
}

function rangeWhere(from?: Date, to?: Date) {
  return {
    ...(from || to
      ? { created_at: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } }
      : {}),
  };
}

export async function retailSalesOverview(q: RetailSalesQuery) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(q.vendorId)), async (dbtx) => {
    const posWhere = {
      store: { vendor_id: q.vendorId },
      status: { in: ['COMPLETED', 'SYNCED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'OFFLINE_PENDING'] },
      ...rangeWhere(q.from, q.to),
      ...(q.branchId ? { branch_id: q.branchId } : {}),
      ...(q.terminalId ? { terminal_id: q.terminalId } : {}),
      ...(q.cashierId ? { cashier_id: q.cashierId } : {}),
    };
    const orderWhere = {
      vendor_id: q.vendorId,
      status: { in: [OrderStatus.PAID, OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      ...rangeWhere(q.from, q.to),
    };

    const [posAgg, onlineAgg, refundsAgg, paymentRows, posByBranch, posByCashier, posByTerminal] = await Promise.all([
      dbtx.posTransaction.aggregate({
        where: posWhere,
        _sum: { total: true, tax_total: true, discount_total: true, subtotal: true },
        _count: true,
      }),
      dbtx.order.aggregate({ where: orderWhere, _sum: { total_amount: true, tax_amount: true, discount_amount: true, subtotal: true }, _count: true }),
      dbtx.retailRefund.aggregate({ where: { vendor_id: q.vendorId, status: 'CONFIRMED', ...rangeWhere(q.from, q.to) }, _sum: { amount: true }, _count: true }),
      dbtx.posPayment.groupBy({ by: ['method'], where: { transaction: { store: { vendor_id: q.vendorId }, ...rangeWhere(q.from, q.to), status: { in: ['COMPLETED', 'SYNCED'] } } }, _sum: { amount: true } }),
      dbtx.posTransaction.groupBy({ by: ['branch_id'], where: posWhere, _sum: { total: true }, _count: true }),
      dbtx.posTransaction.groupBy({ by: ['cashier_id'], where: posWhere, _sum: { total: true }, _count: true }),
      dbtx.posTransaction.groupBy({ by: ['terminal_id'], where: posWhere, _sum: { total: true }, _count: true }),
    ]);

    const posGross = Number(posAgg._sum.total ?? 0);
    const onlineGross = Number(onlineAgg._sum?.total_amount ?? 0);
    const refunds = Number(refundsAgg._sum.amount ?? 0);
    const taxes = Number(posAgg._sum.tax_total ?? 0) + Number(onlineAgg._sum?.tax_amount ?? 0);
    const discounts = Number(posAgg._sum.discount_total ?? 0) + Number(onlineAgg._sum?.discount_amount ?? 0);

    return {
      channel: q.channel ?? 'ALL',
      pos: {
        transactions: posAgg._count,
        gross: posGross,
        tax: Number(posAgg._sum.tax_total ?? 0),
        discounts: Number(posAgg._sum.discount_total ?? 0),
      },
      online: {
        orders: onlineAgg._count,
        gross: onlineGross,
        tax: Number(onlineAgg._sum?.tax_amount ?? 0),
        discounts: Number(onlineAgg._sum?.discount_amount ?? 0),
      },
      combined: {
        gross: posGross + onlineGross,
        net: posGross + onlineGross - refunds,
        refunds,
        taxes,
        discounts,
      },
      paymentMix: paymentRows.map((p) => ({ method: p.method, amount: Number(p._sum.amount ?? 0) })),
      byBranch: posByBranch.map((b) => ({ branchId: b.branch_id, gross: Number(b._sum.total ?? 0), transactions: b._count })),
      byCashier: posByCashier.map((c) => ({ cashierId: c.cashier_id, gross: Number(c._sum.total ?? 0), transactions: c._count })),
      byTerminal: posByTerminal.map((t) => ({ terminalId: t.terminal_id, gross: Number(t._sum.total ?? 0), transactions: t._count })),
    };
  });
}

export async function retailProductPerformance(q: RetailSalesQuery & { limit?: number }) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(q.vendorId)), async (dbtx) => {
    const posItems = await dbtx.posTransactionItem.findMany({
      where: {
        transaction: {
          store: { vendor_id: q.vendorId },
          status: { in: ['COMPLETED', 'SYNCED', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
          ...rangeWhere(q.from, q.to),
          ...(q.branchId ? { branch_id: q.branchId } : {}),
        },
      },
      select: { product_id: true, product_name: true, quantity: true, total: true, returned_quantity: true },
    });
    const orderItems = await dbtx.orderItem.findMany({
      where: {
        order: { vendor_id: q.vendorId, status: { in: ['PAID', 'DELIVERED', 'COMPLETED'] }, ...rangeWhere(q.from, q.to) },
      },
      select: { product_id: true, product_name: true, quantity: true, total_price: true },
    });
    const byProduct = new Map<number, { productId: number; name: string; posQty: number; posRevenue: number; onlineQty: number; onlineRevenue: number; returnedQty: number }>();
    for (const i of posItems) {
      const row = byProduct.get(i.product_id) ?? { productId: i.product_id, name: i.product_name, posQty: 0, posRevenue: 0, onlineQty: 0, onlineRevenue: 0, returnedQty: 0 };
      row.posQty += i.quantity;
      row.posRevenue += Number(i.total);
      row.returnedQty += i.returned_quantity;
      byProduct.set(i.product_id, row);
    }
    for (const i of orderItems) {
      const row = byProduct.get(i.product_id) ?? { productId: i.product_id, name: i.product_name, posQty: 0, posRevenue: 0, onlineQty: 0, onlineRevenue: 0, returnedQty: 0 };
      row.onlineQty += i.quantity;
      row.onlineRevenue += Number(i.total_price);
      byProduct.set(i.product_id, row);
    }
    const products = await dbtx.product.findMany({
      where: { vendor_id: q.vendorId, id: { in: [...byProduct.keys()] } },
      select: { id: true, cost_price: true },
    });
    const costById = new Map(products.map((p) => [p.id, p.cost_price === null ? null : Number(p.cost_price)]));
    const rows = [...byProduct.values()].map((r) => {
      const cost = costById.get(r.productId) ?? null;
      const qty = r.posQty + r.onlineQty;
      const revenue = r.posRevenue + r.onlineRevenue;
      // Gross profit ONLY where reliable cost data exists.
      const grossProfit = cost === null ? null : revenue - cost * qty;
      return { ...r, totalQty: qty, totalRevenue: revenue, unitCost: cost, grossProfit };
    });
    rows.sort((a, b) => b.totalRevenue - a.totalRevenue);
    return rows.slice(0, q.limit ?? 100);
  });
}

export async function retailInventoryValuation(vendorId: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const balances = await dbtx.locationInventory.findMany({
      where: { branch: { store: { vendor_id: vendorId } } },
      include: {
        branch: { select: { id: true, name: true, code: true } },
      },
    });
    const withProducts = await hydrateLocationProducts(dbtx, balances);
    let totalValue = 0;
    let unknownCostCount = 0;
    const byBranch = new Map<number, { branchId: number; name: string; value: number; units: number }>();
    for (const b of withProducts) {
      const avail = locationAvailable(b.on_hand, b.reserved, b.damaged);
      const cost = b.cost_price !== null ? Number(b.cost_price) : b.product?.cost_price !== null && b.product?.cost_price !== undefined ? Number(b.product.cost_price) : null;
      if (cost === null) {
        if (avail > 0) unknownCostCount += 1;
        continue;
      }
      const value = avail * cost;
      totalValue += value;
      const row = byBranch.get(b.branch_id) ?? { branchId: b.branch_id, name: b.branch.name, value: 0, units: 0 };
      row.value += value;
      row.units += avail;
      byBranch.set(b.branch_id, row);
    }
    return {
      totalValue: Math.round(totalValue * 100) / 100,
      currency: 'NGN',
      lines: balances.length,
      productsMissingCost: unknownCostCount,
      byBranch: [...byBranch.values()].map((r) => ({ ...r, value: Math.round(r.value * 100) / 100 })),
    };
  });
}

export async function retailDiscrepancies(vendorId: number, limit = 50) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const movements = await dbtx.locationInventoryMovement.findMany({
      where: {
        branch: { store: { vendor_id: vendorId } },
        OR: [{ movement_type: 'CORRECTION' }, { reason: { contains: 'reconciliation' } }, { reason: { contains: 'drift' } }],
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(limit, 200),
    });
    return hydrateLocationProducts(dbtx, movements);
  });
}
