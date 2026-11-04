// ============================================================
// WMPC POS engine — product lookup, checkout (idempotent, offline-
// aware), returns/refunds, receipts, hardware self-tests.
// ============================================================

import { PrismaClient, type Prisma } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { appendRealtimeEvent } from '../realtimeEvent.service.js';
import {
  cashierCan,
  guessBarcodeFormat,
  hardwareTestGuidance,
  newPosRefundNumber,
  newPosTransactionNumber,
  newRetailReturnNumber,
  offlineIdempotencyKey,
  onlineIdempotencyKey,
  validatePosPayments,
  computePosTotals,
  type PosPaymentMethod,
} from './retailTypes.js';
import {
  creditBranchStock,
  deductBranchSale,
  retailServiceContext,
} from './retailInventory.service.js';
import { retailUserContext, resolveRetailUserTenant } from './retailStores.service.js';

export interface PosLineInput {
  productId?: number;
  sku?: string;
  barcode?: string;
  quantity: number;
  discount?: number;
  taxRatePct?: number;
}

export interface PosCheckoutInput {
  cashierUserId: number;
  terminalId: number;
  clientTxnId: string;
  offline?: boolean;
  lines: PosLineInput[];
  payments: Array<{ method: PosPaymentMethod; amount: number; reference?: string }>;
  cartDiscount?: number;
  shiftId?: number;
  customerId?: number;
  allowPartial?: boolean;
}

export interface ResolvedLine {
  productId: number;
  name: string;
  sku: string | null;
  barcode: string | null;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRatePct: number;
  stockAvailable: number;
}

/**
 * Resolve one POS line by product id / SKU / barcode against the vendor
 * catalogue. Barcodes resolve through product_barcodes first, then
 * product_variations.barcode, then products.sku — nothing is inferred.
 */
export async function lookupSaleableProduct(
  dbtx: PrismaClient,
  input: { vendorId: number; branchId?: number; productId?: number; sku?: string; barcode?: string },
): Promise<{
  productId: number;
  name: string;
  sku: string | null;
  barcode: string | null;
  price: number;
  salePrice: number | null;
  taxClass: string;
  stockAvailable: number | null;
}> {
  const { locationAvailable } = await import('./retailTypes.js');
  let product: {
    id: number;
    name: string;
    sku: string | null;
    price: unknown;
    sale_price: unknown;
    tax_class: string;
    status: string;
  } | null = null;
  let barcode: string | null = null;

  if (input.productId) {
    product = await dbtx.product.findFirst({
      where: { id: input.productId, vendor_id: input.vendorId },
      select: { id: true, name: true, sku: true, price: true, sale_price: true, tax_class: true, status: true },
    });
  } else if (input.barcode) {
    const code = input.barcode.trim();
    const barcodeRow = await dbtx.productBarcode.findFirst({
      where: { code, product: { vendor_id: input.vendorId } },
      include: { product: { select: { id: true, name: true, sku: true, price: true, sale_price: true, tax_class: true, status: true } } },
    });
    if (barcodeRow) {
      product = barcodeRow.product;
      barcode = barcodeRow.code;
    } else {
      const variation = await dbtx.productVariation.findFirst({
        where: { barcode: code, product: { vendor_id: input.vendorId } },
        include: { product: { select: { id: true, name: true, sku: true, price: true, sale_price: true, tax_class: true, status: true } } },
      });
      if (variation) {
        product = variation.product;
        barcode = variation.barcode;
      } else {
        const bySku = await dbtx.product.findFirst({
          where: { OR: [{ sku: code }, { sku: code.toUpperCase() }], vendor_id: input.vendorId },
          select: { id: true, name: true, sku: true, price: true, sale_price: true, tax_class: true, status: true },
        });
        product = bySku;
        if (bySku) barcode = code;
      }
    }
  } else if (input.sku) {
    product = await dbtx.product.findFirst({
      where: { OR: [{ sku: input.sku }, { sku: input.sku.toUpperCase() }], vendor_id: input.vendorId },
      select: { id: true, name: true, sku: true, price: true, sale_price: true, tax_class: true, status: true },
    });
  }

  if (!product) {
    throw createError(404, 'PRODUCT_NOT_FOUND', input.barcode ? `Unknown barcode ${input.barcode} — search the catalogue or add the product` : 'Product not found');
  }
  if (product.status !== 'ACTIVE' && product.status !== 'PUBLISHED' && product.status !== 'APPROVED') {
    throw createError(409, 'PRODUCT_NOT_SALEABLE', `Product “${product.name}” is not active (${product.status})`);
  }

  let stockAvailable: number | null = null;
  if (input.branchId) {
    const bal = await dbtx.locationInventory.findUnique({
      where: { branch_id_product_id: { branch_id: input.branchId, product_id: product.id } },
    });
    stockAvailable = bal ? locationAvailable(bal.on_hand, bal.reserved, bal.damaged) : 0;
  }

  const primaryBarcode = barcode
    ? { code: barcode }
    : await dbtx.productBarcode.findFirst({ where: { product_id: product.id, is_primary: true }, select: { code: true } });

  return {
    productId: product.id,
    name: product.name,
    sku: product.sku,
    barcode: primaryBarcode?.code ?? null,
    price: Number(product.price),
    salePrice: product.sale_price === null ? null : Number(product.sale_price),
    taxClass: product.tax_class,
    stockAvailable,
  };
}

