import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 6 Deep Batch 2 — Step 61 admin action audit helper.
// EXTENDS the existing AuditLog system (same table, same viewer +
// CSV export); this is a thin convention layer so every admin
// mutation records who / what / when with a replayable metadata
// snapshot. Never a parallel audit store.
// ============================================================

/** Best-effort: auditing must never fail the mutation it records. */
export async function recordAdminAudit(
  actorId: number | null | undefined,
  action: string,
  entityType: string,
  entityId: number | null | undefined,
  metadata?: Record<string, unknown>
): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('adminAudit.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    await prisma.auditLog.create({
      data: withTenantId({
        user_id: actorId ?? null,
        action_type: action,
        entity_type: entityType,
        entity_id: entityId ?? undefined,
        metadata: (metadata ?? {}) as Prisma.InputJsonValue,
      }),
    });
  } catch (err) {
    console.error('[admin-audit] failed to record', action, (err as Error).message);
  }
  });}
