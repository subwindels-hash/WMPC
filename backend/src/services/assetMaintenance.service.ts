import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Asset Maintenance Module
// ============================================================

/**
 * Create a new Asset Maintenance record
 */
export async function createAssetMaintenance(input: {
  assetId: number;
  maintenanceType?: string;
  scheduledAt: Date;
  completedAt?: Date;
  status?: string;
  cost?: number;
  vendor?: string;
  notes?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetMaintenance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetMaintenance.create({
    data: withTenantId({
      asset_id: input.assetId,
      maintenance_type: input.maintenanceType || 'PREVENTIVE',
      scheduled_at: input.scheduledAt,
      completed_at: input.completedAt,
      status: input.status || 'SCHEDULED',
      cost: input.cost,
      vendor: input.vendor,
      notes: input.notes,
    }),
  });
  });}

/**
 * List all Asset Maintenance records
 */
export async function listAssetMaintenances(
  assetId?: number,
  maintenanceType?: string,
  status?: string,
  vendor?: string
) {
  return withTenantContext(assetMaintenancePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetMaintenance.findMany({
    where: {
      asset_id: assetId,
      maintenance_type: maintenanceType,
      status: status,
      vendor: vendor,
    },
    orderBy: { scheduled_at: 'asc' },
    take: 50,
  });

  });
}

/**
 * Get a specific Asset Maintenance record
 */
export async function getAssetMaintenance(id: number) {
  return withTenantContext(assetMaintenancePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetMaintenance.findUnique({
    where: { id },
  });

  });
}

/**
 * Get upcoming maintenance for an asset
 */
export async function getUpcomingMaintenance(assetId: number) {
  return withTenantContext(assetMaintenancePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetMaintenance.findMany({
    where: {
      asset_id: assetId,
      status: { in: ['SCHEDULED', 'IN_PROGRESS'] },
      scheduled_at: { gte: new Date() },
    },
    orderBy: { scheduled_at: 'asc' },
  });

  });
}

/**
 * Get overdue maintenance records
 */
export async function getOverdueMaintenance(assetId?: number) {
  return withTenantContext(assetMaintenancePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetMaintenance.findMany({
    where: {
      asset_id: assetId,
      status: 'SCHEDULED',
      scheduled_at: { lt: new Date() },
    },
    orderBy: { scheduled_at: 'asc' },
  });

  });
}

/**
 * Update an Asset Maintenance record
 */
export async function updateAssetMaintenance(
  id: number,
  input: {
    assetId?: number;
    maintenanceType?: string;
    scheduledAt?: Date;
    completedAt?: Date;
    status?: string;
    cost?: number;
    vendor?: string;
    notes?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetMaintenance.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.assetId !== undefined) data.asset_id = input.assetId;
  if (input.maintenanceType !== undefined) data.maintenance_type = input.maintenanceType;
  if (input.scheduledAt !== undefined) data.scheduled_at = input.scheduledAt;
  if (input.completedAt !== undefined) data.completed_at = input.completedAt;
  if (input.status !== undefined) data.status = input.status;
  if (input.cost !== undefined) data.cost = input.cost;
  if (input.vendor !== undefined) data.vendor = input.vendor;
  if (input.notes !== undefined) data.notes = input.notes;

  return prisma.assetMaintenance.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Asset Maintenance record
 */
export async function deleteAssetMaintenance(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetMaintenance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetMaintenance.delete({
    where: { id },
  });
  });}

/**
 * Mark maintenance as completed
 */
export async function completeMaintenance(id: number, cost?: number, vendor?: string, notes?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetMaintenance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetMaintenance.update({
    where: { id },
    data: {
      status: 'COMPLETED',
      completed_at: new Date(),
      cost: cost,
      vendor: vendor,
      notes: notes,
    },
  });
  });}

/**
 * Mark maintenance as in progress
 */
export async function startMaintenance(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assetMaintenance.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetMaintenance.update({
    where: { id },
    data: {
      status: 'IN_PROGRESS',
    },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function assetMaintenancePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'assetMaintenance.public',
    requestId: undefined,
  };
}