/** Vendor-controlled POS price: store-specific override via region pricing
 *  is respected when present; otherwise active sale_price wins, then price. */
export function resolvePosPrice(lookup: { price: number; salePrice: number | null }, override?: number): number {
  if (typeof override === 'number' && override >= 0) return override;
  if (lookup.salePrice !== null && lookup.salePrice >= 0) return lookup.salePrice;
  return lookup.price;
}

function taxRateForClass(taxClass: string): number {
  // Nigeria VAT default 7.5%; ZERO-rated/exempt classes charge nothing.
  if (taxClass === 'ZERO' || taxClass === 'EXEMPT') return 0;
  if (taxClass === 'REDUCED') return 5;
  return 7.5;
}

async function loadCashierContext(dbtx: PrismaClient, cashierUserId: number, terminalId: number) {
  const cashier = await dbtx.cashierProfile.findUnique({
    where: { user_id: cashierUserId },
    include: { branch: { include: { store: true } }, terminal: true },
  });
  if (!cashier || cashier.status !== 'ACTIVE') {
    throw createError(403, 'CASHIER_INACTIVE', 'Cashier profile missing or suspended');
  }
  if (cashier.branch.store.status !== 'ACTIVE' || !cashier.branch.store.pos_enabled) {
    throw createError(409, 'STORE_POS_DISABLED', 'Store is inactive or POS is disabled');
  }
  const terminal = await dbtx.posTerminal.findFirst({
    where: { id: terminalId, store_id: cashier.store_id },
  });
  if (!terminal || terminal.status !== 'ACTIVE') {
    throw createError(403, 'TERMINAL_DISABLED', 'Terminal is suspended, revoked or unknown');
  }
  if (terminal.branch_id !== cashier.branch_id) {
    throw createError(403, 'TERMINAL_BRANCH_MISMATCH', 'Terminal is not assigned to the cashier branch');
  }
  return { cashier, terminal };
}

/** HTTP entry point: resolve a POS product for the calling cashier. */
export async function lookupForCashier(
  cashierUserId: number,
  query: { productId?: number; sku?: string; barcode?: string },
) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const cashier = await prisma.cashierProfile.findUnique({
      where: { user_id: cashierUserId },
      include: { branch: { include: { store: true } } },
    });
    if (!cashier || cashier.status !== 'ACTIVE') {
      throw createError(403, 'CASHIER_REQUIRED', 'POS lookup requires an active cashier profile');
    }
    const found = await lookupSaleableProduct(prisma, {
      vendorId: cashier.branch.store.vendor_id,
      branchId: cashier.branch_id,
      productId: query.productId,
      sku: query.sku,
      barcode: query.barcode,
    });
    return { ...found, unitPrice: resolvePosPrice(found), barcodeFormat: found.barcode ? guessBarcodeFormat(found.barcode) : null };
  });
}

/**
 * Complete a POS sale. Idempotent on (terminal, clientTxnId): a replay —
 * online double-tap or offline queue resync — returns the original
 * transaction without deducting stock twice.
 */
