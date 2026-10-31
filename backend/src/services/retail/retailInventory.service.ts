// ============================================================
// WMPC Central Retail Inventory Engine (omnichannel POS layer).
//
// ONE authoritative per-location inventory shared by the online
// marketplace and every physical POS terminal:
//
//   location_inventory(branch, product)  — authoritative per-branch
//   products.stock                       — marketplace aggregate guard
//   product_inventory / _transactions    — Session-14 central ledger
//
// Invariant maintained for retail-vendored products that have at least
// one location row:
//   products.stock === Σ (on_hand − reserved − damaged) across branches
//
// Every mutation writes a location_inventory_movements audit row and
// (best-effort) emits a durable realtime event in the SAME transaction.
// Nothing is ever silently overwritten — quantity-before/after always
// recorded.
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import {
  withTenantId,
  withTenantContext,
  getServiceContext,
  type RequestContext,
} from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { appendRealtimeEvent } from '../realtimeEvent.service.js';
import {
  canDeductAvailable,
  locationAvailable,
  newAuditRef,
  type RetailMovementType,
} from './retailTypes.js';

export function retailServiceContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'retail.inventory',
    requestId: undefined,
  };
}

type Dbtx = Prisma.TransactionClient | PrismaClient;

export interface MovementInput {
  branchId: number;
  productId: number;
  movementType: RetailMovementType;
  field: 'on_hand' | 'reserved' | 'damaged' | 'incoming';
  delta: number; // signed
  referenceType?: string;
  referenceId?: number | null;
  actorUserId?: number | null;
  reason?: string;
  auditRef?: string;
  isDemo?: boolean;
  demoBatchId?: string | null;
  /** Optional creation of the balance row when missing (initial stocking). */
  createIfMissing?: { onHand?: number; costPrice?: number | null };
}

export interface MovementResult {
  branchId: number;
  productId: number;
  before: number;
  after: number;
  quantity: number;
  auditRef: string;
}

/**
 * Core primitive: apply a guarded signed change to one balance field and
 * record the immutable ledger row. Conditional update is the race arbiter —
 * a lost race throws 409 and the caller's transaction rolls back.
 */
export async function applyLocationMovement(dbtx: Dbtx, input: MovementInput): Promise<MovementResult> {
  const auditRef = input.auditRef ?? newAuditRef(input.movementType);
  const sign = input.delta > 0 ? 'increment' : 'decrement';
  const abs = Math.abs(input.delta);
  if (abs === 0) throw createError(400, 'INVALID_MOVEMENT', 'Movement quantity must be non-zero');

  // Ensure the balance row exists when we are stocking a product for the first time.
  let balance = await dbtx.locationInventory.findUnique({
    where: { branch_id_product_id: { branch_id: input.branchId, product_id: input.productId } },
  });
  if (!balance && input.createIfMissing) {
    try {
      balance = await dbtx.locationInventory.create({
        data: withTenantId({
          branch_id: input.branchId,
          product_id: input.productId,
          on_hand: input.field === 'on_hand' && input.delta > 0 ? 0 : (input.createIfMissing.onHand ?? 0),
          cost_price: input.createIfMissing.costPrice ?? null,
        }),
      });
    } catch (err) {
      // Concurrent create — re-read.
      if ((err as { code?: string }).code !== 'P2002') throw err;
      balance = await dbtx.locationInventory.findUnique({
        where: { branch_id_product_id: { branch_id: input.branchId, product_id: input.productId } },
      });
    }
  }
  if (!balance) {
    throw createError(404, 'LOCATION_BALANCE_NOT_FOUND', `No inventory balance for product #${input.productId} at branch #${input.branchId}`);
  }

  const before = Number(
    input.field === 'on_hand' ? balance.on_hand : input.field === 'reserved' ? balance.reserved : input.field === 'damaged' ? balance.damaged : balance.incoming,
  );

  // Guard: selling/returning fields can never go negative.
  if (input.delta < 0 && before + input.delta < 0) {
    throw createError(409, 'INSUFFICIENT_LOCATION_STOCK', `Branch #${input.branchId} product #${input.productId}: ${input.field}=${before} cannot absorb −${abs}`);
  }

  const data: Record<string, unknown> = {};
  data[input.field] = { [sign]: abs };
  data.updated_at = new Date();
  const claimed = await dbtx.locationInventory.updateMany({
    where: {
      branch_id: input.branchId,
      product_id: input.productId,
      ...(input.delta < 0 ? { [input.field]: { gte: abs } } : {}),
    },
    data: data as never,
  });
  if (claimed.count === 0) {
    throw createError(
      409,
      'INSUFFICIENT_LOCATION_STOCK',
      `Concurrent stock change at branch #${input.branchId} for product #${input.productId} — retry`,
    );
  }

  const after = before + input.delta;
  await dbtx.locationInventoryMovement.create({
    data: withTenantId({
      branch_id: input.branchId,
      product_id: input.productId,
      movement_type: input.movementType,
      quantity: input.delta,
      quantity_before: before,
      quantity_after: after,
      field: input.field,
      reference_type: input.referenceType ?? null,
      reference_id: input.referenceId ?? null,
      actor_user_id: input.actorUserId ?? null,
      reason: input.reason ?? null,
      audit_ref: auditRef,
      is_demo: input.isDemo ?? false,
      demo_batch_id: input.demoBatchId ?? null,
    }),
  });

  return { branchId: input.branchId, productId: input.productId, before, after, quantity: input.delta, auditRef };
}

