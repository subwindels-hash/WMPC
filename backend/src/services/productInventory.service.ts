import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 37 (2026-08-12) — Warehouse / Inventory read posture.
// inventoryHistory + listLowStock are the VENDOR's OWN stock ledger
// and low-stock console, served to header-less clients (record-derived
// tenant, module-12 doctrine). getOrCreateInventory is a get-or-CREATE
// writer (already ambient). decrementOrderStock / restockOrder stay
// caller-scoped (InTx helpers on the payment/cancel transaction).
// ------------------------------------------------------------------
export function inventoryUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'productInventory.user',
    requestId: undefined,
  };
}

export async function resolveInventoryUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 14 Step 129 — Inventory Engine
// Quantity / reserved / available / incoming / damaged / returned / safety / min / max / low-stock / restock thresholds
// FIFO/LIFO flag, batch/lot tracking, serial numbers, expiration dates.
// Pure helpers are unit-tested (no DB needed).
// Session 8 Deep Batch 2 — order-lifecycle stock hooks (the S4/S6 carried
// limitation "stock guarded-not-decremented" was owned by Session 8/Step 91):
// PHYSICAL order lines now decrement stock inside the payment transaction and
// restock exactly-once on cancel/refund.
// ============================================================

/** Compute available = quantity - reserved - damaged (never negative). Pure. */
export function computeAvailable(quantity: number, reserved: number, damaged = 0): number {
  return Math.max(0, quantity - reserved - damaged);
}

/**
 * A cancelled order restocks inventory only if it was previously PAID (stock
 * is decremented at payment). Pure (unit-tested).
 */
export function restockEligible(fromStatus: string): boolean {
  return !['PENDING', 'CANCELLED', 'REFUNDED'].includes(fromStatus);
}

/**
 * Decrement PHYSICAL stock inside an open transaction (payment time).
 * Guarded conditional updateMany on product.stock (the same field the
 * checkout oversell guard reads) → a lost race throws 409 INSUFFICIENT_STOCK
 * and the caller's payment transaction rolls back — stock can never go
 * negative and a paid order always has its stock reserved. The Session 14
 * ProductInventory row is synced when one exists (best-effort, guarded).
 */
export async function decrementOrderStock(
  tx: Prisma.TransactionClient,
  orderId: number
): Promise<void> {
  const items = await tx.orderItem.findMany({
    where: { order_id: orderId },
    select: { product_id: true, variation_id: true, quantity: true },
  });
  if (items.length === 0) return;
  const products = await tx.product.findMany({
    where: { id: { in: items.map((i) => i.product_id) } },
    select: { id: true, product_type: true, vendor_id: true, status: true },
  });
  const physical = new Map<number, number>();
  for (const p of products) {
    if (p.product_type === 'PHYSICAL') {
      const qty = items.filter((i) => i.product_id === p.id).reduce((n, i) => n + i.quantity, 0);
      if (qty > 0) physical.set(p.id, qty);
    }
  }
  for (const [productId, qty] of physical) {
    for (const line of items.filter(i => i.product_id === productId && i.variation_id)) {
      const guard = await tx.productVariation.updateMany({ where: { id: line.variation_id!, product_id: productId, stock: { gte: line.quantity } }, data: { stock: { decrement: line.quantity } } });
      if (!guard.count) throw createError(409, 'INSUFFICIENT_STOCK', 'Variation stock changed concurrently; payment rolled back');
    }
    const before = await tx.product.findUnique({ where: { id: productId }, select: { stock: true } });
    const stockBefore = Number(before?.stock ?? 0);
    const guard = await tx.product.updateMany({
      where: { id: productId, stock: { gte: qty } },
      data: { stock: { decrement: qty } },
    });
    if (guard.count === 0) {
      throw createError(409, 'INSUFFICIENT_STOCK', `Stock changed concurrently for product #${productId} — payment rolled back`);
    }
    const after = await tx.product.findUnique({ where: { id: productId }, select: { stock: true } });
    const stockAfter = Number(after?.stock ?? 0);
    await tx.productInventory.updateMany({
      where: { product_id: productId, quantity: { gte: qty } },
      data: {
        quantity: { decrement: qty },
        available: { decrement: qty },
      },
    });
    // Session 36 Module 5 (§31 matrix) — this inventory transaction create was
    // UNSTAMPED and wrapped in .catch(() => undefined): under FORCE RLS the
    // rejected insert aborted the whole payment transaction ("current
    // transaction is aborted") — every PHYSICAL wallet checkout silently
    // rolled back AFTER the guarded debit. Stamped with the ambient tenant and
    // never caught-and-ignored (the invariant: no swallowed DB error inside a
    // tenant tx).
    await tx.productInventoryTransaction.create({
      data: withTenantId({
        product_id: productId,
        type: 'OUT',
        quantity: qty,
        balance_before: stockBefore,
        balance_after: stockAfter,
        reference: `ORDER-${orderId}`,
        note: 'Stock decremented on order payment (Session 8 DB2)',
      }),
    });
    await appendRealtimeEvent(tx, {
      eventType: 'inventory.updated', entityType: 'product', entityId: productId,
      userIds: [products.find((product) => product.id === productId)?.vendor_id ?? 0].filter(Boolean),
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: products.find((product) => product.id === productId)?.status === 'ACTIVE',
      payload: { version: new Date().toISOString() },
    });
    // The public product page is cached for 30s (product.service); a stock
    // decrement is a catalog mutation, so drop the read models on commit or
    // the storefront keeps advertising the pre-sale stock (dynamic import:
    // product.service is a heavy module and this runs inside payment txs).
    const { invalidateCatalogCaches } = await import('./product.service.js');
    invalidateCatalogCaches(productId);
  }

  // Omnichannel POS (2026-10-31): commit branch-level location inventory for
  // this paid order. No-op for vendors without retail locations. The
  // aggregate products.stock was already decremented above — the retail hook
  // only moves per-branch on_hand and closes reservations.
  try {
    const { commitForPaidOrder } = await import('./retail/retailInventory.service.js');
    await commitForPaidOrder(tx, orderId);
  } catch (retailErr) {
    console.error('[retail] commitForPaidOrder failed:', (retailErr as Error).message);
    throw retailErr; // tenant tx: never swallow — surfaces to the payment path
  }
}

