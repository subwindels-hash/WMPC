import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// AI Training Dataset Module
// Realigned 2026-08-12 to the authoritative schema model
// (name/description/source/size_bytes/format/is_active) — no
// data_type/record_count/quality_score columns exist in the frozen
// baseline. `format` carries the former dataType semantics
// (text | image | audio | video | structured).
// ============================================================

/**
 * Create a new AI training dataset
 */
export async function createAiTrainingDataset(input: {
  name: string;
  description?: string;
  format?: string; // text | image | audio | video | structured
  sizeBytes?: number;
  source?: string; // defaults to 'internal' — column is NOT NULL without a DB default
  recordCount?: number; // kept in description metadata? no — dropped: no column
  qualityScore?: number; // dropped: no column
  isActive?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiTrainingDataset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiTrainingDataset.create({
    data: withTenantId({
      name: input.name,
      description: input.description,
      format: input.format,
      size_bytes: input.sizeBytes,
      source: input.source ?? 'internal',
      is_active: input.isActive ?? true,
    }),
  });
  });}

/**
 * List AI training datasets
 */
export async function listAiTrainingDatasets(format?: string, isActive?: boolean) {
  return withTenantContext(aiTrainingDatasetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiTrainingDataset.findMany({
    where: {
      ...(format ? { format } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific AI training dataset by ID
 */
export async function getAiTrainingDataset(id: number) {
  return withTenantContext(aiTrainingDatasetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiTrainingDataset.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an AI training dataset
 */
export async function updateAiTrainingDataset(
  id: number,
  input: {
    name?: string;
    description?: string;
    format?: string;
    sizeBytes?: number;
    source?: string;
    isActive?: boolean;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiTrainingDataset.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.format !== undefined) data.format = input.format;
  if (input.sizeBytes !== undefined) data.size_bytes = input.sizeBytes;
  if (input.source !== undefined) data.source = input.source;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.aiTrainingDataset.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an AI training dataset
 */
export async function deleteAiTrainingDataset(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiTrainingDataset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiTrainingDataset.delete({
    where: { id },
  });
  });}

/**
 * Get datasets by size range (bytes)
 */
export async function getDatasetsBySize(minBytes?: number, maxBytes?: number) {
  return withTenantContext(aiTrainingDatasetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiTrainingDataset.findMany({
    where: {
      size_bytes: {
        ...(minBytes !== undefined ? { gte: minBytes } : {}),
        ...(maxBytes !== undefined ? { lte: maxBytes } : {}),
      },
    },
    orderBy: { size_bytes: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get total statistics
 */
export async function getDatasetStatistics() {return withTenantContext(aiTrainingDatasetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;

  const [total, active, byFormat] = await Promise.all([
    prisma.aiTrainingDataset.count(),
    prisma.aiTrainingDataset.count({ where: { is_active: true } }),
    prisma.aiTrainingDataset.groupBy({
      by: ['format'],
      _count: true,
      _sum: { size_bytes: true },
    }),
  ]);

  return {
    totalDatasets: total,
    activeDatasets: active,
    byFormat,
  };

  });
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function aiTrainingDatasetPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'aiTrainingDataset.public',
    requestId: undefined,
  };
}
