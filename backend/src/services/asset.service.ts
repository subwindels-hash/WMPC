import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 41 (2026-08-12) — Media / Files read posture.
// listAssets / getAsset are PUBLIC read-only routes
// (GET /assets, GET /assets/:id). Post-FORCE an unscoped base
// read returns zero rows and the asset register empties.
// ------------------------------------------------------------------
export function assetPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'asset.public',
    requestId: undefined,
  };
}

// ============================================================
// Asset Module
// ============================================================

/**
 * Create a new Asset
 */
export async function createAsset(input: {
  name: string;
  assetType: string;
  serialNumber?: string;
  location?: string;
  status?: string;
  value?: number;
  depreciationRate?: number;
  lifecycleStage?: string;
  assignedTo?: number;
  metadata?: Record<string, unknown>;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('asset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.asset.create({
    data: withTenantId({
      name: input.name,
      asset_type: input.assetType,
      serial_number: input.serialNumber,
      location: input.location,
      status: input.status || 'AVAILABLE',
      value: input.value,
      depreciation_rate: input.depreciationRate,
      lifecycle_stage: input.lifecycleStage || 'ACTIVE',
      assigned_to: input.assignedTo,
      metadata: input.metadata as Prisma.InputJsonValue,
    }),
  });
  });}

/**
 * List all Assets
 */
export async function listAssets(
  assetType?: string,
  status?: string,
  location?: string,
  assignedTo?: number
) {
  // Module 41 — public asset register (any tenant's asset must show).
  return withTenantContext(assetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.asset.findMany({
      where: {
        asset_type: assetType,
        status: status,
        location: location,
        assigned_to: assignedTo,
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}

/**
 * Get a specific Asset
 */
export async function getAsset(id: number) {
  // Module 41 — public by-id asset lookup (id is the credential).
  return withTenantContext(assetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.asset.findUnique({
      where: { id },
    });
  });
}

/**
 * Update an Asset
 */
export async function updateAsset(
  id: number,
  input: {
    name?: string;
    assetType?: string;
    serialNumber?: string;
    location?: string;
    status?: string;
    value?: number;
    depreciationRate?: number;
    lifecycleStage?: string;
    assignedTo?: number;
    metadata?: Record<string, unknown>;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('asset.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.assetType !== undefined) data.asset_type = input.assetType;
  if (input.serialNumber !== undefined) data.serial_number = input.serialNumber;
  if (input.location !== undefined) data.location = input.location;
  if (input.status !== undefined) data.status = input.status;
  if (input.value !== undefined) data.value = input.value;
  if (input.depreciationRate !== undefined) data.depreciation_rate = input.depreciationRate;
  if (input.lifecycleStage !== undefined) data.lifecycle_stage = input.lifecycleStage;
  if (input.assignedTo !== undefined) data.assigned_to = input.assignedTo;
  if (input.metadata !== undefined) data.metadata = input.metadata;

  return prisma.asset.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Asset
 */
export async function deleteAsset(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('asset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.asset.delete({
    where: { id },
  });
  });}
