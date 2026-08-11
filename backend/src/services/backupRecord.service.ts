import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Backup Record Module
// ============================================================

/**
 * Create a new Backup Record
 */
export async function createBackupRecord(input: {
  type: string;
  entityType: string;
  location: string;
  sizeBytes?: number;
  encryption?: string;
  checksum?: string;
  status?: string;
  verifiedAt?: Date;
  expiresAt?: Date;
  rpoTarget?: number;
  rtoTarget?: number;
}) {
  return prisma.backupRecord.create({
    data: withTenantId({
      type: input.type,
      entity_type: input.entityType,
      location: input.location,
      size_bytes: input.sizeBytes,
      encryption: input.encryption || 'AES-256-GCM',
      checksum: input.checksum,
      status: input.status || 'SUCCESS',
      verified_at: input.verifiedAt,
      expires_at: input.expiresAt,
      rpo_target: input.rpoTarget,
      rto_target: input.rtoTarget,
    }),
  });
}

/**
 * List all Backup Records
 */
export async function listBackupRecords(
  type?: string,
  entityType?: string,
  status?: string,
  location?: string
) {
  return prisma.backupRecord.findMany({
    where: {
      type: type,
      entity_type: entityType,
      status: status,
      location: location,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Backup Record
 */
export async function getBackupRecord(id: number) {
  return prisma.backupRecord.findUnique({
    where: { id },
  });
}

/**
 * Update a Backup Record
 */
export async function updateBackupRecord(
  id: number,
  input: {
    type?: string;
    entityType?: string;
    location?: string;
    sizeBytes?: number;
    encryption?: string;
    checksum?: string;
    status?: string;
    verifiedAt?: Date;
    expiresAt?: Date;
    rpoTarget?: number;
    rtoTarget?: number;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.type !== undefined) data.type = input.type;
  if (input.entityType !== undefined) data.entity_type = input.entityType;
  if (input.location !== undefined) data.location = input.location;
  if (input.sizeBytes !== undefined) data.size_bytes = input.sizeBytes;
  if (input.encryption !== undefined) data.encryption = input.encryption;
  if (input.checksum !== undefined) data.checksum = input.checksum;
  if (input.status !== undefined) data.status = input.status;
  if (input.verifiedAt !== undefined) data.verified_at = input.verifiedAt;
  if (input.expiresAt !== undefined) data.expires_at = input.expiresAt;
  if (input.rpoTarget !== undefined) data.rpo_target = input.rpoTarget;
  if (input.rtoTarget !== undefined) data.rto_target = input.rtoTarget;

  return prisma.backupRecord.update({
    where: { id },
    data,
  });
}

/**
 * Delete a Backup Record
 */
export async function deleteBackupRecord(id: number) {
  return prisma.backupRecord.delete({
    where: { id },
  });
}

/**
 * Get latest backup for each entity type
 */
export async function getLatestBackups() {
  const results = await prisma.backupRecord.findMany({
    orderBy: { created_at: 'desc' },
    take: 10,
  });
  return results;
}

/**
 * Get backup records that need verification
 */
export async function getBackupsNeedingVerification() {
  return prisma.backupRecord.findMany({
    where: {
      status: 'SUCCESS',
      verified_at: null,
    },
    orderBy: { created_at: 'asc' },
  });
}

/**
 * Get expired backup records
 */
export async function getExpiredBackups() {
  return prisma.backupRecord.findMany({
    where: {
      expires_at: { lt: new Date() },
    },
    orderBy: { expires_at: 'asc' },
  });
}

/**
 * Mark backup as verified
 */
export async function verifyBackup(id: number) {
  return prisma.backupRecord.update({
    where: { id },
    data: {
      verified_at: new Date(),
      status: 'SUCCESS',
    },
  });
}

/**
 * Get backup statistics
 */
export async function getBackupStatistics() {
  const total = await prisma.backupRecord.count();
  const byType = await prisma.backupRecord.groupBy({
    by: ['type'],
    _count: { _all: true },
  });
  const byEntityType = await prisma.backupRecord.groupBy({
    by: ['entity_type'],
    _count: { _all: true },
  });
  const byStatus = await prisma.backupRecord.groupBy({
    by: ['status'],
    _count: { _all: true },
  });
  
  return {
    total,
    byType,
    byEntityType,
    byStatus,
  };
}
