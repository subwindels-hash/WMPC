// ============================================================
// WMPC — Pharmacy fulfilment (dispensing, cancellation, refunds)
//
// The order, payment, escrow and settlement remain the authoritative commerce
// records. This service adds the clinical/regulatory layer on top:
//   • a prescription-backed order can only be dispensed by authorised staff of
//     a verified pharmacy,
//   • every dispensed unit is traced to a batch and expiry date (FEFO),
//   • cancellation/refund state is recorded for the existing refund engine,
//   • the patient is notified with an opaque order reference only.
// ============================================================

import { NotificationChannel, NotificationType } from '@prisma/client';
import { withTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { notify } from '../notification.service.js';
import { allocateBatches, isPrescriptionMedicine } from './healthcareCompliance.js';
import { recordHealthcareAccess } from './healthcareAudit.service.js';
import { resolveAuthorisedStaff } from './healthcareProvider.service.js';
import { markPrescriptionDispensed } from './prescription.service.js';

const BATCH_TRACKED_TYPES = new Set(['PRESCRIPTION', 'PHARMACY_ONLY', 'OTC', 'CONTROLLED', 'VITAMIN']);

/** Customer view of their healthcare orders. No clinical content. */
export async function listMyPharmacyOrders(userId: number) {
  return withTenantContext(getServiceContext('healthcare.order.mine'), async (tx) => {
    // Pharmacy rows store no patient id (minimisation): ownership is derived
    // from the authoritative order row.
    const orders = await tx.order.findMany({
      where: { customer_id: userId },
      orderBy: { created_at: 'desc' },
      take: 100,
      select: { id: true, order_number: true, status: true, total_amount: true, currency: true, created_at: true },
    });
    const pharmacy = await tx.healthcarePharmacyOrder.findMany({
      where: { order_id: { in: orders.map((order) => order.id) } },
    });
    return orders.filter((order) => pharmacy.some((row) => row.order_id === order.id)).map((order) => {
      const record = pharmacy.find((row) => row.order_id === order.id)!;
      return {
        orderId: order.id,
        orderNumber: order.order_number,
        status: order.status,
        total: order.total_amount,
        currency: order.currency,
        createdAt: order.created_at,
        pharmacyStatus: record.dispense_status,
        pharmacistReview: record.pharmacist_review_status,
        deliveryMethod: record.delivery_method,
        prescriptionOnFile: Boolean(record.prescription_id),
        refundStatus: record.refund_status,
      };
    });
  });
}

/** Pharmacy-side queue: orders awaiting pharmacist review / dispensing. */
export async function listProviderPharmacyOrders(userId: number, status?: string) {
  return withTenantContext(getServiceContext('healthcare.order.provider'), async (tx) => {
    const staff = await tx.healthcareProviderStaff.findFirst({ where: { user_id: userId, is_active: true } });
    if (!staff) throw createError(403, 'NOT_AUTHORISED_CLINICAL_STAFF', 'Only provider staff may view pharmacy orders');
    const rows = await tx.healthcarePharmacyOrder.findMany({
      where: { provider_id: staff.provider_id, ...(status ? { dispense_status: status } : {}) },
      orderBy: { created_at: 'asc' },
      take: 100,
    });
    const orders = rows.length
      ? await tx.order.findMany({
          where: { id: { in: rows.map((row) => row.order_id) } },
          select: { id: true, order_number: true, status: true, total_amount: true, currency: true, shipping_address: true, created_at: true },
        })
      : [];
    return rows.map((row) => ({
      ...row,
      order: orders.find((order) => order.id === row.order_id) ?? null,
      // Clinical detail is fetched via the prescription review queue, not here.
    }));
  });
}

/**
 * Pharmacist dispensing review. Approving consumes stock from real batches and
 * records exactly which lot/expiry was supplied — the traceability a regulator
 * expects and a recall depends on.
 */
export async function reviewAndDispensePharmacyOrder(
  userId: number,
  orderId: number,
  input: {
    action: 'APPROVE' | 'REJECT' | 'HOLD' | 'DISPENSE';
    note?: string;
    deliveryMethod?: 'DELIVERY' | 'PICKUP' | 'COLD_CHAIN_COURIER';
  },
  meta: { ipAddress?: string | null; userAgent?: string | null; requestId?: string | null } = {},
) {
  return withTenantContext(getServiceContext('healthcare.order.dispense'), async (tx) => {
    const staff = await tx.healthcareProviderStaff.findFirst({ where: { user_id: userId, is_active: true } });
    if (!staff) throw createError(403, 'NOT_AUTHORISED_CLINICAL_STAFF', 'Only provider staff may dispense pharmacy orders');
    const record = await tx.healthcarePharmacyOrder.findUnique({ where: { order_id: orderId } });
    if (!record || record.provider_id !== staff.provider_id) {
      // An order belonging to another pharmacy is indistinguishable from a
      // missing one.
      throw createError(404, 'PHARMACY_ORDER_NOT_FOUND', 'Pharmacy order not found');
    }
    if (record.dispense_status === 'CANCELLED') {
      throw createError(409, 'ORDER_CANCELLED', 'A cancelled pharmacy order cannot be dispensed');
    }
    if (input.action === 'DISPENSE') {
      const authorised = await resolveAuthorisedStaff(userId, staff.provider_id, 'DISPENSE');
      if (record.pharmacist_review_status === 'PENDING') {
        throw createError(409, 'PHARMACIST_REVIEW_REQUIRED', 'A pharmacist must approve the order before dispensing');
      }
      if (record.pharmacist_review_status === 'REJECTED') {
        throw createError(409, 'PHARMACIST_REVIEW_REJECTED', 'This order was rejected at pharmacist review');
      }
      if (record.prescription_id) {
        const prescription = await tx.healthcarePrescription.findUnique({ where: { id: record.prescription_id } });
        if (!prescription || !['APPROVED', 'PARTIALLY_APPROVED'].includes(prescription.status)) {
          throw createError(409, 'PRESCRIPTION_NOT_APPROVED', 'The prescription attached to this order is not approved');
        }
      }

      const items = await tx.orderItem.findMany({ where: { order_id: orderId } });
      const medicines = await tx.healthcareMedicine.findMany({
        where: { product_id: { in: items.map((item) => item.product_id) } },
      });
      const now = new Date();
      for (const medicine of medicines) {
        if (!BATCH_TRACKED_TYPES.has(medicine.medicine_type)) continue;
        const orderItem = items.find((item) => item.product_id === medicine.product_id);
        if (!orderItem) continue;
        const batches = await tx.healthcareMedicineBatch.findMany({ where: { medicine_id: medicine.id } });
        const allocation = allocateBatches(batches, orderItem.quantity, now);
        if (!allocation.ok) {
          throw createError(409, 'INSUFFICIENT_VALID_STOCK', 'There is not enough unexpired stock to dispense this order', {
            productId: medicine.product_id,
            shortfall: allocation.shortfall,
          });
        }
        for (const alloc of allocation.allocations) {
          await tx.healthcareDispenseRecord.create({
            data: withTenantId({
              pharmacy_order_id: record.id,
              medicine_id: medicine.id,
              batch_id: alloc.batchId,
              batch_number: alloc.batchNumber,
              expiry_date: alloc.expiryDate,
              quantity: alloc.quantity,
              dispensed_by_user_id: userId,
            }),
          });
          await tx.healthcareMedicineBatch.update({
            where: { id: alloc.batchId },
            data: { quantity_available: { decrement: alloc.quantity } },
          });
        }
        // Mark depleted batches so they never appear as sellable again.
        await tx.healthcareMedicineBatch.updateMany({
          where: { medicine_id: medicine.id, quantity_available: { lte: 0 }, status: 'ACTIVE' },
          data: { status: 'DEPLETED' },
        });
      }
      const saved = await tx.healthcarePharmacyOrder.update({
        where: { id: record.id },
        data: {
          pharmacist_review_status: 'APPROVED',
          reviewed_by_user_id: userId,
          reviewed_at: new Date(),
          review_note: input.note?.trim() || null,
          dispense_status: 'DISPENSED',
          dispensed_by_user_id: userId,
          dispensed_at: now,
          ...(input.deliveryMethod ? { delivery_method: input.deliveryMethod } : {}),
        },
      });
      if (record.prescription_id) {
        await markPrescriptionDispensed(tx, record.prescription_id, userId);
      }
      const order = await tx.order.findUnique({ where: { id: orderId }, select: { customer_id: true, order_number: true } });
      if (order) {
        await notify(order.customer_id, {
          type: NotificationType.DELIVERY,
          title: 'Pharmacy order dispatched',
          body: 'Your pharmacy order has been dispensed. Open your orders to track delivery or collection.',
          data: { orderNumber: order.order_number, screen: '/pharmacy/orders' },
          channels: [NotificationChannel.IN_APP],
        }).catch(() => undefined);
        await recordHealthcareAccess({
          actor: { userId, role: 'PHARMACIST', actorType: 'PHARMACIST', ...meta },
          patientUserId: order.customer_id,
          resourceType: 'ORDER',
          resourceId: orderId,
          action: 'DISPENSE',
          purpose: 'DISPENSING',
          lawfulBasis: 'HEALTHCARE_PROVISION',
          metadata: { pharmacyOrderId: record.id },
        });
      }
      return saved;
    }

    const status = input.action === 'APPROVE' ? 'APPROVED' : input.action === 'REJECT' ? 'REJECTED' : 'HELD';
    if ((input.action === 'REJECT' || input.action === 'HOLD') && !input.note?.trim()) {
      throw createError(400, 'NOTE_REQUIRED', 'A reason is required when rejecting or holding a pharmacy order');
    }
    const saved = await tx.healthcarePharmacyOrder.update({
      where: { id: record.id },
      data: {
        pharmacist_review_status: status,
        reviewed_by_user_id: userId,
        reviewed_at: new Date(),
        review_note: input.note?.trim() || null,
        ...(input.action === 'APPROVE' ? { dispense_status: 'PREPARING' } : {}),
        ...(input.action === 'HOLD' ? { dispense_status: 'PENDING' } : {}),
      },
    });
    return saved;
  });
}

/**
 * Cancel a pharmacy order with a reason. Money movement stays in the existing
 * refund engine — this records the pharmacy decision and requests the refund,
 * so finance has one auditable path.
 */
export async function cancelPharmacyOrder(
  userId: number,
  orderId: number,
  input: { reason: string },
) {
  if (!input.reason?.trim()) throw createError(400, 'REASON_REQUIRED', 'A cancellation reason is required');
  return withTenantContext(getServiceContext('healthcare.order.cancel'), async (tx) => {
    const record = await tx.healthcarePharmacyOrder.findUnique({ where: { order_id: orderId } });
    if (!record) throw createError(404, 'PHARMACY_ORDER_NOT_FOUND', 'Pharmacy order not found');
    const staff = await tx.healthcareProviderStaff.findFirst({ where: { user_id: userId, is_active: true } });
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { customer_id: true, vendor_id: true, order_number: true } });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const isProvider = staff?.provider_id === record.provider_id;
    const isCustomer = order.customer_id === userId;
    if (!isProvider && !isCustomer) {
      throw createError(404, 'PHARMACY_ORDER_NOT_FOUND', 'Pharmacy order not found');
    }
    if (record.dispense_status === 'DISPENSED') {
      throw createError(409, 'ALREADY_DISPENSED', 'A dispensed medicine order cannot be cancelled — use the returns process');
    }
    if (record.dispense_status === 'CANCELLED') return record;
    const saved = await tx.healthcarePharmacyOrder.update({
      where: { id: record.id },
      data: {
        dispense_status: 'CANCELLED',
        cancellation_reason: input.reason.trim(),
        refund_status: 'REQUESTED',
      },
    });
    await notify(order.customer_id, {
      type: NotificationType.ORDER,
      title: 'Pharmacy order cancelled',
      body: 'A pharmacy order was cancelled. Any payment due back to you is processed through WMPC refunds.',
      data: { orderNumber: order.order_number, screen: '/pharmacy/orders' },
      channels: [NotificationChannel.IN_APP],
    }).catch(() => undefined);
    await notify(order.vendor_id, {
      type: NotificationType.ORDER,
      title: 'Pharmacy order cancelled',
      body: 'A pharmacy order was cancelled and a refund has been requested.',
      data: { orderNumber: order.order_number, screen: '/vendor/orders' },
      channels: [NotificationChannel.IN_APP],
    }).catch(() => undefined);
    return saved;
  });
}

