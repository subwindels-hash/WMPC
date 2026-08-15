import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Audit Log Module
// ============================================================

/**
 * Create a new Audit Log entry
 */
export async function createAuditLog(input: {
  userId?: number;
  role?: string;
  actionType: string;
  entityType: string;
  entityId?: number;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  deviceInfo?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auditLog.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.auditLog.create({
    data: withTenantId({
      user_id: input.userId,
      role: input.role,
      action_type: input.actionType,
      entity_type: input.entityType,
      entity_id: input.entityId,
      metadata: input.metadata as Prisma.InputJsonValue,
      ip_address: input.ipAddress,
      device_info: input.deviceInfo,
    }),
  });
  });}

/**
 * List all Audit Log entries
 */
export async function listAuditLogs(
  userId?: number,
  actionType?: string,
  entityType?: string,
  entityId?: number,
  startDate?: Date,
  endDate?: Date
) {
  return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.auditLog.findMany({
    where: {
      user_id: userId,
      action_type: actionType,
      entity_type: entityType,
      entity_id: entityId,
      created_at: {
        gte: startDate,
        lte: endDate,
      },
    },
    orderBy: { created_at: 'desc' },
    take: 100,
  });

  });
}

/**
 * Get a specific Audit Log entry
 */
export async function getAuditLog(id: number) {
  return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.auditLog.findUnique({
    where: { id },
  });

  });
}

/**
 * Get Audit Logs by entity
 */
export async function getAuditLogsByEntity(entityType: string, entityId: number) {
  return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.auditLog.findMany({
    where: {
      entity_type: entityType,
      entity_id: entityId,
    },
    orderBy: { created_at: 'desc' },
  });

  });
}

/**
 * Get Audit Logs by user
 */
export async function getAuditLogsByUser(userId: number) {
  return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.auditLog.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Delete an Audit Log entry
 */
export async function deleteAuditLog(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('auditLog.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.auditLog.delete({
    where: { id },
  });
  });}

/**
 * Get recent audit logs
 */
export async function getRecentAuditLogs(limit: number = 20) {
  return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.auditLog.findMany({
    orderBy: { created_at: 'desc' },
    take: limit,
  });

  });
}

/**
 * Get audit logs summary by action type
 */
export async function getAuditSummaryByAction(startDate?: Date, endDate?: Date) {return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;

  const result = await prisma.auditLog.groupBy({
    by: ['action_type'],
    where: {
      created_at: {
        gte: startDate,
        lte: endDate,
      },
    },
    _count: { _all: true },
  });
  return result;

  });
}

/**
 * Get audit logs summary by entity type
 */
export async function getAuditSummaryByEntity(startDate?: Date, endDate?: Date) {return withTenantContext(auditLogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;

  const result = await prisma.auditLog.groupBy({
    by: ['entity_type'],
    where: {
      created_at: {
        gte: startDate,
        lte: endDate,
      },
    },
    _count: { _all: true },
  });
  return result;

  });
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function auditLogPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'auditLog.public',
    requestId: undefined,
  };
}