export async function posCheckout(input: PosCheckoutInput) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const idempotencyKey = input.offline
      ? offlineIdempotencyKey(input.terminalId, input.clientTxnId)
      : onlineIdempotencyKey(input.terminalId, input.clientTxnId);

    const replay = await prisma.posTransaction.findUnique({
      where: { idempotency_key: idempotencyKey },
      include: { items: true, payments: true },
    });
    if (replay) return { transaction: replay, replay: true };

    const { cashier, terminal } = await loadCashierContext(prisma, input.cashierUserId, input.terminalId);
    const vendorId = cashier.branch.store.vendor_id;
    if (input.offline && !terminal.enable_offline) {
      throw createError(409, 'OFFLINE_DISABLED', 'Offline sales are disabled on this terminal');
    }

    // Resolve lines against THIS branch's catalogue + stock.
    const resolved: ResolvedLine[] = [];
    for (const line of input.lines) {
      if (!line.quantity || line.quantity <= 0) throw createError(400, 'INVALID_QUANTITY', 'Line quantity must be positive');
      const found = await lookupSaleableProduct(prisma, {
        vendorId,
        branchId: cashier.branch_id,
        productId: line.productId,
        sku: line.sku,
        barcode: line.barcode,
      });
      const unitPrice = resolvePosPrice(found);
      resolved.push({
        productId: found.productId,
        name: found.name,
        sku: found.sku,
        barcode: found.barcode,
        quantity: line.quantity,
        unitPrice,
        discount: Math.max(0, line.discount ?? 0),
        taxRatePct: line.taxRatePct ?? taxRateForClass(found.taxClass),
        stockAvailable: found.stockAvailable ?? 0,
      });
    }

    const totals = computePosTotals(
      resolved.map((l) => ({ unitPrice: l.unitPrice, quantity: l.quantity, discount: l.discount, taxRatePct: l.taxRatePct })),
      input.cartDiscount ?? 0,
    );
    const paymentCheck = validatePosPayments(totals.total, input.payments, { allowPartial: input.allowPartial });
    if (!paymentCheck.ok) {
      throw createError(400, paymentCheck.error ?? 'PAYMENT_INVALID', `Payment validation failed: ${paymentCheck.error ?? 'unknown'}`);
    }

    // Offline cash-only: card/bank lines stay PENDING until the provider
    // independently confirms them after sync — never presented as confirmed.
    const offline = input.offline === true;
    if (offline) {
      const nonCash = input.payments.filter((p) => p.method !== 'CASH');
      if (nonCash.length > 0) {
        throw createError(400, 'OFFLINE_CASH_ONLY', 'Offline mode supports cash payments only — card/bank must be confirmed online');
      }
      // Offline credit-risk cap: number of queued offline sales.
      const queued = await prisma.posTransaction.count({
        where: { terminal_id: terminal.id, offline: true, status: 'OFFLINE_PENDING' },
      });
      if (queued + 1 > terminal.offline_credit_limit) {
        throw createError(409, 'OFFLINE_LIMIT_REACHED', `Terminal offline queue limit (${terminal.offline_credit_limit}) reached — reconnect before selling`);
      }
    }

    // Optional open shift binding.
    let shiftId = input.shiftId ?? null;
    if (shiftId) {
      const shift = await prisma.posShift.findFirst({
        where: { id: shiftId, cashier_id: cashier.id, status: 'OPEN' },
      });
      if (!shift) throw createError(409, 'SHIFT_NOT_FOUND', 'Open shift not found for this cashier');
    } else {
      const openShift = await prisma.posShift.findFirst({
        where: { cashier_id: cashier.id, status: 'OPEN' },
        orderBy: { opened_at: 'desc' },
      });
      shiftId = openShift?.id ?? null;
    }

    const transactionNumber = newPosTransactionNumber();
    const created = await (async () => {
      const tx = prisma;
      // 1. Create the transaction row first so stock movements can reference it.
      const transaction = await tx.posTransaction.create({
        data: withTenantId({
          transaction_number: transactionNumber,
          idempotency_key: idempotencyKey,
          store_id: cashier.store_id,
          branch_id: cashier.branch_id,
          terminal_id: terminal.id,
          cashier_id: cashier.id,
          shift_id: shiftId,
          customer_user_id: input.customerId ?? null,
          status: offline ? 'OFFLINE_PENDING' : 'COMPLETED',
          offline,
          subtotal: totals.subtotal,
          discount_total: totals.discountTotal,
          tax_total: totals.taxTotal,
          total: totals.total,
          amount_paid: paymentCheck.paid,
          change_given: paymentCheck.change,
          receipt_payload: {
            lines: resolved.map((l) => ({
              productId: l.productId,
              name: l.name,
              sku: l.sku,
              barcode: l.barcode,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              discount: l.discount,
              taxRatePct: l.taxRatePct,
            })),
            totals,
            storeName: cashier.branch.store.name,
            branchName: cashier.branch.name,
            cashierName: cashier.name,
            terminalCode: terminal.code,
          } as never,
        }),
      });
      // 2. Deduct branch stock (guarded) for every line; aggregate synced inside.
      for (const line of resolved) {
        await deductBranchSale(tx, {
          branchId: cashier.branch_id,
          productId: line.productId,
          quantity: line.quantity,
          referenceType: 'pos_transaction',
          referenceId: transaction.id,
          actorUserId: input.cashierUserId,
        });
      }
      for (const line of resolved) {
        const net = line.unitPrice * line.quantity - line.discount;
        const tax = Math.round(net * (line.taxRatePct / 100) * 100) / 100;
        await tx.posTransactionItem.create({
          data: withTenantId({
            transaction_id: transaction.id,
            product_id: line.productId,
            product_name: line.name,
            sku: line.sku,
            barcode: line.barcode,
            quantity: line.quantity,
            unit_price: line.unitPrice,
            discount: line.discount,
            tax,
            total: Math.round((net + tax) * 100) / 100,
          }),
        });
      }
      for (const p of input.payments) {
        await tx.posPayment.create({
          data: withTenantId({
            transaction_id: transaction.id,
            method: p.method,
            amount: p.amount,
            reference: p.reference ?? null,
            status: offline ? 'PENDING' : p.method === 'CASH' || p.method === 'WALLET' ? 'CONFIRMED' : 'PENDING',
            confirmed_at: offline ? null : p.method === 'CASH' || p.method === 'WALLET' ? new Date() : null,
          }),
        });
      }
      if (shiftId && !offline) {
        const cashAmount = input.payments.filter((p) => p.method === 'CASH').reduce((s, p) => s + p.amount, 0);
        if (cashAmount > 0) {
          await tx.posCashMovement.create({
            data: withTenantId({
              shift_id: shiftId,
              transaction_id: transaction.id,
              type: 'SALE',
              amount: cashAmount - paymentCheck.change,
              method: 'CASH',
              reason: `Sale ${transactionNumber}`,
              actor_user_id: input.cashierUserId,
            }),
          });
        }
      }
      await tx.posTerminal.update({ where: { id: terminal.id }, data: { last_seen_at: new Date() } });
      if (!offline) {
        await appendRealtimeEvent(tx as never, {
          eventType: 'pos.transaction_completed',
          entityType: 'pos_transaction',
          entityId: transaction.id,
          tenantAudience: true,
          roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'VENDOR'],
          payload: {
            transactionNumber,
            branchId: cashier.branch_id,
            terminalId: terminal.id,
            total: totals.total,
            productIds: resolved.map((l) => l.productId),
            version: transaction.created_at.toISOString(),
          },
        });
      }
      return tx.posTransaction.findUniqueOrThrow({
        where: { id: transaction.id },
        include: { items: true, payments: true },
      });
    })();
    return { transaction: created, replay: false };
  });
}