/**
 * Restock PHYSICAL items inside an open transaction (cancel/refund of a paid
 * order). Exactly-once by construction: callers invoke it inside the same
 * transaction as the guarded status claim (CANCELLED/REFUNDED), and it is
 * gated on restockEligible(fromStatus) so never-paid orders are not inflated.
 */
export async function restockOrder(
  tx: Prisma.TransactionClient,
  orderId: number
): Promise<void> {
  const items = await tx.orderItem.findMany({
    where: { order_id: orderId },
    select: { product_id: true, variation_id: true, quantity: true },
  });
  if (items.length === 0) return;
  const products = await tx.product.findMany({
    where: { id: { in: items.map((i) => i.product_id) } },
    select: { id: true, product_type: true, vendor_id: true, status: true },
  });
  for (const p of products) {
    if (p.product_type !== 'PHYSICAL') continue;
    const qty = items.filter((i) => i.product_id === p.id).reduce((n, i) => n + i.quantity, 0);
    if (qty <= 0) continue;
    for (const line of items.filter(i => i.product_id === p.id && i.variation_id)) {
      await tx.productVariation.updateMany({ where: { id: line.variation_id!, product_id: p.id }, data: { stock: { increment: line.quantity } } });
    }
    const before = await tx.product.findUnique({ where: { id: p.id }, select: { stock: true } });
    const stockBefore = Number(before?.stock ?? 0);
    await tx.product.updateMany({
      where: { id: p.id },
      data: { stock: { increment: qty } },
    });
    const after = await tx.product.findUnique({ where: { id: p.id }, select: { stock: true } });
    const stockAfter = Number(after?.stock ?? 0);
    await tx.productInventory.updateMany({
      where: { product_id: p.id },
      data: {
        quantity: { increment: qty },
        available: { increment: qty },
      },
    });
    // Session 36 Module 5 — same FORCE-RLS fix as decrementOrderStock: the
    // RETURN transaction create must be tenant-stamped and must NOT be
    // swallowed — an unstamped create aborts the caller's whole transaction
    // (refund/cancel completion silently rolls back).
    await tx.productInventoryTransaction.create({
      data: withTenantId({
        product_id: p.id,
        type: 'RETURN',
        quantity: qty,
        balance_before: stockBefore,
        balance_after: stockAfter,
        reference: `ORDER-${orderId}`,
        note: 'Stock restored on order cancel/refund (Session 8 DB2)',
      }),
    });
    await appendRealtimeEvent(tx, {
      eventType: 'inventory.updated', entityType: 'product', entityId: p.id,
      userIds: [p.vendor_id], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: p.status === 'ACTIVE',
      payload: { version: new Date().toISOString() },
    });
    // Same storefront-cache invalidation as decrementOrderStock: a restock is
    // a catalog mutation and the product page must show the returned units.
    const { invalidateCatalogCaches } = await import('./product.service.js');
    invalidateCatalogCaches(p.id);
  }

  // Omnichannel POS (2026-10-31): restore branch-level stock for this
  // cancelled/refunded order (symmetric with commitForPaidOrder). No-op for
  // vendors without retail locations.
  try {
    const { restockForOrder } = await import('./retail/retailInventory.service.js');
    await restockForOrder(tx, orderId);
  } catch (retailErr) {
    console.error('[retail] restockForOrder failed:', (retailErr as Error).message);
    throw retailErr;
  }
}

