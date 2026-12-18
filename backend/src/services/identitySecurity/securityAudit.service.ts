// ============================================================
// Session 40 — Immutable security audit trail.
//
// One append-only table records every security-relevant decision: who acted
// (admin/user/system), on which account, why, under which case reference, with
// what outcome and approval state. It EXTENDS the platform's audit posture
// (AuditLog is the general admin log) rather than replacing it: this trail is
// hash-chained and database-immutable because it is the evidence used to
// unwind a wrongful payout, destination change or support session.
//
// Invariants
//   • entries are chained: entry_hash = sha256(previous_hash|canonical fields)
//   • writes serialize on a Postgres advisory lock, so the chain can never fork
//   • UPDATE/DELETE are rejected by a trigger in the migration
//   • no password, PIN, token or full account number is ever written
//   • the API that reads it is staff-only (capability checked at the route)
// ============================================================

import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { randomOpaqueId, sha256Hex, stripSecrets } from './crypto.js';
import { redact, redactText } from '../../utils/redact.js';

const prisma = new PrismaClient(prismaClientOptions());

const AUDIT_CHAIN_LOCK_KEY = 918_273_645; // arbitrary, stable, this table only

export type SecurityActorType = 'USER' | 'STAFF' | 'SYSTEM' | 'PROVIDER';
export type SecurityOutcome = 'ALLOWED' | 'BLOCKED' | 'FAILED' | 'COMPLETED';

export interface SecurityAuditInput {
  actorType: SecurityActorType;
  actorId?: number | null;
  actorRole?: string | null;
  actorSessionId?: string | null;
  targetType: string;
  targetId?: number | null;
  targetCustomerId?: string | null;
  targetUsername?: string | null;
  action: string;
  outcome?: SecurityOutcome | null;
  reason?: string | null;
  caseRef?: string | null;
  approvalStatus?: string | null;
  requestRef?: string | null;
  transactionRef?: string | null;
  destinationChangeId?: number | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
  tenantId?: number | null;
}

export interface SecurityAuditRecord extends SecurityAuditInput {
  eventUid: string;
  occurredAt: Date;
  previousHash: string | null;
  entryHash: string;
}

/**
 * Sort object keys recursively before hashing.
 *
 * `metadata` is JSONB, and Postgres does NOT preserve key order in JSONB — it
 * re-sorts by key length then alphabetically on write. Sorting only the top
 * level would leave a nested object's keys at the mercy of that rewrite and
 * make a perfectly honest entry fail verification (a false tamper alarm, and
 * just as bad as missing a real one).
 */
function canonicallySortKeys(value: unknown): Record<string, unknown> {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object' && !(node instanceof Date)) {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(node as Record<string, unknown>).sort()) {
        out[key] = walk((node as Record<string, unknown>)[key]);
      }
      return out;
    }
    return node;
  };
  return walk(value) as Record<string, unknown>;
}

/** The exact bytes that are hashed. Kept as one function so verification and
 *  writing can never drift apart. */
function canonicalEntry(input: {
  previousHash: string | null;
  occurredAt: Date;
  actorType: string;
  actorId: number | null;
  actorRole: string | null;
  targetType: string;
  targetId: number | null;
  action: string;
  outcome: string | null;
  caseRef: string | null;
  metadata: Record<string, unknown> | null;
}): string {
  const sortedMetadata = input.metadata ? canonicallySortKeys(input.metadata) : null;
  return [
    input.previousHash ?? 'GENESIS',
    input.occurredAt.toISOString(),
    input.actorType,
    input.actorId ?? '',
    input.actorRole ?? '',
    input.targetType,
    input.targetId ?? '',
    input.action,
    input.outcome ?? '',
    input.caseRef ?? '',
    sortedMetadata ? JSON.stringify(sortedMetadata) : '',
  ].join('|');
}

