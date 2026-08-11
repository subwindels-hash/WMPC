import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Model Version Module
// ============================================================

/**
 * Create a new AI model version
 */
export async function createAiModelVersion(input: {
  modelId: number;
  version: string;
  description?: string;
  config?: Record<string, unknown>;
  performanceMetrics?: Record<string, number>;
  isActive?: boolean;
}) {
  return prisma.aiModelVersion.create({
    data: withTenantId({
      model_id: input.modelId,
      version: input.version,
      description: input.description,
      config: input.config as unknown as Record<string, unknown>,
      performance_metrics: input.performanceMetrics as unknown as Record<string, number>,
      is_active: input.isActive ?? true,
    }),
  });
}

/**
 * List AI model versions
 */
export async function listAiModelVersions(modelId?: number, isActive?: boolean) {
  return prisma.aiModelVersion.findMany({
    where: {
      ...(modelId ? { model_id: modelId } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
    },
    orderBy: [{ model_id: 'asc' }, { version: 'desc' }],
    take: 50,
  });
}

/**
 * Get a specific AI model version by ID
 */
export async function getAiModelVersion(id: number) {
  return prisma.aiModelVersion.findUnique({
    where: { id },
  });
}

/**
 * Update an AI model version
 */
export async function updateAiModelVersion(
  id: number,
  input: {
    modelId?: number;
    version?: string;
    description?: string;
    config?: Record<string, unknown>;
    performanceMetrics?: Record<string, number>;
    isActive?: boolean;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.modelId !== undefined) data.model_id = input.modelId;
  if (input.version !== undefined) data.version = input.version;
  if (input.description !== undefined) data.description = input.description;
  if (input.config !== undefined) data.config = input.config;
  if (input.performanceMetrics !== undefined) data.performance_metrics = input.performanceMetrics;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.aiModelVersion.update({
    where: { id },
    data,
  });
}

/**
 * Delete an AI model version
 */
export async function deleteAiModelVersion(id: number) {
  return prisma.aiModelVersion.delete({
    where: { id },
  });
}

/**
 * Get latest version for a model
 */
export async function getLatestModelVersion(modelId: number) {
  return prisma.aiModelVersion.findFirst({
    where: { model_id: modelId },
    orderBy: { version: 'desc' },
  });
}