/**
 * Recompute the marketplace aggregate (products.stock + product_inventory)
 * for products that HAVE location rows. Products without location rows are
 * left to the legacy engine. Used after POS sales, receives and transfers —
 * and by the reconciliation job to repair stale aggregates.
 */
export async function syncAggregateStock(dbtx: Dbtx, productIds: number[]): Promise<void> {
  if (productIds.length === 0) return;
  const balances = await dbtx.locationInventory.findMany({
    where: { product_id: { in: productIds } },
    select: { product_id: true, on_hand: true, reserved: true, damaged: true },
  });
  if (balances.length === 0) return;
  const sums = new Map<number, number>();
  for (const b of balances) {
    sums.set(b.product_id, (sums.get(b.product_id) ?? 0) + locationAvailable(b.on_hand, b.reserved, b.damaged));
  }
  for (const [productId, availableSum] of sums) {
    const product = await dbtx.product.findUnique({ where: { id: productId }, select: { stock: true, vendor_id: true } });
    if (!product) continue;
    // Guarded reconcile: only move when drift is real; never go negative.
    await dbtx.product.updateMany({
      where: { id: productId, stock: { not: availableSum } },
      data: { stock: availableSum },
    }).catch(() => undefined);
    await dbtx.productInventory.updateMany({
      where: { product_id: productId },
      data: { quantity: availableSum, available: 0, reserved: 0 },
    }).catch(() => undefined);
    await dbtx.productInventoryTransaction.create({
      data: withTenantId({
        product_id: productId,
        type: 'ADJUSTMENT',
        quantity: availableSum - Number(product.stock ?? 0),
        balance_before: Number(product.stock ?? 0),
        balance_after: availableSum,
        reference: 'retail:aggregate-sync',
        note: 'Omnichannel location inventory reconcile',
      }),
    }).catch(() => undefined);
  }
}

/** Whether a vendor operates retail locations (the retail hooks are no-ops otherwise). */
export async function vendorHasRetailLocations(dbtx: Dbtx, vendorId: number): Promise<boolean> {
  const store = await dbtx.retailStore.findFirst({
    where: { vendor_id: vendorId, status: 'ACTIVE' },
    select: { id: true },
  });
  return !!store;
}

/** Products of this vendor that carry at least one location balance. */
export async function productsWithLocationStock(dbtx: Dbtx, productIds: number[]): Promise<Set<number>> {
  const rows = await dbtx.locationInventory.findMany({
    where: { product_id: { in: productIds } },
    select: { product_id: true },
  });
  return new Set(rows.map((r) => r.product_id));
}