/** Cashier-initiated void of an OPEN offline-pending transaction (before sync). */
export async function cancelPosTransaction(input: { cashierUserId: number; transactionId: number; reason?: string }) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const cashier = await prisma.cashierProfile.findUnique({ where: { user_id: input.cashierUserId } });
    if (!cashier) throw createError(404, 'CASHIER_NOT_FOUND', 'Cashier not found');
    if (!cashierCan(cashier.permission_level, 'void_transaction') && cashier.permission_level !== 'CASHIER') {
      // CASHIERs may void only their own OFFLINE_PENDING transactions.
    }
    const txn = await prisma.posTransaction.findFirst({
      where: { id: input.transactionId, cashier_id: cashier.id },
      include: { items: true },
    });
    if (!txn) throw createError(404, 'TRANSACTION_NOT_FOUND', 'Transaction not found');
    if (txn.status !== 'OFFLINE_PENDING') {
      throw createError(409, 'NOT_CANCELLABLE', 'Only offline-pending transactions can be voided at the terminal');
    }
    const cancelled = await (async () => {
      const tx = prisma;
      const claimed = await tx.posTransaction.updateMany({
        where: { id: txn.id, status: 'OFFLINE_PENDING' },
        data: { status: 'CANCELLED' },
      });
      if (claimed.count === 0) throw createError(409, 'STATE_CHANGED', 'Transaction already changed — refresh');
      for (const item of txn.items) {
        await creditBranchStock(tx, {
          branchId: txn.branch_id,
          productId: item.product_id,
          quantity: item.quantity,
          movementType: 'CORRECTION',
          referenceType: 'pos_transaction_void',
          referenceId: txn.id,
          actorUserId: input.cashierUserId,
          reason: input.reason ?? 'Offline pending sale voided before sync',
        });
      }
      return tx.posTransaction.findUniqueOrThrow({ where: { id: txn.id } });
    })();
    return cancelled;
  });
}

/**
 * Offline queue sync: replay queued transactions idempotently. Each queued
 * item carries the same clientTxnId it was created with — the unique
 * idempotency key makes the replay a no-op if it already landed.
 */
