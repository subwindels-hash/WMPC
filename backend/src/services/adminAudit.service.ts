import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withFreshTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 6 Deep Batch 2 — Step 61 admin action audit helper.
// EXTENDS the existing AuditLog system (same table, same viewer +
// CSV export); this is a thin convention layer so every admin
// mutation records who / what / when with a replayable metadata
// snapshot. Never a parallel audit store.
//
// Attribution: the audit row is written under the ACTOR's own tenant
// (record-derived from the user row), in a fresh transaction. It
// previously ran under the ambient service context, so for a
// header-less tenant-bound admin the tenant GUC was NULL, the row
// stamped a NULL tenant_id, and the audit_logs RLS WITH CHECK
// rejected it — admin mutations succeeded but their audit entries
// were silently lost (verified on a live embedded-PG staging stack
// via feature-flag upserts). System actions without an actor fall
// back to the platform context.
// ============================================================

function adminAuditContext(tenantId: number | null, actorId: number | null): RequestContext {
  return {
    tenantId,
    userId: actorId,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'adminAudit.service',
    requestId: undefined,
  };
}

/** Best-effort: auditing must never fail the mutation it records. */
export async function recordAdminAudit(
  actorId: number | null | undefined,
  action: string,
  entityType: string,
  entityId: number | null | undefined,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    let tenantId: number | null = null;
    if (actorId) {
      const actor = await withFreshTenantContext(authIdentityContext(), async (dbtx) =>
        dbtx.user.findUnique({ where: { id: actorId }, select: { tenant_id: true } }),
      );
      tenantId = actor?.tenant_id ?? null;
    }
    await withFreshTenantContext(adminAuditContext(tenantId, actorId ?? null), async (dbtx) => {
      await dbtx.auditLog.create({
        data: withTenantId({
          user_id: actorId ?? null,
          action_type: action,
          entity_type: entityType,
          entity_id: entityId ?? undefined,
          metadata: (metadata ?? {}) as Prisma.InputJsonValue,
        }),
      });
    });
  } catch (err) {
    console.error('[admin-audit] failed to record', action, (err as Error).message);
  }
}
