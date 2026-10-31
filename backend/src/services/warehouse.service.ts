import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 37 (2026-08-12) — Warehouse / Inventory read posture.
// listWarehouses / listStock / listPickLists / listTransfers are the
// VENDOR's OWN fulfillment console served to header-less clients
// (record-derived tenant, module-12 doctrine). listBins is a
// by-warehouse-id lookup (warehouse id is the credential) — platform
// scope so any tenant's bins resolve post-FORCE.
// ------------------------------------------------------------------
export function warehousePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'warehouse.public',
    requestId: undefined,
  };
}

export function warehouseUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'warehouse.user',
    requestId: undefined,
  };
}

export async function resolveWarehouseUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// Session 15 — Step 132: Warehouse & Fulfillment Management.
// Multi-warehouse inventory with reserved quantities + pick lists.

export async function createWarehouse(vendorId: number, input: { name: string; code: string; address?: string; region?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.warehouse.create({ data: withTenantId({ vendor_id: vendorId, name: input.name, code: input.code.toUpperCase(), address: input.address, region: input.region }) });
  });}
export async function listWarehouses(vendorId: number) {
  // Module 37 — the vendor's OWN warehouses under the vendor's OWN tenant.
  return withTenantContext(warehouseUserContext(await resolveWarehouseUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.warehouse.findMany({ where: { vendor_id: vendorId }, include: { _count: { select: { items: true } } }, orderBy: { name: 'asc' } });
  });
}
export async function upsertStock(vendorId: number, input: { warehouseId: number; productId: number; quantity: number; binLocation?: string; batchCode?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const wh = await prisma.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!wh || wh.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.warehouseItem.upsert({
    where: { warehouse_id_product_id: { warehouse_id: input.warehouseId, product_id: input.productId } },
    update: { quantity: input.quantity, bin_location: input.binLocation, batch_code: input.batchCode },
    create: { warehouse_id: input.warehouseId, product_id: input.productId, quantity: input.quantity, bin_location: input.binLocation, batch_code: input.batchCode },
  });
  });}
export async function listStock(vendorId: number) {
  // Module 37 — the vendor's OWN warehouse stock under the vendor's OWN tenant.
  return withTenantContext(warehouseUserContext(await resolveWarehouseUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.warehouseItem.findMany({ where: { warehouse: { vendor_id: vendorId } }, include: { warehouse: { select: { name: true, code: true } } }, orderBy: { updated_at: 'desc' } });
  });
}
/** Available = quantity - reserved. Pure (unit-tested). */
export function availableStock(quantity: number, reserved: number): number { return Math.max(0, quantity - reserved); }

// Pick lists
export async function createPickList(vendorId: number, input: { warehouseId: number; orderId?: number; items: Array<{ productId: number; quantity: number; binLocation?: string }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const wh = await prisma.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!wh || wh.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.pickList.create({ data: withTenantId({ warehouse_id: input.warehouseId, order_id: input.orderId, items: input.items as never }) });
  });}
