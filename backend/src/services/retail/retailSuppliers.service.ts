// ============================================================
// WMPC Retail Suppliers & Purchase Orders — vendor-owned supermarket
// restocking: suppliers → PO → partial receiving → branch stock.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { appendRealtimeEvent } from '../realtimeEvent.service.js';
import { newPoNumber } from './retailTypes.js';
import { creditBranchStock, retailServiceContext } from './retailInventory.service.js';
import { retailUserContext, resolveRetailUserTenant } from './retailStores.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export async function createSupplier(
  vendorId: number,
  input: { name: string; code?: string; contactName?: string; contactEmail?: string; contactPhone?: string; address?: string; country?: string; paymentTerms?: string; notes?: string },
) {
  return withTenantContext(getServiceContext('retail.suppliers'), async (dbtx) => {
    const code = (input.code ?? `SUP-${Date.now().toString(36).toUpperCase()}`).trim().toUpperCase();
    const existing = await dbtx.retailSupplier.findFirst({ where: { vendor_id: vendorId, code } });
    if (existing) throw createError(409, 'SUPPLIER_CODE_EXISTS', `Supplier code ${code} already exists`);
    return dbtx.retailSupplier.create({
      data: withTenantId({
        vendor_id: vendorId,
        name: input.name,
        code,
        contact_name: input.contactName ?? null,
        contact_email: input.contactEmail ?? null,
        contact_phone: input.contactPhone ?? null,
        address: input.address ?? null,
        country: (input.country ?? 'NG').toUpperCase(),
        payment_terms: input.paymentTerms ?? 'NET_30',
        notes: input.notes ?? null,
        created_by: vendorId,
      }),
    });
  });
}

export async function listSuppliers(vendorId: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.retailSupplier.findMany({
      where: { vendor_id: vendorId },
      include: { _count: { select: { purchase_orders: true } } },
      orderBy: { name: 'asc' },
    });
  });
}