function auditContext(tenantId: number | null, actorId: number | null): RequestContext {
  return {
    tenantId,
    userId: actorId ?? null,
    // The audit trail is ONE platform-wide hash chain, so every writer must be
    // able to see every previous entry. Under `app.tenant_id` alone the RLS
    // policy hides other tenants' rows (and tenant-less platform rows), so two
    // concurrent writers would read DIFFERENT tails and fork the chain —
    // reproduced in Session 40 with a tenant-1 and a tenant-less append.
    //
    // The service bypass is the same mechanism `adminAudit` uses; it is applied
    // to the chain read/append only, and the row still stores the REAL
    // `tenant_id` so tenant-scoped reads stay isolated.
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'security.audit',
    requestId: undefined,
  };
}

/**
 * Append one security audit entry.
 *
 * `strict: true` propagates a failure (used by approval/release decisions that
 * must not happen without evidence). Default is best-effort: a logging outage
 * must never roll back a customer's login or PIN rotation.
 */
export async function recordSecurityAudit(
  input: SecurityAuditInput,
  options: { strict?: boolean } = {},
): Promise<SecurityAuditRecord | null> {
  const tenantId = input.tenantId ?? null;
  const occurredAt = new Date();
  const eventUid = `SEA-${randomOpaqueId('X').replace('X-', '')}`;
  const metadata = input.metadata
    ? stripSecrets(redact(input.metadata)) as Record<string, unknown>
    : null;
  const reason = input.reason ? redactText(input.reason) : null;
  try {
    return await withFreshTenantContext(auditContext(tenantId, input.actorId ?? null), async (tx) => {
      // Serialise chain extension: without this, two concurrent appends could
      // both read the same predecessor and the trail would fork.
      // Bound as $1, not interpolated: the key is a value here, and the
      // security gate bans ${} inside raw-SQL template literals outright.
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock($1)', AUDIT_CHAIN_LOCK_KEY);
      const last = await tx.securityAuditEvent.findFirst({
        orderBy: { id: 'desc' },
        select: { entry_hash: true },
      });
      const previousHash = last?.entry_hash ?? null;
      const entryHash = sha256Hex(
        canonicalEntry({
          previousHash,
          occurredAt,
          actorType: input.actorType,
          actorId: input.actorId ?? null,
          actorRole: input.actorRole ?? null,
          targetType: input.targetType,
          targetId: input.targetId ?? null,
          action: input.action,
          outcome: input.outcome ?? null,
          caseRef: input.caseRef ?? null,
          metadata,
        }),
      );
      await tx.securityAuditEvent.create({
        data: {
          event_uid: eventUid,
          tenant_id: tenantId,
          occurred_at: occurredAt,
          actor_type: input.actorType,
          actor_id: input.actorId ?? null,
          actor_role: input.actorRole ?? null,
          actor_session_id: input.actorSessionId ?? null,
          target_type: input.targetType,
          target_id: input.targetId ?? null,
          target_customer_id: input.targetCustomerId ?? null,
          target_username: input.targetUsername ?? null,
          action: input.action,
          outcome: input.outcome ?? null,
          reason,
          case_ref: input.caseRef ?? null,
          approval_status: input.approvalStatus ?? null,
          request_ref: input.requestRef ?? null,
          transaction_ref: input.transactionRef ?? null,
          destination_change_id: input.destinationChangeId ?? null,
          ip_address: input.ipAddress ?? null,
          user_agent: input.userAgent ?? null,
          metadata: (metadata ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          previous_hash: previousHash,
          entry_hash: entryHash,
        },
      });
      return {
        ...input,
        reason,
        metadata,
        tenantId,
        eventUid,
        occurredAt,
        previousHash,
        entryHash,
      } as SecurityAuditRecord;
    });
  } catch (err) {
    if (options.strict) throw err;
    console.error('[security-audit] append failed', input.action, (err as Error).message);
    return null;
  }
}

export interface SecurityAuditFilters {
  from?: Date;
  to?: Date;
  actorId?: number;
  targetType?: string;
  targetId?: number;
  customerId?: string;
  username?: string;
  action?: string;
  caseRef?: string;
  outcome?: string;
  page?: number;
  limit?: number;
}

export async function listSecurityAudit(filters: SecurityAuditFilters = {}) {
  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(200, Math.max(1, filters.limit ?? 50));
  const where: Prisma.SecurityAuditEventWhereInput = {};
  if (filters.from || filters.to) {
    where.occurred_at = {
      ...(filters.from ? { gte: filters.from } : {}),
      ...(filters.to ? { lte: filters.to } : {}),
    };
  }
  if (filters.actorId) where.actor_id = filters.actorId;
  if (filters.targetType) where.target_type = filters.targetType;
  if (filters.targetId) where.target_id = filters.targetId;
  if (filters.customerId) where.target_customer_id = filters.customerId;
  if (filters.username) where.target_username = filters.username.toLowerCase();
  if (filters.action) where.action = filters.action;
  if (filters.caseRef) where.case_ref = filters.caseRef;
  if (filters.outcome) where.outcome = filters.outcome;

  return withFreshTenantContext(auditContext(null, null), async (tx) => {
    const [rows, total] = await Promise.all([
      tx.securityAuditEvent.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.securityAuditEvent.count({ where }),
    ]);
    return {
      entries: rows.map((r) => ({
        eventUid: r.event_uid,
        occurredAt: r.occurred_at,
        actorType: r.actor_type,
        actorId: r.actor_id,
        actorRole: r.actor_role,
        actorSessionId: r.actor_session_id,
        targetType: r.target_type,
        targetId: r.target_id,
        customerId: r.target_customer_id,
        username: r.target_username,
        action: r.action,
        outcome: r.outcome,
        reason: r.reason,
        caseRef: r.case_ref,
        approvalStatus: r.approval_status,
        requestRef: r.request_ref,
        transactionRef: r.transaction_ref,
        destinationChangeId: r.destination_change_id,
        metadata: r.metadata,
        entryHash: r.entry_hash,
        previousHash: r.previous_hash,
      })),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });
}

/**
 * Recompute the chain and report the first broken link. Used by the
 * independent audit review and by the Security & Payout Review Center.
 */
export async function verifySecurityAuditChain(limit = 5000) {
  return withFreshTenantContext(auditContext(null, null), async (tx) => {
    const rows = await tx.securityAuditEvent.findMany({
      orderBy: { id: 'asc' },
      take: limit,
      select: {
        id: true,
        event_uid: true,
        occurred_at: true,
        actor_type: true,
        actor_id: true,
        actor_role: true,
        target_type: true,
        target_id: true,
        action: true,
        outcome: true,
        case_ref: true,
        metadata: true,
        previous_hash: true,
        entry_hash: true,
      },
    });
    let previous: string | null = null;
    for (const row of rows) {
      if ((row.previous_hash ?? null) !== previous) {
        return { intact: false, brokenAt: row.event_uid, checked: rows.length };
      }
      const expected = sha256Hex(
        canonicalEntry({
          previousHash: row.previous_hash ?? null,
          occurredAt: row.occurred_at,
          actorType: row.actor_type,
          actorId: row.actor_id,
          actorRole: row.actor_role,
          targetType: row.target_type,
          targetId: row.target_id,
          action: row.action,
          outcome: row.outcome,
          caseRef: row.case_ref,
          metadata: (row.metadata as Record<string, unknown> | null) ?? null,
        }),
      );
      if (expected !== row.entry_hash) {
        return { intact: false, brokenAt: row.event_uid, checked: rows.length };
      }
      previous = row.entry_hash;
    }
    return { intact: true, brokenAt: null as string | null, checked: rows.length };
  });
}

/** Guard used by routes that must never proceed without evidence. */
export function assertAuditRecorded(record: SecurityAuditRecord | null, action: string): SecurityAuditRecord {
  if (!record) {
    throw createError(503, 'AUDIT_UNAVAILABLE', `Unable to record the security audit entry for ${action}; the action was not applied`);
  }
  return record;
}