export function isLowStock(available: number, lowThreshold: number): boolean {
  return available <= lowThreshold;
}

export function shouldRestock(available: number, restockThreshold: number): boolean {
  return available <= restockThreshold;
}

export function transactionBalance(before: number, change: number, type: 'IN' | 'OUT' | 'ADJUSTMENT'): number {
  if (type === 'IN') return before + change;
  if (type === 'OUT') return Math.max(0, before - change);
  return change; // ADJUSTMENT sets directly
}

export async function getOrCreateInventory(productId: number, vendorId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productInventory.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  let inv = await prisma.productInventory.findUnique({ where: { product_id: productId } });
  if (!inv) {
    inv = await prisma.productInventory.create({
    data: withTenantId({
        product_id: productId,
        quantity: product.stock ?? 0,
        reserved: 0,
        available: product.stock ?? 0,
        incoming: 0,
      }),
    });
  }
  return inv;
  });}

export async function adjustInventory(productId: number, vendorId: number, input: { type: string; quantity: number; note?: string; reference?: string }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productInventory.service'), async (dbtx) => {
  const prisma = dbtx;

  const inv = await getOrCreateInventory(productId, vendorId);
  const type = input.type.toUpperCase() as 'IN' | 'OUT' | 'ADJUSTMENT' | 'RETURN' | 'DAMAGED' | 'RESERVED' | 'UNRESERVED';
  let newQty = inv.quantity;
  let newReserved = inv.reserved;
  let newDamaged = inv.damaged;
  let newAvailable = inv.available;

  switch (type) {
    case 'IN':
    case 'RETURN':
      newQty = inv.quantity + input.quantity;
      break;
    case 'OUT':
      if (input.quantity > inv.available) throw createError(400, 'INSUFFICIENT_STOCK', `Only ${inv.available} available`);
      newQty = inv.quantity - input.quantity;
      break;
    case 'DAMAGED':
      newDamaged = inv.damaged + input.quantity;
      newQty = Math.max(0, inv.quantity - input.quantity);
      break;
    case 'RESERVED':
      newReserved = inv.reserved + input.quantity;
      break;
    case 'UNRESERVED':
      newReserved = Math.max(0, inv.reserved - input.quantity);
      break;
    case 'ADJUSTMENT':
      newQty = input.quantity;
      break;
    default:
      throw createError(400, 'INVALID_TYPE', `Unknown inventory type ${type}`);
  }

  newAvailable = computeAvailable(newQty, newReserved, newDamaged);

  const [updated, _tx] = await Promise.all([
    prisma.productInventory.update({
      where: { product_id: productId },
      data: {
        quantity: newQty,
        reserved: newReserved,
        damaged: newDamaged,
        available: newAvailable,
      },
    }),
    prisma.productInventoryTransaction.create({
      data: withTenantId({
        product_id: productId,
        type,
        quantity: input.quantity,
        balance_before: inv.quantity,
        balance_after: newQty,
        reference: input.reference,
        note: input.note,
      }),
    }),
  ]);

  // keep product.stock in sync (legacy field)
  const product = await prisma.product.update({ where: { id: productId }, data: { stock: newAvailable } });
  await appendRealtimeEvent(prisma, {
    eventType: 'inventory.updated', entityType: 'product', entityId: productId,
    userIds: [vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'], publicAudience: product.status === 'ACTIVE',
    payload: { version: product.updated_at.toISOString() },
  });

  return updated;
  });}

export async function inventoryHistory(productId: number, vendorId: number) {
  // Module 37 — the vendor's OWN inventory ledger under the vendor's OWN tenant.
  return withTenantContext(inventoryUserContext(await resolveInventoryUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
    return prisma.productInventoryTransaction.findMany({ where: { product_id: productId }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function listLowStock(vendorId: number) {
  // Module 37 — the vendor's OWN low-stock console under the vendor's OWN tenant.
  return withTenantContext(inventoryUserContext(await resolveInventoryUserTenant(vendorId)), async (dbtx) => {
    const prisma = dbtx;
    const products = await prisma.product.findMany({ where: { vendor_id: vendorId }, select: { id: true } });
    const ids = products.map(p => p.id);
    return prisma.productInventory.findMany({
      where: {
        product_id: { in: ids },
        available: { lte: prisma.productInventory.fields.low_stock_threshold as any }, // workaround: we filter in-memory below for simplicity
      },
      include: { product: { select: { name: true, slug: true } } },
    }).then(list => list.filter(i => isLowStock(i.available, i.low_stock_threshold)));
  });
}