export async function updateSupplier(vendorId: number, supplierId: number, input: Partial<{ name: string; contactName: string; contactEmail: string; contactPhone: string; address: string; paymentTerms: string; notes: string; status: string }>) {
  return withTenantContext(getServiceContext('retail.suppliers'), async (dbtx) => {
    const supplier = await dbtx.retailSupplier.findFirst({ where: { id: supplierId, vendor_id: vendorId } });
    if (!supplier) throw createError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found');
    return dbtx.retailSupplier.update({
      where: { id: supplierId },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.contactName !== undefined ? { contact_name: input.contactName } : {}),
        ...(input.contactEmail !== undefined ? { contact_email: input.contactEmail } : {}),
        ...(input.contactPhone !== undefined ? { contact_phone: input.contactPhone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.paymentTerms ? { payment_terms: input.paymentTerms } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
    });
  });
}

export async function createPurchaseOrder(
  vendorId: number,
  input: {
    supplierId: number;
    branchId: number;
    notes?: string;
    expectedAt?: Date;
    taxTotal?: number;
    items: Array<{ productId: number; quantity: number; unitCost: number }>;
  },
) {
  return withTenantContext(getServiceContext('retail.suppliers'), async (dbtx) => {
    const supplier = await dbtx.retailSupplier.findFirst({ where: { id: input.supplierId, vendor_id: vendorId, status: 'ACTIVE' } });
    if (!supplier) throw createError(404, 'SUPPLIER_NOT_FOUND', 'Supplier not found or inactive');
    const branch = await dbtx.retailBranch.findFirst({ where: { id: input.branchId, store: { vendor_id: vendorId } } });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Receiving branch not found');
    if (!input.items.length) throw createError(400, 'EMPTY_PO', 'Purchase order needs at least one line');

    const items = [];
    let subtotal = 0;
    for (const item of input.items) {
      if (item.quantity <= 0 || item.unitCost < 0) throw createError(400, 'INVALID_PO_LINE', 'Quantity must be positive and cost non-negative');
      const product = await dbtx.product.findFirst({ where: { id: item.productId, vendor_id: vendorId }, select: { id: true, name: true } });
      if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', `Product #${item.productId} not found for this vendor`);
      const total = Math.round(item.quantity * item.unitCost * 100) / 100;
      subtotal += total;
      items.push({
        product_id: item.productId,
        product_name: product.name,
        quantity_ordered: item.quantity,
        unit_cost: item.unitCost,
        total,
      });
    }
    const subtotalR = Math.round(subtotal * 100) / 100;
    const taxTotal = Math.round((input.taxTotal ?? 0) * 100) / 100;
    const po = await dbtx.retailPurchaseOrder.create({
      data: withTenantId({
        po_number: newPoNumber(),
        vendor_id: vendorId,
        supplier_id: input.supplierId,
        branch_id: input.branchId,
        status: 'DRAFT',
        subtotal: subtotalR,
        tax_total: taxTotal,
        total: subtotalR + taxTotal,
        notes: input.notes ?? null,
        expected_at: input.expectedAt ?? null,
        created_by: vendorId,
        items: { create: items.map((i) => withTenantId(i)) },
      }),
      include: { items: true },
    });
    return po;
  });
}

export async function listPurchaseOrders(vendorId: number, opts: { status?: string; supplierId?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.retailPurchaseOrder.findMany({
      where: {
        vendor_id: vendorId,
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.supplierId ? { supplier_id: opts.supplierId } : {}),
      },
      include: {
        items: true,
        supplier: { select: { id: true, name: true, code: true } },
        branch: { select: { id: true, name: true, code: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
  });
}

export async function advancePurchaseOrder(vendorId: number, poId: number, action: 'SUBMIT' | 'APPROVE' | 'CANCEL') {
  return withTenantContext(getServiceContext('retail.suppliers'), async (dbtx) => {
    const po = await dbtx.retailPurchaseOrder.findFirst({ where: { id: poId, vendor_id: vendorId }, include: { items: true } });
    if (!po) throw createError(404, 'PO_NOT_FOUND', 'Purchase order not found');
    const transitions: Record<string, string[]> = { SUBMIT: ['DRAFT'], APPROVE: ['SUBMITTED'], CANCEL: ['DRAFT', 'SUBMITTED'] };
    if (!transitions[action].includes(po.status)) {
      throw createError(409, 'INVALID_PO_STATE', `Cannot ${action} a purchase order in status ${po.status}`);
    }
    const data =
      action === 'SUBMIT'
        ? { status: 'SUBMITTED', submitted_at: new Date() }
        : action === 'APPROVE'
          ? { status: 'APPROVED', approved_at: new Date() }
          : { status: 'CANCELLED', cancelled_at: new Date() };
    return dbtx.retailPurchaseOrder.update({ where: { id: poId }, data: data as never, include: { items: true } });
  });
}

/**
 * Receive goods against an APPROVED PO. Partial deliveries supported:
 * each line records quantity_received (cumulative). Full receipt moves the
 * PO to RECEIVED; partial to PARTIALLY_RECEIVED. Inventory credited at the
 * destination branch with a PURCHASE_RECEIVED movement + aggregate sync.
 */
export async function receivePurchaseOrder(
  vendorId: number,
  poId: number,
  input: {
    actorUserId: number;
    receipts: Array<{ productId: number; quantity: number; unitCost?: number }>;
    note?: string;
  },
) {
  return withTenantContext(getServiceContext('retail.suppliers'), async (dbtx) => {
    const po = await dbtx.retailPurchaseOrder.findFirst({
      where: { id: poId, vendor_id: vendorId },
      include: { items: true, branch: true },
    });
    if (!po) throw createError(404, 'PO_NOT_FOUND', 'Purchase order not found');
    if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
      throw createError(409, 'INVALID_PO_STATE', `PO must be APPROVED before receiving (is ${po.status})`);
    }

    const result = await (async (txRaw) => {
      const tx = txRaw as unknown as PrismaClient;
      let anyShortage = false;
      for (const receipt of input.receipts) {
        if (receipt.quantity <= 0) continue;
        const line = po.items.find((i) => i.product_id === receipt.productId);
        if (!line) throw createError(409, 'LINE_NOT_ON_PO', `Product #${receipt.productId} is not on this PO`);
        const already = line.quantity_received;
        const wouldBe = already + receipt.quantity;
        if (wouldBe > line.quantity_ordered) {
          anyShortage = true; // discrepancy — record but allow (over-receipt flagged)
        }
        await tx.retailPurchaseOrderItem.update({
          where: { id: line.id },
          data: {
            quantity_received: wouldBe,
            ...(receipt.unitCost !== undefined ? { unit_cost: receipt.unitCost } : {}),
            ...(receipt.quantity > 0 && receipt.unitCost !== undefined
              ? { total: Math.round(wouldBe * receipt.unitCost * 100) / 100 }
              : {}),
          },
        });
        await creditBranchStock(tx, {
          branchId: po.branch_id,
          productId: receipt.productId,
          quantity: receipt.quantity,
          movementType: 'PURCHASE_RECEIVED',
          referenceType: 'purchase_order',
          referenceId: po.id,
          actorUserId: input.actorUserId,
          reason: `Goods received against ${po.po_number}${input.note ? ` — ${input.note}` : ''}`,
        });
        if (receipt.unitCost !== undefined && receipt.unitCost !== null) {
          await tx.locationInventory.updateMany({
            where: { branch_id: po.branch_id, product_id: receipt.productId },
            data: { cost_price: receipt.unitCost },
          });
          // Keep the central cost basis in sync so profit reporting is reliable.
          await tx.product.updateMany({
            where: { id: receipt.productId },
            data: { cost_price: receipt.unitCost },
          });
        }
      }
      const refreshed = await tx.retailPurchaseOrderItem.findMany({ where: { purchase_order_id: po.id } });
      const allDone = refreshed.every((i) => i.quantity_received >= i.quantity_ordered);
      const anyReceived = refreshed.some((i) => i.quantity_received > 0);
      const nextStatus = allDone ? 'RECEIVED' : anyReceived ? 'PARTIALLY_RECEIVED' : po.status;
      const updated = await tx.retailPurchaseOrder.update({
        where: { id: po.id },
        data: {
          status: nextStatus,
          ...(allDone ? { received_at: new Date() } : {}),
        },
        include: { items: true },
      });
      await appendRealtimeEvent(tx as never, {
        eventType: 'inventory.stock_received',
        entityType: 'purchase_order',
        entityId: po.id,
        tenantAudience: true,
        roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'VENDOR'],
        payload: { poNumber: po.po_number, status: nextStatus, branchId: po.branch_id, version: new Date().toISOString() },
      });
      return { po: updated, anyShortage, fullyReceived: allDone };
    })(dbtx);
    return result;
  });
}

export async function listGoodsReceipts(vendorId: number, poId?: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const rows = await dbtx.locationInventoryMovement.findMany({
      where: {
        movement_type: 'PURCHASE_RECEIVED',
        ...(poId ? { reference_type: 'purchase_order', reference_id: poId } : {}),
        branch: { store: { vendor_id: vendorId } },
      },
      include: {
        branch: { select: { id: true, name: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    // Hydrate product summaries manually: LocationInventoryMovement stores
    // product_id as a scalar without a modeled Prisma relation, so `include`
    // cannot join it (verified live 2026-10-31).
    const productIds = [...new Set(rows.map((r) => r.product_id))];
    const products = productIds.length
      ? await dbtx.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, sku: true } })
      : [];
    const byId = new Map(products.map((p) => [p.id, p]));
    return rows.map((r) => ({ ...r, product: byId.get(r.product_id) ?? null }));
  });
}

/** Supplier return: send stock back to the supplier, reduce branch stock. */
export async function supplierReturn(input: {
  vendorId: number;
  branchId: number;
  productId: number;
  quantity: number;
  reason: string;
  actorUserId: number;
}) {
  return withTenantContext(getServiceContext('retail.suppliers'), async (dbtx) => {
    const branch = await dbtx.retailBranch.findFirst({ where: { id: input.branchId, store: { vendor_id: input.vendorId } } });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
    if (input.quantity <= 0) throw createError(400, 'INVALID_QUANTITY', 'Quantity must be positive');
    const { applyLocationMovement, syncAggregateStock } = await import('./retailInventory.service.js');
    const result = await applyLocationMovement(dbtx, {
      branchId: input.branchId,
      productId: input.productId,
      movementType: 'SUPPLIER_RETURN',
      field: 'on_hand',
      delta: -input.quantity,
      referenceType: 'supplier_return',
      actorUserId: input.actorUserId,
      reason: input.reason,
    });
    await syncAggregateStock(dbtx, [input.productId]);
    return result;
  });
}