/**
 * Attach product summaries to location rows.
 *
 * LocationInventory / LocationInventoryMovement store product_id as a scalar
 * with a database FK but WITHOUT a modeled Prisma relation, so `include:
 * { product }` throws at runtime (verified live 2026-10-31). This hydrates
 * the same select shape manually instead.
 */
export async function hydrateLocationProducts<T extends { product_id: number }>(dbtx: Dbtx, rows: T[]) {
  const ids = [...new Set(rows.map((r) => r.product_id))];
  const products = ids.length
    ? await dbtx.product.findMany({
        where: { id: { in: ids } },
        select: {
          id: true, name: true, slug: true, sku: true, price: true,
          cost_price: true, images: true, stock: true,
        },
      })
    : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  return rows.map((r) => ({ ...r, product: byId.get(r.product_id) ?? null }));
}

// ------------------------------------------------------------------
// Online order lifecycle hooks (called from order.service /
// productInventory.service inside the SAME money-moving transaction).
// ------------------------------------------------------------------

export interface OrderLine {
  product_id: number;
  quantity: number;
}

/**
 * Reserve stock at the vendor's online-fulfilment branches when an order is
 * created. Conditional per-branch update: the last-unit race is decided at
 * the database, never in application memory. Skips vendors without retail
 * locations and products without location rows (legacy warehouse stock).
 */
