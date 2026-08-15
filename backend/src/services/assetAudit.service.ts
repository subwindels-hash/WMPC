import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAudit.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAudit.create({
    data: withTenantId({
      asset_id: input.assetId,
      audit_type: input.auditType || 'PERIODIC',
      auditor: input.auditor,
      findings: input.findings as Prisma.InputJsonValue,
      status: input.status || 'OPEN',
      conducted_at: input.conductedAt || new Date(),
    }),
  });
  });}

/**
 * List all Asset Audits
 */
export async function listAssetAudits(
  assetId?: number,
  auditType?: string,
  status?: string,
  auditor?: string
) {
  return withTenantContext(assetAuditPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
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

  });
}

/**
 * Get a specific Asset Audit
 */
export async function getAssetAudit(id: number) {
  return withTenantContext(assetAuditPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetAudit.findUnique({
    where: { id },
  });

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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAudit.service'), async (dbtx) => {
  const prisma = dbtx;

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
  });}

/**
 * Delete an Asset Audit
 */
export async function deleteAssetAudit(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAudit.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAudit.delete({
    where: { id },
  });
  });}

/**
 * Get latest audit for an asset
 */
export async function getLatestAudit(assetId: number) {
  return withTenantContext(assetAuditPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetAudit.findFirst({
    where: { asset_id: assetId },
    orderBy: { conducted_at: 'desc' },
  });

  });
}

/**
 * Close an Asset Audit
 */
export async function closeAssetAudit(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetAudit.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAudit.update({
    where: { id },
    data: {
      status: 'CLOSED',
    },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function assetAuditPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'assetAudit.public',
    requestId: undefined,
  };
}
