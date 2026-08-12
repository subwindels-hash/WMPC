import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient();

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
  return prisma.auditLog.create({
    data: withTenantId({
      user_id: input.userId,
      role: input.role,
      action_type: input.actionType,
      entity_type: input.entityType,
      entity_id: input.entityId,
      metadata: input.metadata as unknown as Record<string, unknown>,
      ip_address: input.ipAddress,
      device_info: input.deviceInfo,
    }),
  });
}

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
}

/**
 * Get a specific Audit Log entry
 */
export async function getAuditLog(id: number) {
  return prisma.auditLog.findUnique({
    where: { id },
  });
}

/**
 * Get Audit Logs by entity
 */
export async function getAuditLogsByEntity(entityType: string, entityId: number) {
  return prisma.auditLog.findMany({
    where: {
      entity_type: entityType,
      entity_id: entityId,
    },
    orderBy: { created_at: 'desc' },
  });
}

/**
 * Get Audit Logs by user
 */
export async function getAuditLogsByUser(userId: number) {
  return prisma.auditLog.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Delete an Audit Log entry
 */
export async function deleteAuditLog(id: number) {
  return prisma.auditLog.delete({
    where: { id },
  });
}

/**
 * Get recent audit logs
 */
export async function getRecentAuditLogs(limit: number = 20) {
  return prisma.auditLog.findMany({
    orderBy: { created_at: 'desc' },
    take: limit,
  });
}

/**
 * Get audit logs summary by action type
 */
export async function getAuditSummaryByAction(startDate?: Date, endDate?: Date) {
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
}

/**
 * Get audit logs summary by entity type
 */
export async function getAuditSummaryByEntity(startDate?: Date, endDate?: Date) {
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
}
