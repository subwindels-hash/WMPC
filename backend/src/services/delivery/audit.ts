// ============================================================
// WMPC Delivery Service — append-only audit trail
//
// Every delivery action that can move a parcel, money or an operator's
// authority is written here: provider configuration, zone/rate changes,
// pickup-location verification, manual waybill entry, manual status changes,
// exceptions, delivery confirmation, returns and reconciliation.
//
// There is no update or delete function in this module: the trail is
// append-only by construction (the table has no service-level write path
// other than `recordDeliveryAudit`).
// ============================================================

import type { Prisma } from '@prisma/client';
import { withTenantId } from '../../config/database.js';

export interface DeliveryAuditInput {
  actorId?: number | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId?: number | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Write one audit row inside the caller's transaction. Auditing never throws:
 * a failed audit write must not roll back a legitimate parcel movement, but it
 * is logged loudly so the gap is visible.
 */
export async function recordDeliveryAudit(tx: Prisma.TransactionClient, input: DeliveryAuditInput): Promise<void> {
  try {
    await tx.deliveryAuditLog.create({
      data: withTenantId({
        actor_id: input.actorId ?? null,
        actor_role: input.actorRole ?? null,
        action: input.action,
        entity_type: input.entityType,
        entity_id: input.entityId ?? null,
        metadata: (input.metadata ?? {}) as Prisma.InputJsonValue,
        ip_address: input.ipAddress ?? null,
      }),
    });
  } catch (error) {
    console.error('[delivery-audit] failed to write audit row', {
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