export async function syncOfflineTransactions(input: { cashierUserId?: number; deviceTokenTerminalId?: number; terminalId: number }) {
  // Read phase: a short tenant-scoped read that commits before any replay —
  // the queue itself never mutates stock, so a failed item cannot roll it back.
  const pending = await withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    return prisma.posTransaction.findMany({
      where: { terminal_id: input.terminalId, offline: true, status: 'OFFLINE_PENDING' },
      include: { items: true, payments: true },
      orderBy: { created_at: 'asc' },
    });
  });
  const synced: number[] = [];
  const needsReview: number[] = [];
  for (const txn of pending) {
    // Each queued item replays in its OWN tenant transaction: Postgres aborts
    // a transaction on its first failed statement, so one bad item must not
    // poison the rest of the queue — the NEEDS_REVIEW marker has to land even
    // after a sibling statement failed. The unique idempotency_key makes a
    // replay of an already-landed item a no-op (claimed.count === 0).
    try {
      const updated = await withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
        const prisma = dbtx as unknown as PrismaClient;
        const claimed = await prisma.posTransaction.updateMany({
          where: { id: txn.id, status: 'OFFLINE_PENDING' },
          data: { status: 'SYNCED', synced_at: new Date() },
        });
        if (claimed.count === 0) return null;
        for (const p of txn.payments) {
          // Cash was already recorded; card/bank stay PENDING until the
          // provider confirms — offline must never fake a confirmation.
          if (p.method === 'CASH' || p.method === 'WALLET') {
            await prisma.posPayment.update({ where: { id: p.id }, data: { status: 'CONFIRMED', confirmed_at: new Date() } });
          }
        }
        await appendRealtimeEvent(prisma as never, {
          eventType: 'pos.transaction_completed',
          entityType: 'pos_transaction',
          entityId: txn.id,
          tenantAudience: true,
          roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN', 'VENDOR'],
          payload: { transactionNumber: txn.transaction_number, synced: true, offline: true, version: new Date().toISOString() },
        });
        return prisma.posTransaction.findUnique({ where: { id: txn.id } });
      });
      if (updated) synced.push(txn.id);
    } catch {
      needsReview.push(txn.id);
      await withTenantContext(getServiceContext('retail.pos'), async (dbtx) =>
        (dbtx as unknown as PrismaClient).posTransaction
          .updateMany({ where: { id: txn.id, status: 'OFFLINE_PENDING' }, data: { status: 'NEEDS_REVIEW' } }),
      ).catch(() => undefined);
    }
  }
  return { synced, needsReview, pendingCount: pending.length };
}

// ------------------------------------------------------------------
// Returns & refunds
// ------------------------------------------------------------------