export async function listPickLists(vendorId: number, status?: string) {
  // Module 37 — the vendor's OWN pick lists under the vendor's OWN tenant.
  return withTenantContext(warehouseUserContext(await resolveWarehouseUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.pickList.findMany({ where: { warehouse: { vendor_id: vendorId }, ...(status ? { status } : {}) }, include: { warehouse: { select: { name: true } } }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
export async function advancePickList(vendorId: number, pickListId: number, toStatus: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const pl = await prisma.pickList.findUnique({ where: { id: pickListId }, include: { warehouse: true } });
  if (!pl || pl.warehouse.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your pick list');
  return prisma.pickList.update({ where: { id: pickListId }, data: { status: toStatus } });
  });}

// ---- Enhanced: Transfers, bins, staff, shipping labels (Session 15 Batch 1) ----

export async function createTransfer(vendorId: number, input: { fromWarehouseId: number; toWarehouseId: number; items: Array<{ productId: number; quantity: number }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const from = await prisma.warehouse.findUnique({ where: { id: input.fromWarehouseId } });
  const to = await prisma.warehouse.findUnique({ where: { id: input.toWarehouseId } });
  if (!from || from.vendor_id !== vendorId || !to || to.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.warehouseTransfer.create({ data: withTenantId({ from_warehouse_id: input.fromWarehouseId, to_warehouse_id: input.toWarehouseId, items: input.items as any, status: 'PENDING', created_by: vendorId }) });
  });}

/**
 * Product Management Engine — complete a transfer by actually moving stock
 * between warehouse_items (guarded conditional decrement, so a transfer can
 * never drive a location negative). Marks the transfer COMPLETED exactly once.
 */
export async function completeTransfer(vendorId: number, transferId: number) {
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;
  const transfer = await prisma.warehouseTransfer.findUnique({ where: { id: transferId } });
  if (!transfer || transfer.created_by !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your transfer');
  if (transfer.status === 'COMPLETED') return transfer;
  if (transfer.status === 'CANCELLED') throw createError(400, 'TRANSFER_CANCELLED', 'This transfer was cancelled.');
  const items = (transfer.items as Array<{ productId: number; quantity: number }>) ?? [];
  for (const item of items) {
    const dec = await prisma.warehouseItem.updateMany({
      where: { warehouse_id: transfer.from_warehouse_id, product_id: item.productId, quantity: { gte: item.quantity } },
      data: { quantity: { decrement: item.quantity } },
    });
    if (dec.count !== 1) throw createError(409, 'INSUFFICIENT_WAREHOUSE_STOCK', `Not enough stock of product ${item.productId} in the source warehouse.`);
    await prisma.warehouseItem.upsert({
      where: { warehouse_id_product_id: { warehouse_id: transfer.to_warehouse_id, product_id: item.productId } },
      update: { quantity: { increment: item.quantity } },
      create: { warehouse_id: transfer.to_warehouse_id, product_id: item.productId, quantity: item.quantity },
    });
  }
  return prisma.warehouseTransfer.update({ where: { id: transferId }, data: { status: 'COMPLETED' } });
  });}

export async function listTransfers(vendorId: number) {
  // Module 37 — the vendor's OWN warehouse transfers under the vendor's OWN tenant.
  return withTenantContext(warehouseUserContext(await resolveWarehouseUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.warehouseTransfer.findMany({ where: { created_by: vendorId }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function addStaff(vendorId: number, warehouseId: number, userId: number, role = 'PICKER') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const wh = await prisma.warehouse.findUnique({ where: { id: warehouseId } });
  if (!wh || wh.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.warehouseStaff.upsert({ where: { warehouse_id_user_id: { warehouse_id: warehouseId, user_id: userId } }, create: { warehouse_id: warehouseId, user_id: userId, role }, update: { role, is_active: true } });
  });}

export async function createBin(vendorId: number, warehouseId: number, input: { aisle: string; shelf: string; bin: string; capacity?: number; productId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const wh = await prisma.warehouse.findUnique({ where: { id: warehouseId } });
  if (!wh || wh.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.warehouseBin.create({ data: withTenantId({ warehouse_id: warehouseId, aisle: input.aisle, shelf: input.shelf, bin: input.bin, capacity: input.capacity ?? 100, product_id: input.productId }) });
  });}

export async function listBins(warehouseId: number) {
  // Module 37 — by-warehouse-id lookup (warehouse id is the credential).
  return withTenantContext(warehousePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.warehouseBin.findMany({ where: { warehouse_id: warehouseId }, orderBy: [{ aisle: 'asc' }, { shelf: 'asc' }, { bin: 'asc' }] });
  });
}

export async function createShippingLabel(vendorId: number, orderId: number, carrier: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('warehouse.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || order.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your order');
  const tracking = `WMPC-${orderId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.shippingLabel.create({ data: withTenantId({ order_id: orderId, carrier, tracking_number: tracking, label_url: `/labels/${tracking}.pdf` }) });
  });}

export function forecastStock(currentStock: number, avgDailySales: number, leadTimeDays: number): { reorderPoint: number; needReorder: boolean; daysUntilOut: number } {
  const reorderPoint = Math.ceil(avgDailySales * leadTimeDays * 1.5);
  const daysUntilOut = avgDailySales > 0 ? Math.floor(currentStock / avgDailySales) : 999;
  return { reorderPoint, needReorder: currentStock <= reorderPoint, daysUntilOut };
}