/** Read the dispense manifest for one pharmacy order (batch traceability). */
export async function getDispenseManifest(userId: number, orderId: number) {
  return withTenantContext(getServiceContext('healthcare.order.manifest'), async (tx) => {
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { customer_id: true, vendor_id: true } });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const record = await tx.healthcarePharmacyOrder.findUnique({ where: { order_id: orderId } });
    if (!record) throw createError(404, 'PHARMACY_ORDER_NOT_FOUND', 'Pharmacy order not found');
    const isOwner = order.customer_id === userId || order.vendor_id === userId;
    if (!isOwner) throw createError(404, 'PHARMACY_ORDER_NOT_FOUND', 'Pharmacy order not found');
    return tx.healthcareDispenseRecord.findMany({
      where: { pharmacy_order_id: record.id },
      select: { medicine_id: true, batch_number: true, expiry_date: true, quantity: true, dispensed_at: true, notes: true },
      orderBy: { dispensed_at: 'asc' },
    });
  });
}

/** Whether a product needs a prescription (used by cart/checkout UI). */
export async function productPrescriptionFlags(productIds: number[]) {
  if (productIds.length === 0) return [];
  return withTenantContext(getServiceContext('healthcare.catalogue.flags'), async (tx) => {
    const rows = await tx.healthcareMedicine.findMany({
      where: { product_id: { in: productIds } },
      select: {
        product_id: true, medicine_type: true, prescription_required: true, is_controlled: true,
        max_quantity_per_order: true, cold_chain_required: true, listing_status: true,
      },
    });
    return rows.map((row) => ({
      productId: row.product_id,
      medicineType: row.medicine_type,
      prescriptionRequired: isPrescriptionMedicine(row),
      controlled: row.is_controlled,
      maxQuantityPerOrder: row.max_quantity_per_order,
      coldChain: row.cold_chain_required,
      listingStatus: row.listing_status,
    }));
  });
}


