import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Asset Audit Module
// ============================================================

/**
 * Create a new Asset Audit
 */
export async function createAssetAudit(input: {
  assetId: number;
  auditType?: string;
  auditor?: string;
  findings?: Record<string, unknown>;
  status?: string;
  conductedAt?: Date;
}) {
  return prisma.assetAudit.create({
    data: withTenantId({
      asset_id: input.assetId,
      audit_type: input.auditType || 'PERIODIC',
      auditor: input.auditor,
      findings: input.findings as unknown as Record<string, unknown>,
      status: input.status || 'OPEN',
      conducted_at: input.conductedAt || new Date(),
    }),
  });
}

/**
 * List all Asset Audits
 */
export async function listAssetAudits(
  assetId?: number,
  auditType?: string,
  status?: string,
  auditor?: string
) {
  return prisma.assetAudit.findMany({
    where: {
      asset_id: assetId,
      audit_type: auditType,
      status: status,
      auditor: auditor,
    },
    orderBy: { conducted_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Asset Audit
 */
export async function getAssetAudit(id: number) {
  return prisma.assetAudit.findUnique({
    where: { id },
  });
}

/**
 * Update an Asset Audit
 */
export async function updateAssetAudit(
  id: number,
  input: {
    assetId?: number;
    auditType?: string;
    auditor?: string;
    findings?: Record<string, unknown>;
    status?: string;
    conductedAt?: Date;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.assetId !== undefined) data.asset_id = input.assetId;
  if (input.auditType !== undefined) data.audit_type = input.auditType;
  if (input.auditor !== undefined) data.auditor = input.auditor;
  if (input.findings !== undefined) data.findings = input.findings;
  if (input.status !== undefined) data.status = input.status;
  if (input.conductedAt !== undefined) data.conducted_at = input.conductedAt;

  return prisma.assetAudit.update({
    where: { id },
    data,
  });
}

/**
 * Delete an Asset Audit
 */
export async function deleteAssetAudit(id: number) {
  return prisma.assetAudit.delete({
    where: { id },
  });
}

/**
 * Get latest audit for an asset
 */
export async function getLatestAudit(assetId: number) {
  return prisma.assetAudit.findFirst({
    where: { asset_id: assetId },
    orderBy: { conducted_at: 'desc' },
  });
}

/**
 * Close an Asset Audit
 */
export async function closeAssetAudit(id: number) {
  return prisma.assetAudit.update({
    where: { id },
    data: {
      status: 'CLOSED',
    },
  });
}