export async function createPosReturn(input: {
  actorUserId: number;
  posTransactionId?: number;
  orderId?: number;
  branchId?: number;
  type?: 'RETURN' | 'EXCHANGE';
  reason: string;
  items: Array<{ product_id: number; quantity: number; posTransactionItemId?: number }>;
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const actor = await prisma.cashierProfile.findUnique({
      where: { user_id: input.actorUserId },
      include: { branch: { include: { store: true } } },
    });
    // Vendor managers may also process returns without a cashier profile.
    const actorUser = await prisma.user.findUnique({ where: { id: input.actorUserId }, select: { role: { select: { name: true } } } });
    const isVendor = actorUser?.role?.name === 'VENDOR' || actorUser?.role?.name === 'SUPER_ADMIN' || actorUser?.role?.name === 'ADMIN';
    if (!isVendor && (!actor || !cashierCan(actor.permission_level, 'process_return'))) {
      throw createError(403, 'FORBIDDEN', 'Returns require SUPERVISOR/MANAGER cashier permission or vendor access');
    }
    const branchId = input.branchId ?? actor?.branch_id;
    if (!branchId) throw createError(400, 'BRANCH_REQUIRED', 'Branch is required for a return');

    const branch = await prisma.retailBranch.findFirst({
      where: { id: branchId, store: { vendor_id: { not: 0 } } },
      include: { store: true },
    });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
    const vendorId = branch.store.vendor_id;

    let txn: Prisma.PosTransactionGetPayload<{ include: { items: true } }> | null = null;
    if (input.posTransactionId) {
      txn = await prisma.posTransaction.findFirst({
        where: { id: input.posTransactionId, branch_id: branchId },
        include: { items: true },
      });
      if (!txn) throw createError(404, 'TRANSACTION_NOT_FOUND', 'POS transaction not found at this branch');
    }

    const returnNumber = newRetailReturnNumber();
    let refundTotal = 0;
    const itemRows: Array<Record<string, unknown>> = [];
    for (const item of input.items) {
      if (item.quantity <= 0) throw createError(400, 'INVALID_QUANTITY', 'Return quantity must be positive');
      let unitPrice = 0;
      let productName = `Product #${item.product_id}`;
      let txnItemId: number | null = null;
      if (txn) {
        const line = txn.items.find((i) => i.product_id === item.product_id);
        if (!line) throw createError(409, 'ITEM_NOT_ON_RECEIPT', `Product #${item.product_id} was not sold on this transaction`);
        const alreadyReturned = line.returned_quantity;
        if (alreadyReturned + item.quantity > line.quantity) {
          throw createError(409, 'RETURN_EXCEEDS_SOLD', 'Return quantity exceeds the sold quantity minus prior returns');
        }
        unitPrice = Number(line.unit_price);
        productName = line.product_name;
        txnItemId = line.id;
        refundTotal += unitPrice * item.quantity;
        await prisma.posTransactionItem.update({
          where: { id: line.id },
          data: { returned_quantity: { increment: item.quantity } },
        });
      } else {
        const product = await prisma.product.findFirst({ where: { id: item.product_id, vendor_id: vendorId } });
        if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found for this vendor');
        unitPrice = Number(product.sale_price ?? product.price);
        productName = product.name;
        refundTotal += unitPrice * item.quantity;
      }
      itemRows.push({
        pos_transaction_item_id: txnItemId,
        product_id: item.product_id,
        product_name: productName,
        quantity: item.quantity,
        unit_price: unitPrice,
        total: unitPrice * item.quantity,
      });
    }

    const retailReturn = await prisma.retailReturn.create({
      data: withTenantId({
        return_number: returnNumber,
        vendor_id: vendorId,
        branch_id: branchId,
        pos_transaction_id: input.posTransactionId ?? null,
        order_id: input.orderId ?? null,
        requested_by: input.actorUserId,
        type: input.type ?? 'RETURN',
        reason: input.reason,
        status: 'REQUESTED',
        refund_total: refundTotal,
        audit_history: [{ action: 'REQUESTED', actor: input.actorUserId, timestamp: new Date().toISOString(), note: input.reason }] as never,
      }),
    });
    for (const row of itemRows) {
      await prisma.retailReturnItem.create({ data: withTenantId({ ...row, return_id: retailReturn.id } as never) });
    }
    if (txn && txn.status === 'COMPLETED') {
      await prisma.posTransaction.update({
        where: { id: txn.id },
        data: { status: 'PARTIALLY_REFUNDED' },
      });
    }
    return retailReturn;
  });
}

export async function approvePosReturn(input: { actorUserId: number; returnId: number; approve: boolean; note?: string }) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const ret = await prisma.retailReturn.findUnique({ where: { id: input.returnId }, include: { items: true } });
    if (!ret) throw createError(404, 'RETURN_NOT_FOUND', 'Return not found');
    if (ret.status !== 'REQUESTED') throw createError(409, 'INVALID_STATE', `Return is ${ret.status}`);
    if (!input.approve) {
      return prisma.retailReturn.update({
        where: { id: ret.id },
        data: {
          status: 'REJECTED',
          audit_history: [
            ...(ret.audit_history as unknown[]),
            { action: 'REJECTED', actor: input.actorUserId, timestamp: new Date().toISOString(), note: input.note ?? null },
          ] as never,
        },
      });
    }
    return prisma.retailReturn.update({
      where: { id: ret.id },
      data: {
        status: 'APPROVED',
        approved_by: input.actorUserId,
        approved_at: new Date(),
        audit_history: [
          ...(ret.audit_history as unknown[]),
          { action: 'APPROVED', actor: input.actorUserId, timestamp: new Date().toISOString(), note: input.note ?? null },
        ] as never,
      },
    });
  });
}

