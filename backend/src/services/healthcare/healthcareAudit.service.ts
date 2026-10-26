// ============================================================
// WMPC — Healthcare audit: verification decisions & PHI access log
//
// Two append-only, hash-chained trails:
//   • healthcare_review_decisions — who verified/approved/suspended what, with
//     the evidence they relied on. This is the audit an inspector asks for.
//   • healthcare_access_logs — every read of a prescription, its document or a
//     provider credential, by whom, for what purpose and under which lawful
//     basis.
//
// Neither table is ever updated or deleted by application code. The chain hash
// makes a silent edit detectable; `verifyDecisionChain` / `verifyAccessChain`
// report the first break.
// ============================================================

import { Prisma } from '@prisma/client';
import {
  withTenantContext,
  withTenantId,
  getServiceContext,
  withFreshTenantContext,
} from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import {
  healthChainHash,
  healthReference,
  stableStringify,
} from './healthcareCrypto.service.js';
import { createError } from '../../middleware/errorHandler.js';

export interface HealthcareActor {
  userId: number | null;
  role: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export type ReviewResourceType = 'PROVIDER' | 'CREDENTIAL' | 'MEDICINE' | 'SERVICE' | 'INCIDENT' | 'REGION' | 'PRESCRIPTION';

/** Platform-wide healthcare reads (public directory, admin console). */
export function healthcarePlatformContext(serviceIdentity = 'healthcare.public'): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity,
    requestId: undefined,
  };
}

async function nextChainHash(
  tx: Prisma.TransactionClient,
  model: 'healthcareReviewDecision' | 'healthcareAccessLog',
  tenantId: number | null,
): Promise<string | null> {
  const last = await (tx[model] as unknown as {
    findFirst: (args: unknown) => Promise<{ entry_hash: string } | null>;
  }).findFirst({
    where: tenantId == null ? { tenant_id: null } : { tenant_id: tenantId },
    orderBy: { id: 'desc' },
    select: { entry_hash: true },
  });
  return last?.entry_hash ?? null;
}

/**
 * Record a verification/listing/service decision. Must run inside the caller's
 * transaction so a decision and the state change it justifies commit together.
 */
export async function recordReviewDecision(
  tx: Prisma.TransactionClient,
  input: {
    resourceType: ReviewResourceType;
    resourceId: number;
    providerId?: number | null;
    action: string;
    previousStatus?: string | null;
    newStatus?: string | null;
    reason?: string | null;
    evidence?: unknown;
    actor: HealthcareActor;
    tenantId?: number | null;
  },
): Promise<{ id: number; decision_uid: string; entry_hash: string }> {
  const tenantId = input.tenantId ?? null;
  const prevHash = await nextChainHash(tx, 'healthcareReviewDecision', tenantId);
  // Stamp the timestamp ourselves: the hash must cover exactly what is stored,
  // including the decision time (a DB default would differ by milliseconds and
  // make the chain unverifiable).
  const occurredAt = new Date();
  const payload = {
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    action: input.action,
    previousStatus: input.previousStatus ?? null,
    newStatus: input.newStatus ?? null,
    reason: input.reason ?? null,
    evidence: input.evidence ?? null,
    actorUserId: input.actor.userId,
    actorRole: input.actor.role,
    at: occurredAt.toISOString(),
  };
  const entryHash = healthChainHash(prevHash, payload);
  const created = await tx.healthcareReviewDecision.create({
    data: withTenantId({
      decision_uid: healthReference('RVD'),
      created_at: occurredAt,
      resource_type: input.resourceType,
      resource_id: input.resourceId,
      provider_id: input.providerId ?? null,
      action: input.action,
      previous_status: input.previousStatus ?? null,
      new_status: input.newStatus ?? null,
      reason: input.reason ?? null,
      evidence: (input.evidence ?? undefined) as Prisma.InputJsonValue | undefined,
      actor_user_id: input.actor.userId,
      actor_role: input.actor.role,
      ip_address: input.actor.ipAddress ?? null,
      request_id: input.actor.requestId ?? null,
      prev_hash: prevHash,
      entry_hash: entryHash,
    }),
    select: { id: true, decision_uid: true, entry_hash: true },
  });
  return created;
}

/**
 * Record an access to sensitive healthcare information.
 *
 * `metadata` must never contain clinical content — pass counts, ids and
 * opaque references only. Clinical text belongs in the encrypted columns.
 */
