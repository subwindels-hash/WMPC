import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Training Dataset Module
// ============================================================

/**
 * Create a new AI training dataset
 */
export async function createAiTrainingDataset(input: {
  name: string;
  description?: string;
  dataType: string; // text | image | audio | video | structured
  sizeBytes: number;
  recordCount: number;
  source?: string;
  qualityScore?: number;
  isActive?: boolean;
}) {
  return prisma.aiTrainingDataset.create({
    data: withTenantId({
      name: input.name,
      description: input.description,
      data_type: input.dataType,
      size_bytes: input.sizeBytes,
      record_count: input.recordCount,
      source: input.source,
      quality_score: input.qualityScore,
      is_active: input.isActive ?? true,
    }),
  });
}

/**
 * List AI training datasets
 */
export async function listAiTrainingDatasets(dataType?: string, isActive?: boolean) {
  return prisma.aiTrainingDataset.findMany({
    where: {
      ...(dataType ? { data_type: dataType } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific AI training dataset by ID
 */
export async function getAiTrainingDataset(id: number) {
  return prisma.aiTrainingDataset.findUnique({
    where: { id },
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
    dataType?: string;
    sizeBytes?: number;
    recordCount?: number;
    source?: string;
    qualityScore?: number;
    isActive?: boolean;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.dataType !== undefined) data.data_type = input.dataType;
  if (input.sizeBytes !== undefined) data.size_bytes = input.sizeBytes;
  if (input.recordCount !== undefined) data.record_count = input.recordCount;
  if (input.source !== undefined) data.source = input.source;
  if (input.qualityScore !== undefined) data.quality_score = input.qualityScore;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.aiTrainingDataset.update({
    where: { id },
    data,
  });
}

/**
 * Delete an AI training dataset
 */
export async function deleteAiTrainingDataset(id: number) {
  return prisma.aiTrainingDataset.delete({
    where: { id },
  });
}

/**
 * Get datasets by size range
 */
export async function getDatasetsBySize(minBytes?: number, maxBytes?: number) {
  return prisma.aiTrainingDataset.findMany({
    where: {
      ...(minBytes !== undefined ? { size_bytes: { gte: minBytes } } : {}),
      ...(maxBytes !== undefined ? { size_bytes: { lte: maxBytes } } : {}),
    },
    orderBy: { size_bytes: 'desc' },
    take: 50,
  });
}

/**
 * Get total statistics
 */
export async function getDatasetStatistics() {
  const [total, active, byType] = await Promise.all([
    prisma.aiTrainingDataset.count(),
    prisma.aiTrainingDataset.count({ where: { is_active: true } }),
    prisma.aiTrainingDataset.groupBy({
      by: ['data_type'],
      _count: true,
      _sum: { size_bytes: true, record_count: true },
    }),
  ]);

  return {
    totalDatasets: total,
    activeDatasets: active,
    byType,
  };
}