export async function reserveForOnlineOrder(
  tx: Prisma.TransactionClient,
  input: { orderId: number; vendorId: number; items: OrderLine[]; customerId?: number | null; ttlMinutes?: number },
): Promise<{ reserved: number }> {
  const candidateProductIds = input.items.map((i) => i.product_id);
  if (candidateProductIds.length === 0) return { reserved: 0 };
  const stocked = await productsWithLocationStock(tx, candidateProductIds);
  const lines = input.items.filter((i) => stocked.has(i.product_id));
  if (lines.length === 0) return { reserved: 0 };

  const branches = await tx.retailBranch.findMany({
    where: {
      store: { vendor_id: input.vendorId, status: 'ACTIVE', pos_enabled: true },
      status: 'ACTIVE',
      online_fulfilment: true,
    },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  if (branches.length === 0) return { reserved: 0 };

  const auditRef = newAuditRef('RESERVATION');
  const expiresAt = new Date(Date.now() + (input.ttlMinutes ?? 30) * 60_000);
  let reservedCount = 0;

  for (const line of lines) {
    let need = line.quantity;
    for (const branch of branches) {
      if (need <= 0) break;
      const bal = await tx.locationInventory.findUnique({
        where: { branch_id_product_id: { branch_id: branch.id, product_id: line.product_id } },
      });
      if (!bal) continue;
      const avail = locationAvailable(bal.on_hand, bal.reserved, bal.damaged);
      if (avail <= 0) continue;
      const take = Math.min(avail, need);
      // Conditional reserve — lost race → 409 → whole checkout rolls back.
      const claimed = await tx.locationInventory.updateMany({
        where: {
          branch_id: branch.id,
          product_id: line.product_id,
          on_hand: bal.on_hand,
          reserved: bal.reserved,
          damaged: bal.damaged,
        },
        data: { reserved: { increment: take }, updated_at: new Date() },
      });
      if (claimed.count === 0) {
        throw createError(409, 'STOCK_CHANGED', 'Branch stock changed while reserving — retry checkout');
      }
      const availAfter = locationAvailable(bal.on_hand, bal.reserved + take, bal.damaged);
      if (availAfter < 0) {
        throw createError(409, 'INSUFFICIENT_LOCATION_STOCK', 'Reservation exceeded branch availability');
      }
      await tx.stockReservation.create({
        data: withTenantId({
          branch_id: branch.id,
          product_id: line.product_id,
          order_id: input.orderId,
          quantity: take,
          status: 'RESERVED',
          expires_at: expiresAt,
        }),
      });
      await tx.locationInventoryMovement.create({
        data: withTenantId({
          branch_id: branch.id,
          product_id: line.product_id,
          movement_type: 'RESERVATION',
          quantity: 0,
          quantity_before: bal.reserved,
          quantity_after: bal.reserved + take,
          field: 'reserved',
          reference_type: 'order',
          reference_id: input.orderId,
          reason: `Reserved ${take} for online order`,
          audit_ref: auditRef,
        }),
      });
      await appendRealtimeEvent(tx, {
        eventType: 'inventory.stock_reserved',
        entityType: 'location_inventory',
        entityId: branch.id,
        tenantAudience: true,
        roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
        payload: { productId: line.product_id, branchId: branch.id, quantity: take, orderId: input.orderId, version: new Date().toISOString() },
      });
      need -= take;
      reservedCount += take;
    }
    if (need > 0) {
      throw createError(
        409,
        'INSUFFICIENT_LOCATION_STOCK',
        `Only ${line.quantity - need} of product #${line.product_id} available across fulfilment branches`,
      );
    }
  }
  return { reserved: reservedCount };
}

/**
 * Payment confirmed: convert RESERVED rows to sold stock. The caller
 * (decrementOrderStock) has ALREADY decremented the marketplace aggregate —
 * this only moves branch on_hand and closes the reservation.
 * Products with location stock but no reservation (legacy path) are
 * deducted directly from the branch.
 */
export async function commitForPaidOrder(
  tx: Prisma.TransactionClient,
  orderId: number,
): Promise<{ committed: number }> {
  const reservations = await tx.stockReservation.findMany({
    where: { order_id: orderId, status: { in: ['RESERVED', 'EXPIRED'] } },
  });
  const auditRef = newAuditRef('ONLINE_SALE');
  const committed: number[] = [];

  for (const r of reservations) {
    await applyLocationMovement(tx, {
      branchId: r.branch_id,
      productId: r.product_id,
      movementType: 'ONLINE_SALE',
      field: 'on_hand',
      delta: -r.quantity,
      referenceType: 'order',
      referenceId: orderId,
      reason: 'Online order paid — reservation committed',
      auditRef,
    });
    if (r.status === 'RESERVED') {
      // reserved was holding the stock; commit releases the hold and sells.
      await tx.locationInventory.updateMany({
        where: { branch_id: r.branch_id, product_id: r.product_id },
        data: { reserved: { decrement: r.quantity }, updated_at: new Date() },
      });
    }
    await tx.stockReservation.update({
      where: { id: r.id },
      data: { status: 'COMMITTED', released_at: new Date() },
    });
    committed.push(r.product_id);
  }

  // Direct-deduct lines that carry location stock but no reservation.
  const items = await tx.orderItem.findMany({ where: { order_id: orderId }, select: { product_id: true, quantity: true } });
  const reservedByProduct = new Map<number, number>();
  for (const r of reservations) reservedByProduct.set(r.product_id, (reservedByProduct.get(r.product_id) ?? 0) + r.quantity);
  for (const item of items) {
    const already = reservedByProduct.get(item.product_id) ?? 0;
    const need = item.quantity - already;
    if (need <= 0) continue;
    const balances = await tx.locationInventory.findMany({
      where: { product_id: item.product_id },
      orderBy: { id: 'asc' },
    });
    if (balances.length === 0) continue;
    let left = need;
    for (const bal of balances) {
      if (left <= 0) break;
      const take = Math.min(locationAvailable(bal.on_hand, bal.reserved, bal.damaged), left);
      if (take <= 0) continue;
      await applyLocationMovement(tx, {
        branchId: bal.branch_id,
        productId: item.product_id,
        movementType: 'ONLINE_SALE',
        field: 'on_hand',
        delta: -take,
        referenceType: 'order',
        referenceId: orderId,
        reason: 'Online order paid — direct branch deduct',
        auditRef,
      });
      left -= take;
      committed.push(item.product_id);
    }
    // If branch stock is short the payment transaction already decremented
    // the aggregate under guard; surface a review row rather than failing
    // an externally-settled payment (gateway path cannot roll back).
    if (left > 0) {
      await tx.locationInventoryMovement.create({
        data: withTenantId({
          branch_id: balances[0].branch_id,
          product_id: item.product_id,
          movement_type: 'CORRECTION',
          quantity: 0,
          quantity_before: 0,
          quantity_after: 0,
          field: 'on_hand',
          reference_type: 'order',
          reference_id: orderId,
          reason: `Branch stock short by ${left} at payment — reconciliation required`,
          audit_ref: newAuditRef('RECONCILE'),
        }),
      });
    }
  }

  const unique = [...new Set(committed)];
  if (unique.length) {
    await appendRealtimeEvent(tx, {
      eventType: 'order.payment_confirmed',
      entityType: 'order',
      entityId: orderId,
      tenantAudience: true,
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { productIds: unique, version: new Date().toISOString() },
    });
  }
  return { committed: unique.length };
}

/**
 * Order cancelled BEFORE payment (still PENDING): release reservations.
 * Paid orders take the restock path instead.
 */
export async function releaseForCancelledOrder(
  tx: Prisma.TransactionClient,
  orderId: number,
): Promise<{ released: number }> {
  const reservations = await tx.stockReservation.findMany({
    where: { order_id: orderId, status: 'RESERVED' },
  });
  const auditRef = newAuditRef('RESERVATION_RELEASE');
  for (const r of reservations) {
    await tx.locationInventory.updateMany({
      where: { branch_id: r.branch_id, product_id: r.product_id, reserved: { gte: r.quantity } },
      data: { reserved: { decrement: r.quantity }, updated_at: new Date() },
    });
    await tx.stockReservation.update({
      where: { id: r.id },
      data: { status: 'RELEASED', released_at: new Date() },
    });
    await tx.locationInventoryMovement.create({
      data: withTenantId({
        branch_id: r.branch_id,
        product_id: r.product_id,
        movement_type: 'RESERVATION_RELEASE',
        quantity: 0,
        quantity_before: r.quantity,
        quantity_after: 0,
        field: 'reserved',
        reference_type: 'order',
        reference_id: orderId,
        reason: 'Order cancelled before payment — reservation released',
        audit_ref: auditRef,
      }),
    });
    await appendRealtimeEvent(tx, {
      eventType: 'inventory.stock_released',
      entityType: 'location_inventory',
      entityId: r.branch_id,
      tenantAudience: true,
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { productId: r.product_id, branchId: r.branch_id, quantity: r.quantity, orderId, version: new Date().toISOString() },
    });
  }
  return { released: reservations.length };
}

/**
 * Paid order cancelled or refunded: return branch stock (the caller has
 * already restored the marketplace aggregate via restockOrder).
 */
export async function restockForOrder(
  tx: Prisma.TransactionClient,
  orderId: number,
): Promise<{ restocked: number }> {
  const reservations = await tx.stockReservation.findMany({
    where: { order_id: orderId, status: { in: ['COMMITTED', 'RESERVED', 'EXPIRED'] } },
  });
  const auditRef = newAuditRef('CUSTOMER_RETURN');
  const touched: number[] = [];
  for (const r of reservations) {
    if (r.status === 'RESERVED') {
      await tx.locationInventory.updateMany({
        where: { branch_id: r.branch_id, product_id: r.product_id, reserved: { gte: r.quantity } },
        data: { reserved: { decrement: r.quantity }, updated_at: new Date() },
      });
      await tx.stockReservation.update({ where: { id: r.id }, data: { status: 'RELEASED', released_at: new Date() } });
      await tx.locationInventoryMovement.create({
        data: withTenantId({
          branch_id: r.branch_id,
          product_id: r.product_id,
          movement_type: 'RESERVATION_RELEASE',
          quantity: 0,
          quantity_before: r.quantity,
          quantity_after: 0,
          field: 'reserved',
          reference_type: 'order',
          reference_id: orderId,
          reason: 'Order cancelled before payment — reservation released',
          audit_ref: auditRef,
        }),
      });
    } else {
      await applyLocationMovement(tx, {
        branchId: r.branch_id,
        productId: r.product_id,
        movementType: 'CUSTOMER_RETURN',
        field: 'on_hand',
        delta: r.quantity,
        referenceType: 'order',
        referenceId: orderId,
        reason: 'Paid order cancelled/refunded — branch stock restored',
        auditRef,
      });
      await tx.stockReservation.update({ where: { id: r.id }, data: { status: 'RELEASED', released_at: new Date() } });
    }
    touched.push(r.product_id);
    await appendRealtimeEvent(tx, {
      eventType: 'inventory.stock_changed',
      entityType: 'location_inventory',
      entityId: r.branch_id,
      tenantAudience: true,
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { productId: r.product_id, branchId: r.branch_id, reason: 'order_restock', orderId, version: new Date().toISOString() },
    });
  }

  // Lines settled without reservations (direct branch deduct at payment).
  const items = await tx.orderItem.findMany({ where: { order_id: orderId }, select: { product_id: true, quantity: true } });
  const covered = new Map<number, number>();
  for (const r of reservations) covered.set(r.product_id, (covered.get(r.product_id) ?? 0) + r.quantity);
  for (const item of items) {
    const already = covered.get(item.product_id) ?? 0;
    const need = item.quantity - already;
    if (need <= 0) continue;
    // Only restock into branches that previously sold this product for this order.
    const sales = await tx.locationInventoryMovement.findMany({
      where: {
        product_id: item.product_id,
        reference_type: 'order',
        reference_id: orderId,
        movement_type: 'ONLINE_SALE',
        quantity: { lt: 0 },
      },
      select: { branch_id: true },
      distinct: ['branch_id'],
    });
    let left = need;
    for (const s of sales) {
      if (left <= 0) break;
      await applyLocationMovement(tx, {
        branchId: s.branch_id,
        productId: item.product_id,
        movementType: 'CUSTOMER_RETURN',
        field: 'on_hand',
        delta: left,
        referenceType: 'order',
        referenceId: orderId,
        reason: 'Paid order cancelled/refunded — branch stock restored (direct path)',
        auditRef,
      });
      touched.push(item.product_id);
      left = 0;
    }
  }
  return { restocked: touched.length };
}

// ------------------------------------------------------------------
// Branch stock primitives used by POS / receiving / transfers / returns
// ------------------------------------------------------------------

export async function deductBranchSale(
  tx: Prisma.TransactionClient,
  input: {
    branchId: number;
    productId: number;
    quantity: number;
    referenceType: string;
    referenceId: number;
    actorUserId?: number | null;
    isDemo?: boolean;
    demoBatchId?: string | null;
  },
): Promise<MovementResult> {
  const bal = await tx.locationInventory.findUnique({
    where: { branch_id_product_id: { branch_id: input.branchId, product_id: input.productId } },
  });
  if (!bal) {
    throw createError(404, 'PRODUCT_NOT_STOCKED', `Product #${input.productId} is not stocked at branch #${input.branchId}`);
  }
  if (!canDeductAvailable(bal.on_hand, bal.reserved, input.quantity, bal.damaged)) {
    throw createError(
      409,
      'INSUFFICIENT_LOCATION_STOCK',
      `Only ${locationAvailable(bal.on_hand, bal.reserved, bal.damaged)} available at branch #${input.branchId} for product #${input.productId}`,
    );
  }
  const result = await applyLocationMovement(tx, {
    branchId: input.branchId,
    productId: input.productId,
    movementType: input.referenceType === 'pos_transaction' ? 'POS_SALE' : 'ONLINE_SALE',
    field: 'on_hand',
    delta: -input.quantity,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    actorUserId: input.actorUserId ?? null,
    reason: input.referenceType === 'pos_transaction' ? 'POS sale' : 'Online sale — branch deduct',
    isDemo: input.isDemo,
    demoBatchId: input.demoBatchId ?? null,
  });
  // POS owns its aggregate deduct too (online payment path does it in
  // decrementOrderStock) — keep products.stock equal to Σ available.
  const product = await tx.product.findUnique({ where: { id: input.productId }, select: { stock: true } });
  if (product) {
    const guard = await tx.product.updateMany({
      where: { id: input.productId, stock: { gte: input.quantity } },
      data: { stock: { decrement: input.quantity } },
    });
    if (guard.count === 0) {
      // Aggregate drift — reconcile from location truth rather than fail a
      // sale the branch already validated. Recorded as a CORRECTION below.
      await syncAggregateStock(tx, [input.productId]);
      await tx.locationInventoryMovement.create({
        data: withTenantId({
          branch_id: input.branchId,
          product_id: input.productId,
          movement_type: 'CORRECTION',
          quantity: 0,
          quantity_before: Number(product.stock ?? 0),
          quantity_after: 0,
          field: 'on_hand',
          reference_type: input.referenceType,
          reference_id: input.referenceId,
          reason: 'Aggregate products.stock drifted below branch sale — reconciled from location truth',
          audit_ref: newAuditRef('CORRECTION'),
          is_demo: input.isDemo ?? false,
          demo_batch_id: input.demoBatchId ?? null,
        }),
      });
    } else {
      await tx.productInventory.updateMany({
        where: { product_id: input.productId },
        data: { quantity: { decrement: input.quantity }, available: { decrement: input.quantity } },
      }).catch(() => undefined);
      await tx.productInventoryTransaction.create({
        data: withTenantId({
          product_id: input.productId,
          type: 'OUT',
          quantity: input.quantity,
          balance_before: Number(product.stock ?? 0),
          balance_after: Number(product.stock ?? 0) - input.quantity,
          reference: `${input.referenceType}:${input.referenceId}`,
          note: `POS omnichannel deduct at branch #${input.branchId}`,
        }),
      }).catch(() => undefined);
    }
  }
  await appendRealtimeEvent(tx, {
    eventType: 'inventory.stock_changed',
    entityType: 'location_inventory',
    entityId: input.branchId,
    tenantAudience: true,
    roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'VENDOR'],
    payload: {
      productId: input.productId,
      branchId: input.branchId,
      quantity: -input.quantity,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
      version: new Date().toISOString(),
    },
  });
  return result;
}

export async function creditBranchStock(
  tx: Prisma.TransactionClient,
  input: {
    branchId: number;
    productId: number;
    quantity: number;
    movementType: RetailMovementType;
    referenceType?: string;
    referenceId?: number | null;
    actorUserId?: number | null;
    reason?: string;
    syncAggregate?: boolean;
    isDemo?: boolean;
    demoBatchId?: string | null;
  },
): Promise<MovementResult> {
  const result = await applyLocationMovement(tx, {
    branchId: input.branchId,
    productId: input.productId,
    movementType: input.movementType,
    field: 'on_hand',
    delta: input.quantity,
    referenceType: input.referenceType,
    referenceId: input.referenceId,
    actorUserId: input.actorUserId ?? null,
    reason: input.reason,
    createIfMissing: { onHand: 0 },
    isDemo: input.isDemo,
    demoBatchId: input.demoBatchId ?? null,
  });
  if (input.syncAggregate !== false) {
    await syncAggregateStock(tx, [input.productId]);
  }
  await appendRealtimeEvent(tx, {
    eventType: 'inventory.stock_received',
    entityType: 'location_inventory',
    entityId: input.branchId,
    tenantAudience: true,
    roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'VENDOR'],
    payload: { productId: input.productId, branchId: input.branchId, quantity: input.quantity, movementType: input.movementType, version: new Date().toISOString() },
  });
  return result;
}

