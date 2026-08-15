import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModelVersion.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiModelVersion.create({
    data: withTenantId({
      model_id: input.modelId,
      version: input.version,
      changelog: input.description, // description maps to changelog (no description column)
      config: input.config as Prisma.InputJsonValue,
      eval_metrics: input.performanceMetrics as Prisma.InputJsonValue, // performance → eval_metrics
    }),
  });
  });}

/**
 * List AI model versions
 */
export async function listAiModelVersions(modelId?: number, isActive?: boolean) {
  return withTenantContext(aiModelVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiModelVersion.findMany({
    where: {
      ...(modelId ? { model_id: modelId } : {}),
    },
    orderBy: [{ model_id: 'asc' }, { version: 'desc' }],
    take: 50,
  });

  });
}

/**
 * Get a specific AI model version by ID
 */
export async function getAiModelVersion(id: number) {
  return withTenantContext(aiModelVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiModelVersion.findUnique({
    where: { id },
  });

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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModelVersion.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.modelId !== undefined) data.model_id = input.modelId;
  if (input.version !== undefined) data.version = input.version;
  if (input.description !== undefined) data.changelog = input.description;
  if (input.config !== undefined) data.config = input.config as Prisma.InputJsonValue;
  if (input.performanceMetrics !== undefined) data.eval_metrics = input.performanceMetrics as Prisma.InputJsonValue;

  return prisma.aiModelVersion.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an AI model version
 */
export async function deleteAiModelVersion(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiModelVersion.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiModelVersion.delete({
    where: { id },
  });
  });}

/**
 * Get latest version for a model
 */
export async function getLatestModelVersion(modelId: number) {
  return withTenantContext(aiModelVersionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiModelVersion.findFirst({
    where: { model_id: modelId },
    orderBy: { version: 'desc' },
  });

  });
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function aiModelVersionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'aiModelVersion.public',
    requestId: undefined,
  };
}
