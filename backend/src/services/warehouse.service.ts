import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();

// Session 15 — Step 132: Warehouse & Fulfillment Management.
// Multi-warehouse inventory with reserved quantities + pick lists.

export async function createWarehouse(vendorId: number, input: { name: string; code: string; address?: string; region?: string }) {
  return prisma.warehouse.create({ data: { vendor_id: vendorId, name: input.name, code: input.code.toUpperCase(), address: input.address, region: input.region } });
}
export async function listWarehouses(vendorId: number) { return prisma.warehouse.findMany({ where: { vendor_id: vendorId }, include: { _count: { select: { items: true } } }, orderBy: { name: 'asc' } }); }
export async function upsertStock(vendorId: number, input: { warehouseId: number; productId: number; quantity: number; binLocation?: string; batchCode?: string }) {
  const wh = await prisma.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!wh || wh.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.warehouseItem.upsert({
    where: { warehouse_id_product_id: { warehouse_id: input.warehouseId, product_id: input.productId } },
    update: { quantity: input.quantity, bin_location: input.binLocation, batch_code: input.batchCode },
    create: { warehouse_id: input.warehouseId, product_id: input.productId, quantity: input.quantity, bin_location: input.binLocation, batch_code: input.batchCode },
  });
}
export async function listStock(vendorId: number) {
  return prisma.warehouseItem.findMany({ where: { warehouse: { vendor_id: vendorId } }, include: { warehouse: { select: { name: true, code: true } } }, orderBy: { updated_at: 'desc' } });
}
/** Available = quantity - reserved. Pure (unit-tested). */
export function availableStock(quantity: number, reserved: number): number { return Math.max(0, quantity - reserved); }

// Pick lists
export async function createPickList(vendorId: number, input: { warehouseId: number; orderId?: number; items: Array<{ productId: number; quantity: number; binLocation?: string }> }) {
  const wh = await prisma.warehouse.findUnique({ where: { id: input.warehouseId } });
  if (!wh || wh.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your warehouse');
  return prisma.pickList.create({ data: { warehouse_id: input.warehouseId, order_id: input.orderId, items: input.items as never } });
}
export async function listPickLists(vendorId: number, status?: string) {
  return prisma.pickList.findMany({ where: { warehouse: { vendor_id: vendorId }, ...(status ? { status } : {}) }, include: { warehouse: { select: { name: true } } }, orderBy: { created_at: 'desc' }, take: 50 });
}
export async function advancePickList(vendorId: number, pickListId: number, toStatus: string) {
  const pl = await prisma.pickList.findUnique({ where: { id: pickListId }, include: { warehouse: true } });
  if (!pl || pl.warehouse.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your pick list');
  return prisma.pickList.update({ where: { id: pickListId }, data: { status: toStatus } });
}
