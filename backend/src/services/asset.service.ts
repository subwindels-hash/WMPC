import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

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
      metadata: input.metadata as unknown as Record<string, unknown>,
    }),
  });
}

/**
 * List all Assets
 */
export async function listAssets(
  assetType?: string,
  status?: string,
  location?: string,
  assignedTo?: number
) {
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
}

/**
 * Get a specific Asset
 */
export async function getAsset(id: number) {
  return prisma.asset.findUnique({
    where: { id },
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
}

/**
 * Delete an Asset
 */
export async function deleteAsset(id: number) {
  return prisma.asset.delete({
    where: { id },
  });
}