export async function inspectAndRestockReturn(input: {
  actorUserId: number;
  returnId: number;
  resalable: boolean;
  inspectionNotes?: string;
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const ret = await prisma.retailReturn.findUnique({ where: { id: input.returnId }, include: { items: true } });
    if (!ret) throw createError(404, 'RETURN_NOT_FOUND', 'Return not found');
    if (!['APPROVED', 'INSPECTED'].includes(ret.status)) {
      throw createError(409, 'INVALID_STATE', `Return must be APPROVED before inspection (is ${ret.status})`);
    }
    const updated = await (async () => {
      const tx = prisma;
      // ONLY resalable goods return to available stock (Phase 14 rule).
      if (input.resalable) {
        for (const item of ret.items) {
          await creditBranchStock(tx, {
            branchId: ret.branch_id,
            productId: item.product_id,
            quantity: item.quantity,
            movementType: 'CUSTOMER_RETURN',
            referenceType: 'retail_return',
            referenceId: ret.id,
            actorUserId: input.actorUserId,
            reason: 'Inspected and approved resalable — restocked',
          });
          await tx.retailReturnItem.update({ where: { id: item.id }, data: { restocked: true } });
        }
      } else {
        // Damaged/unsellable: record as damaged at the branch, never available.
        const { applyLocationMovement } = await import('./retailInventory.service.js');
        for (const item of ret.items) {
          await applyLocationMovement(tx, {
            branchId: ret.branch_id,
            productId: item.product_id,
            movementType: 'DAMAGED',
            field: 'damaged',
            delta: item.quantity,
            referenceType: 'retail_return',
            referenceId: ret.id,
            actorUserId: input.actorUserId,
            reason: input.inspectionNotes ?? 'Returned goods not resalable',
            createIfMissing: { onHand: 0 },
          });
        }
      }
      return tx.retailReturn.update({
        where: { id: ret.id },
        data: {
          status: input.resalable ? 'RESTOCKED' : 'INSPECTED',
          resalable: input.resalable,
          inspection_notes: input.inspectionNotes ?? null,
          audit_history: [
            ...(ret.audit_history as unknown[]),
            {
              action: input.resalable ? 'RESTOCKED' : 'INSPECTED_NOT_RESALABLE',
              actor: input.actorUserId,
              timestamp: new Date().toISOString(),
              note: input.inspectionNotes ?? null,
            },
          ] as never,
        },
      });
    })();
    return updated;
  });
}

export async function processPosRefund(input: {
  actorUserId: number;
  returnId: number;
  method: PosPaymentMethod;
  providerReference?: string;
  /** Simulated/demo confirmations only — real gateways confirm server-side. */
  simulatedConfirm?: boolean;
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const ret = await prisma.retailReturn.findUnique({ where: { id: input.returnId } });
    if (!ret) throw createError(404, 'RETURN_NOT_FOUND', 'Return not found');
    if (!['APPROVED', 'INSPECTED', 'RESTOCKED'].includes(ret.status)) {
      throw createError(409, 'INVALID_STATE', `Return must be approved/inspected before refund (is ${ret.status})`);
    }
    const actor = await prisma.cashierProfile.findUnique({ where: { user_id: input.actorUserId } });
    const actorUser = await prisma.user.findUnique({ where: { id: input.actorUserId }, select: { role: { select: { name: true } } } });
    const isVendor = actorUser?.role?.name === 'VENDOR' || actorUser?.role?.name === 'SUPER_ADMIN' || actorUser?.role?.name === 'ADMIN';
    if (!isVendor && !cashierCan(actor?.permission_level ?? 'CASHIER', 'approve_refund') && !cashierCan(actor?.permission_level ?? 'CASHIER', 'process_return')) {
      throw createError(403, 'FORBIDDEN', 'Refund processing requires elevated permission');
    }
    if (Number(ret.refund_total) <= 0) throw createError(400, 'NOTHING_TO_REFUND', 'Refund total is zero');

    const refundNumber = newPosRefundNumber();
    const confirmed = input.method === 'CASH' || input.simulatedConfirm === true;
    const refund = await prisma.retailRefund.create({
      data: withTenantId({
        refund_number: refundNumber,
        return_id: ret.id,
        pos_transaction_id: ret.pos_transaction_id,
        order_id: ret.order_id,
        vendor_id: ret.vendor_id,
        branch_id: ret.branch_id,
        method: input.method,
        amount: ret.refund_total,
        status: confirmed ? 'CONFIRMED' : 'PENDING',
        provider_reference: input.providerReference ?? null,
        confirmed_at: confirmed ? new Date() : null,
        processed_by: input.actorUserId,
      }),
    });
    await prisma.retailReturn.update({
      where: { id: ret.id },
      data: {
        status: confirmed ? 'REFUNDED' : ret.status,
        refund_method: input.method,
        refunded_at: confirmed ? new Date() : null,
        audit_history: [
          ...(ret.audit_history as unknown[]),
          { action: 'REFUND_' + (confirmed ? 'CONFIRMED' : 'PENDING'), actor: input.actorUserId, timestamp: new Date().toISOString(), method: input.method },
        ] as never,
      },
    });
    if (confirmed && input.method === 'CASH') {
      const shift = await prisma.posShift.findFirst({
        where: { cashier_id: actor?.id ?? 0, status: 'OPEN' },
      });
      if (shift) {
        await prisma.posCashMovement.create({
          data: withTenantId({
            shift_id: shift.id,
            transaction_id: ret.pos_transaction_id,
            type: 'REFUND',
            amount: Number(ret.refund_total),
            method: 'CASH',
            reason: `Refund ${refundNumber} for return ${ret.return_number}`,
            actor_user_id: input.actorUserId,
          }),
        });
      }
    }
    if (ret.pos_transaction_id) {
      const remaining = await prisma.posTransactionItem.aggregate({
        where: { transaction_id: ret.pos_transaction_id },
        _sum: { quantity: true, returned_quantity: true },
      });
      const fully = (remaining._sum.returned_quantity ?? 0) >= (remaining._sum.quantity ?? 0);
      await prisma.posTransaction.update({
        where: { id: ret.pos_transaction_id },
        data: { status: fully ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
      });
    }
    return refund;
  });
}