export async function recordHealthcareAccess(
  input: {
    actor: HealthcareActor & { actorType: 'PATIENT' | 'PHARMACIST' | 'DOCTOR' | 'ADMIN' | 'SYSTEM' };
    patientUserId?: number | null;
    resourceType: 'PRESCRIPTION' | 'PRESCRIPTION_ITEM' | 'DOCUMENT' | 'ORDER' | 'CREDENTIAL' | 'PROVIDER';
    resourceId: number;
    action: 'VIEW' | 'DOWNLOAD' | 'SUBMIT' | 'REVIEW' | 'APPROVE' | 'REJECT' | 'DISPENSE' | 'SHARE' | 'EXPORT' | 'DELETE';
    purpose: string;
    lawfulBasis: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  // Access logging must never block a lawful read, but it must never be
  // silently skipped either: a failure is retried in a fresh transaction and
  // logged loudly if it still fails.
  const write = async (tx: Prisma.TransactionClient) => {
    const ambientTenantId = getServiceContext('healthcare.audit').tenantId;
    const prevHash = await nextChainHash(tx, 'healthcareAccessLog', ambientTenantId);
    const at = new Date().toISOString();
    const payload = {
      actorUserId: input.actor.userId,
      actorType: input.actor.actorType,
      patientUserId: input.patientUserId ?? null,
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      action: input.action,
      purpose: input.purpose,
      lawfulBasis: input.lawfulBasis,
      at,
    };
    await tx.healthcareAccessLog.create({
      data: withTenantId({
        event_uid: healthReference('HDX'),
        occurred_at: new Date(at),
        actor_user_id: input.actor.userId,
        actor_type: input.actor.actorType,
        actor_role: input.actor.role,
        patient_user_id: input.patientUserId ?? null,
        resource_type: input.resourceType,
        resource_id: input.resourceId,
        action: input.action,
        purpose: input.purpose,
        lawful_basis: input.lawfulBasis,
        ip_address: input.actor.ipAddress ?? null,
        user_agent: input.actor.userAgent ?? null,
        request_id: input.actor.requestId ?? null,
        prev_hash: prevHash,
        entry_hash: healthChainHash(prevHash, payload),
        metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      }),
    });
  };
  try {
    await withTenantContext(getServiceContext('healthcare.audit'), write);
  } catch (error) {
    console.error('[healthcare-audit] access log write failed; retrying once:', (error as Error).message);
    try {
      await withFreshTenantContext(getServiceContext('healthcare.audit.retry'), write);
    } catch (retryError) {
      console.error('[healthcare-audit] ACCESS LOG LOST — investigate immediately:', (retryError as Error).message);
    }
  }
}

export async function listReviewDecisions(filter: {
  resourceType?: string;
  resourceId?: number;
  providerId?: number;
  limit?: number;
}) {
  return withTenantContext(getServiceContext('healthcare.audit'), async (tx) =>
    tx.healthcareReviewDecision.findMany({
      where: {
        ...(filter.resourceType ? { resource_type: filter.resourceType } : {}),
        ...(filter.resourceId ? { resource_id: filter.resourceId } : {}),
        ...(filter.providerId ? { provider_id: filter.providerId } : {}),
      },
      orderBy: { id: 'desc' },
      take: Math.min(200, Math.max(1, filter.limit ?? 50)),
    }),
  );
}

export async function listAccessLogs(filter: {
  patientUserId?: number;
  resourceType?: string;
  resourceId?: number;
  limit?: number;
}) {
  return withTenantContext(getServiceContext('healthcare.audit'), async (tx) =>
    tx.healthcareAccessLog.findMany({
      where: {
        ...(filter.patientUserId ? { patient_user_id: filter.patientUserId } : {}),
        ...(filter.resourceType ? { resource_type: filter.resourceType } : {}),
        ...(filter.resourceId ? { resource_id: filter.resourceId } : {}),
      },
      orderBy: { id: 'desc' },
      take: Math.min(500, Math.max(1, filter.limit ?? 100)),
    }),
  );
}

/**
 * Verify a hash chain. Rows are read oldest-first; a mismatch is returned with
 * the offending id so an operator can investigate the exact record.
 */
export async function verifyChain(model: 'access' | 'review', limit = 5000) {
  return withTenantContext(getServiceContext('healthcare.audit'), async (tx) => {
    const rows = model === 'access'
      ? await tx.healthcareAccessLog.findMany({ orderBy: { id: 'asc' }, take: limit })
      : await tx.healthcareReviewDecision.findMany({ orderBy: { id: 'asc' }, take: limit });
    let prev: string | null = null;
    let verified = 0;
    for (const row of rows as Array<Record<string, unknown>>) {
      const expectedPrev = row.prev_hash as string | null;
      if ((expectedPrev ?? null) !== (prev ?? null)) {
        return { intact: false, brokenAtId: row.id as number, verified, checked: rows.length };
      }
      const payload = model === 'access'
        ? {
            actorUserId: row.actor_user_id,
            actorType: row.actor_type,
            patientUserId: row.patient_user_id,
            resourceType: row.resource_type,
            resourceId: row.resource_id,
            action: row.action,
            purpose: row.purpose,
            lawfulBasis: row.lawful_basis,
            at: (row.occurred_at as Date).toISOString(),
          }
        : {
            resourceType: row.resource_type,
            resourceId: row.resource_id,
            action: row.action,
            previousStatus: row.previous_status,
            newStatus: row.new_status,
            reason: row.reason,
            evidence: row.evidence,
            actorUserId: row.actor_user_id,
            actorRole: row.actor_role,
            at: (row.created_at as Date).toISOString(),
          };
      const expected = model === 'access'
        ? healthChainHashForAccess(payload, prev)
        : healthChainHash(prev, payload);
      if (expected !== row.entry_hash) {
        return { intact: false, brokenAtId: row.id as number, verified, checked: rows.length };
      }
      prev = row.entry_hash as string;
      verified += 1;
    }
    return { intact: true, brokenAtId: null, verified, checked: rows.length };
  });
}

/**
 * Access-log rows hash the occurrence timestamp taken at write time; the
 * verifier must rebuild exactly that payload plus the same chain hash.
 */
function healthChainHashForAccess(payload: Record<string, unknown>, prev: string | null): string {
  return healthChainHash(prev, payload);
}

export function assertAdminActor(actor: HealthcareActor): void {
  if (!actor.userId || !actor.role) {
    throw createError(401, 'UNAUTHORIZED', 'An authenticated administrator is required');
  }
}

/** Debug helper: the canonical string an evidence hash covers. */
export function evidenceFingerprint(evidence: unknown): string {
  return stableStringify(evidence ?? null);
}
