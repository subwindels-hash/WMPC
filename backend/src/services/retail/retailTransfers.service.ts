// ============================================================
// WMPC Branch stock transfers — dispatch/receive between branches
// with approval, audit trail and inventory movements on both sides.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { newTransferNumber } from './retailTypes.js';
import { applyLocationMovement, creditBranchStock, syncAggregateStock } from './retailInventory.service.js';
import { retailUserContext, resolveRetailUserTenant } from './retailStores.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export async function createStockTransfer(
  vendorId: number,
  input: {
    fromBranchId: number;
    toBranchId: number;
    initiatedBy: number;
    notes?: string;
    items: Array<{ productId: number; quantity: number }>;
  },
) {
  return withTenantContext(getServiceContext('retail.transfers'), async (dbtx) => {
    if (input.fromBranchId === input.toBranchId) {
      throw createError(400, 'SAME_BRANCH', 'Source and destination branches must differ');
    }
    const from = await dbtx.retailBranch.findFirst({ where: { id: input.fromBranchId, store: { vendor_id: vendorId } } });
    const to = await dbtx.retailBranch.findFirst({ where: { id: input.toBranchId, store: { vendor_id: vendorId } } });
    if (!from || !to) throw createError(404, 'BRANCH_NOT_FOUND', 'Source or destination branch not found for this vendor');
    if (!input.items.length) throw createError(400, 'EMPTY_TRANSFER', 'Transfer needs at least one line');

    const items = [];
    for (const item of input.items) {
      if (item.quantity <= 0) throw createError(400, 'INVALID_QUANTITY', 'Transfer quantity must be positive');
      const product = await dbtx.product.findFirst({ where: { id: item.productId, vendor_id: vendorId }, select: { id: true, name: true } });
      if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', `Product #${item.productId} not found for this vendor`);
      items.push({ product_id: item.productId, product_name: product.name, quantity: item.quantity });
    }
    return dbtx.stockTransfer.create({
      data: withTenantId({
        transfer_number: newTransferNumber(),
        vendor_id: vendorId,
        from_branch_id: input.fromBranchId,
        to_branch_id: input.toBranchId,
        status: 'PENDING',
        initiated_by: input.initiatedBy,
        notes: input.notes ?? null,
        items: { create: items.map((i) => withTenantId(i)) },
      }),
      include: { items: true, from_branch: { select: { id: true, name: true } }, to_branch: { select: { id: true, name: true } } },
    });
  });
}

export async function listStockTransfers(vendorId: number, opts: { status?: string; branchId?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.stockTransfer.findMany({
      where: {
        vendor_id: vendorId,
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.branchId ? { OR: [{ from_branch_id: opts.branchId }, { to_branch_id: opts.branchId }] } : {}),
      },
      include: {
        items: true,
        from_branch: { select: { id: true, name: true, code: true } },
        to_branch: { select: { id: true, name: true, code: true } },
      },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
  });
}

/**
 * Lifecycle: PENDING → APPROVED → IN_TRANSIT (dispatch deducts source
 * stock) → RECEIVED (destination credit). Partial receive supported.
 */
export async function advanceStockTransfer(
  vendorId: number,
  transferId: number,
  action: 'APPROVE' | 'DISPATCH' | 'RECEIVE' | 'CANCEL',
  input: { actorUserId: number; receipts?: Array<{ productId: number; quantity: number }>; notes?: string } = { actorUserId: 0 },
) {
  return withTenantContext(getServiceContext('retail.transfers'), async (dbtx) => {
    const transfer = await dbtx.stockTransfer.findFirst({
      where: { id: transferId, vendor_id: vendorId },
      include: { items: true },
    });
    if (!transfer) throw createError(404, 'TRANSFER_NOT_FOUND', 'Transfer not found');

    if (action === 'CANCEL') {
      if (!['PENDING', 'APPROVED'].includes(transfer.status)) {
        throw createError(409, 'INVALID_STATE', `Cannot cancel a ${transfer.status} transfer`);
      }
      return dbtx.stockTransfer.update({ where: { id: transferId }, data: { status: 'CANCELLED' }, include: { items: true } });
    }
    if (action === 'APPROVE') {
      if (transfer.status !== 'PENDING') throw createError(409, 'INVALID_STATE', 'Only PENDING transfers can be approved');
      return dbtx.stockTransfer.update({
        where: { id: transferId },
        data: { status: 'APPROVED', approved_by: input.actorUserId, approved_at: new Date() },
        include: { items: true },
      });
    }
    if (action === 'DISPATCH') {
      if (transfer.status !== 'APPROVED') throw createError(409, 'INVALID_STATE', 'Only APPROVED transfers can be dispatched');
      return (async (txRaw) => {
        const tx = txRaw as unknown as PrismaClient;
        for (const item of transfer.items) {
          await applyLocationMovement(tx, {
            branchId: transfer.from_branch_id,
            productId: item.product_id,
            movementType: 'TRANSFER_OUT',
            field: 'on_hand',
            delta: -item.quantity,
            referenceType: 'stock_transfer',
            referenceId: transfer.id,
            actorUserId: input.actorUserId,
            reason: `Dispatched on transfer ${transfer.transfer_number}`,
          });
        }
        await syncAggregateStock(tx, transfer.items.map((i) => i.product_id));
        return tx.stockTransfer.update({
          where: { id: transferId },
          data: { status: 'IN_TRANSIT', dispatched_at: new Date() },
          include: { items: true },
        });
      })(dbtx);
    }
    // RECEIVE
    if (transfer.status !== 'IN_TRANSIT') throw createError(409, 'INVALID_STATE', 'Only IN_TRANSIT transfers can be received');
    return (async (txRaw) => {
      const tx = txRaw as unknown as PrismaClient;
      const receipts = input.receipts ?? transfer.items.map((i) => ({ productId: i.product_id, quantity: i.quantity }));
      for (const receipt of receipts) {
        if (receipt.quantity <= 0) continue;
        const line = transfer.items.find((i) => i.product_id === receipt.productId);
        if (!line) throw createError(409, 'LINE_NOT_ON_TRANSFER', `Product #${receipt.productId} is not on this transfer`);
        await creditBranchStock(tx, {
          branchId: transfer.to_branch_id,
          productId: receipt.productId,
          quantity: receipt.quantity,
          movementType: 'TRANSFER_IN',
          referenceType: 'stock_transfer',
          referenceId: transfer.id,
          actorUserId: input.actorUserId,
          reason: `Received on transfer ${transfer.transfer_number}`,
        });
        await tx.stockTransferItem.update({
          where: { id: line.id },
          data: { quantity_received: { increment: receipt.quantity } },
        });
      }
      const refreshed = await tx.stockTransferItem.findMany({ where: { transfer_id: transferId } });
      const done = refreshed.every((i) => i.quantity_received >= i.quantity);
      return tx.stockTransfer.update({
        where: { id: transferId },
        data: { status: done ? 'RECEIVED' : 'PARTIALLY_RECEIVED', received_at: done ? new Date() : null, notes: input.notes ?? transfer.notes },
        include: { items: true },
      });
    })(dbtx);
  });
}