export async function searchReceipts(vendorId: number, query: { transactionNumber?: string; last4?: string; terminalId?: number; cashierId?: number; limit?: number }) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.posTransaction.findMany({
      where: {
        store: { vendor_id: vendorId },
        ...(query.transactionNumber ? { transaction_number: query.transactionNumber } : {}),
        ...(query.terminalId ? { terminal_id: query.terminalId } : {}),
        ...(query.cashierId ? { cashier_id: query.cashierId } : {}),
      },
      include: { items: true, payments: true, branch: { select: { id: true, name: true } } },
      orderBy: { created_at: 'desc' },
      take: Math.min(query.limit ?? 50, 200),
    });
  });
}

export async function listPosTransactions(vendorId: number, opts: { branchId?: number; terminalId?: number; cashierId?: number; status?: string; from?: Date; to?: Date; limit?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.posTransaction.findMany({
      where: {
        store: { vendor_id: vendorId },
        ...(opts.branchId ? { branch_id: opts.branchId } : {}),
        ...(opts.terminalId ? { terminal_id: opts.terminalId } : {}),
        ...(opts.cashierId ? { cashier_id: opts.cashierId } : {}),
        ...(opts.status ? { status: opts.status } : {}),
        ...(opts.from || opts.to
          ? {
              created_at: {
                ...(opts.from ? { gte: opts.from } : {}),
                ...(opts.to ? { lte: opts.to } : {}),
              },
            }
          : {}),
      },
      include: { items: true, payments: true, cashier: { select: { id: true, name: true } }, branch: { select: { id: true, name: true, code: true } }, terminal: { select: { id: true, name: true, code: true } } },
      orderBy: { created_at: 'desc' },
      take: Math.min(opts.limit ?? 100, 500),
    });
  });
}

// ------------------------------------------------------------------
// Hardware integrations
// ------------------------------------------------------------------

export async function recordHardwareTest(input: {
  vendorId: number;
  terminalId: number;
  deviceKind: string;
  connection?: string;
  brand?: string;
  model?: string;
  result: { ok: boolean; detail?: string; meta?: Record<string, unknown> };
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const terminal = await prisma.posTerminal.findFirst({
      where: { id: input.terminalId, store: { vendor_id: input.vendorId } },
    });
    if (!terminal) throw createError(404, 'TERMINAL_NOT_FOUND', 'Terminal not found');
    const status = input.result.ok ? 'CONNECTED' : 'ERROR';
    const data = {
      device_kind: input.deviceKind,
      connection: input.connection ?? 'BROWSER',
      brand: input.brand ?? null,
      model: input.model ?? null,
      status,
      last_test_at: new Date(),
      last_test_result: { ok: input.result.ok, detail: input.result.detail ?? null, ...(input.result.meta ?? {}) } as never,
    };
    const row = await prisma.hardwareIntegration.upsert({
      where: { terminal_id_device_kind: { terminal_id: terminal.id, device_kind: input.deviceKind } },
      create: withTenantId({ ...data, terminal_id: terminal.id }),
      update: data,
    });
    return { ...row, guidance: hardwareTestGuidance(input.deviceKind) };
  });
}

export async function listHardwareIntegrations(vendorId: number, terminalId?: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const rows = await dbtx.hardwareIntegration.findMany({
      where: { terminal: { store: { vendor_id: vendorId }, ...(terminalId ? { id: terminalId } : {}) } },
      include: { terminal: { select: { id: true, name: true, code: true } } },
      orderBy: { updated_at: 'desc' },
    });
    return rows.map((r) => ({ ...r, guidance: hardwareTestGuidance(r.device_kind) }));
  });
}

export { guessBarcodeFormat };