/** Public availability read used by storefront + POS + dashboards. */
export async function readBranchAvailability(
  dbtx: Dbtx,
  input: { vendorId?: number; branchId?: number; productIds?: number[] },
): Promise<Array<{ branch_id: number; product_id: number; on_hand: number; reserved: number; damaged: number; available: number; cost_price: unknown }>> {
  const rows = await dbtx.locationInventory.findMany({
    where: {
      ...(input.branchId ? { branch_id: input.branchId } : {}),
      ...(input.productIds ? { product_id: { in: input.productIds } } : {}),
      ...(input.vendorId ? { branch: { store: { vendor_id: input.vendorId } } } : {}),
    },
    include: { branch: { select: { store: { select: { vendor_id: true } } } } },
  });
  return rows.map((r) => ({
    branch_id: r.branch_id,
    product_id: r.product_id,
    on_hand: r.on_hand,
    reserved: r.reserved,
    damaged: r.damaged,
    available: locationAvailable(r.on_hand, r.reserved, r.damaged),
    cost_price: r.cost_price,
  }));
}

/** Vendor-scoped availability read (HTTP entry point). */
export async function readAvailabilityForVendor(
  vendorId: number,
  opts: { branchId?: number; productIds?: number[] } = {},
): Promise<Awaited<ReturnType<typeof readBranchAvailability>>> {
  return withTenantContext(retailServiceContext(), async (dbtx) =>
    readBranchAvailability(dbtx, { vendorId, ...opts }),
  );
}

