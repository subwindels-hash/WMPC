// ============================================================
// WMPC Delivery Service — saved delivery addresses
//
// A customer's address book. Only the owner can read or mutate an address
// (checked in the service layer for every operation, and the row is scoped to
// the owner's tenant).
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryUserContext, resolveDeliveryUserTenant } from './context.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface AddressInput {
  label?: string | null;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  postcode?: string | null;
  country?: string;
  latitude?: number | null;
  longitude?: number | null;
  deliveryNotes?: string | null;
  isDefault?: boolean;
}

export async function listAddresses(userId: number) {
  const tenantId = await resolveDeliveryUserTenant(userId);
  return withTenantContext(deliveryUserContext(tenantId), (dbtx) =>
    dbtx.deliveryAddress.findMany({
      where: { user_id: userId, archived_at: null },
      orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
    }),
  );
}

export async function createAddress(userId: number, input: AddressInput) {
  const tenantId = await resolveDeliveryUserTenant(userId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    if (!input.recipientName?.trim() || !input.phone?.trim() || !input.line1?.trim() || !input.city?.trim() || !input.state?.trim()) {
      throw createError(400, 'ADDRESS_INCOMPLETE', 'Recipient name, phone, street, city and state are required');
    }
    const existing = await dbtx.deliveryAddress.count({ where: { user_id: userId, archived_at: null } });
    const makeDefault = input.isDefault || existing === 0;
    if (makeDefault) {
      await dbtx.deliveryAddress.updateMany({ where: { user_id: userId, is_default: true }, data: { is_default: false } });
    }
    return dbtx.deliveryAddress.create({
      data: withTenantId({
        user_id: userId,
        label: input.label ?? 'Home',
        recipient_name: input.recipientName.trim(),
        phone: input.phone.trim(),
        line1: input.line1.trim(),
        line2: input.line2 ?? null,
        landmark: input.landmark ?? null,
        city: input.city.trim(),
        state: input.state.trim(),
        postcode: input.postcode ?? null,
        country: (input.country ?? 'NG').toUpperCase(),
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        delivery_notes: input.deliveryNotes ?? null,
        is_default: makeDefault,
        is_verified: false,
      }),
    });
  });
}

export async function updateAddress(userId: number, addressId: number, input: Partial<AddressInput>) {
  const tenantId = await resolveDeliveryUserTenant(userId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const existing = await dbtx.deliveryAddress.findUnique({ where: { id: addressId } });
    if (!existing || existing.user_id !== userId) throw createError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');
    if (input.isDefault) {
      await dbtx.deliveryAddress.updateMany({ where: { user_id: userId, is_default: true }, data: { is_default: false } });
    }
    return dbtx.deliveryAddress.update({
      where: { id: addressId },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.recipientName ? { recipient_name: input.recipientName.trim() } : {}),
        ...(input.phone ? { phone: input.phone.trim() } : {}),
        ...(input.line1 ? { line1: input.line1.trim() } : {}),
        ...(input.line2 !== undefined ? { line2: input.line2 } : {}),
        ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
        ...(input.city ? { city: input.city.trim() } : {}),
        ...(input.state ? { state: input.state.trim() } : {}),
        ...(input.postcode !== undefined ? { postcode: input.postcode } : {}),
        ...(input.country ? { country: input.country.toUpperCase() } : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.deliveryNotes !== undefined ? { delivery_notes: input.deliveryNotes } : {}),
        ...(input.isDefault !== undefined ? { is_default: input.isDefault } : {}),
        // Any address edit invalidates verification: the new text has not been
        // confirmed by anyone.
        is_verified: false,
      },
    });
  });
}

/** Soft-delete: archived so historical orders keep their snapshot. */
export async function archiveAddress(userId: number, addressId: number) {
  const tenantId = await resolveDeliveryUserTenant(userId);
  return withTenantContext(deliveryUserContext(tenantId), async (dbtx) => {
    const existing = await dbtx.deliveryAddress.findUnique({ where: { id: addressId } });
    if (!existing || existing.user_id !== userId) throw createError(404, 'ADDRESS_NOT_FOUND', 'Delivery address not found');
    return dbtx.deliveryAddress.update({ where: { id: addressId }, data: { archived_at: new Date(), is_default: false } });
  });
}