/** Online-channel availability: Σ available across the vendor's active fulfilment branches. */
export async function onlineAvailableForProducts(
  dbtx: Dbtx,
  vendorId: number,
  productIds: number[],
): Promise<Map<number, number>> {
  const rows = await dbtx.locationInventory.findMany({
    where: {
      product_id: { in: productIds },
      branch: { store: { vendor_id: vendorId, status: 'ACTIVE' }, status: 'ACTIVE', online_fulfilment: true },
    },
    select: { product_id: true, on_hand: true, reserved: true, damaged: true },
  });
  const sums = new Map<number, number>();
  for (const r of rows) {
    sums.set(r.product_id, (sums.get(r.product_id) ?? 0) + locationAvailable(r.on_hand, r.reserved, r.damaged));
  }
  return sums;
}

/**
 * Background reconciliation (Test 12): recompute aggregates for every retail
 * product and expire stale reservations. Returns what changed so the job can
 * alert on drift without duplicating any transaction.
 */
export async function reconcileRetailInventory(
  opts: { expiredReservationTtlMinutes?: number } = {},
): Promise<{ productsReconciled: number; reservationsExpired: number; driftFound: number }> {
  return withTenantContext(retailServiceContext(), async (dbtx) => {
    const prisma = dbtx;
    const now = new Date();
    const expired = await prisma.stockReservation.updateMany({
      where: { status: 'RESERVED', expires_at: { lte: now } },
      data: { status: 'EXPIRED', released_at: now },
    });
    // Release expired holds so availability returns to the floor.
    const expiredRows = await prisma.stockReservation.findMany({
      where: { status: 'EXPIRED', released_at: now },
    });
    for (const r of expiredRows) {
      await prisma.locationInventory.updateMany({
        where: { branch_id: r.branch_id, product_id: r.product_id, reserved: { gte: r.quantity } },
        data: { reserved: { decrement: r.quantity }, updated_at: now },
      });
      await prisma.locationInventoryMovement.create({
        data: withTenantId({
          branch_id: r.branch_id,
          product_id: r.product_id,
          movement_type: 'RESERVATION_RELEASE',
          quantity: 0,
          quantity_before: r.quantity,
          quantity_after: 0,
          field: 'reserved',
          reference_type: r.order_id ? 'order' : 'reservation',
          reference_id: r.order_id ?? r.id,
          reason: 'Reservation expired — reconciliation released the hold',
          audit_ref: newAuditRef('EXPIRY'),
          // Stamp the tenant of the reservation itself: this routine runs under
          // a system context (tenant GUC NULL), and without this the ledger row
          // would be invisible to tenant-scoped reads (verified live 2026-10-31).
          tenant_id: r.tenant_id,
        }),
      });
    }

    const balances = await prisma.locationInventory.findMany({
      select: { product_id: true, on_hand: true, reserved: true, damaged: true },
    });
    const sums = new Map<number, number>();
    for (const b of balances) {
      sums.set(b.product_id, (sums.get(b.product_id) ?? 0) + locationAvailable(b.on_hand, b.reserved, b.damaged));
    }
    let drift = 0;
    const ids = [...sums.keys()];
    for (let i = 0; i < ids.length; i += 200) {
      const chunk = ids.slice(i, i + 200);
      const products = await prisma.product.findMany({
        where: { id: { in: chunk } },
        select: { id: true, stock: true },
      });
      for (const p of products) {
        if (Number(p.stock) !== (sums.get(p.id) ?? 0)) drift += 1;
      }
      await syncAggregateStock(prisma, chunk);
    }
    return { productsReconciled: ids.length, reservationsExpired: expired.count, driftFound: drift };
  });
}
