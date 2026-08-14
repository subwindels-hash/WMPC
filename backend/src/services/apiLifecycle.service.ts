import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// API Lifecycle Module
// ============================================================

/**
 * Create a new API Lifecycle entry
 */
export async function createApiLifecycle(input: {
  apiId: number;
  version: string;
  stage: string;
  status?: string;
  publishedAt?: Date;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiLifecycle.create({
    data: withTenantId({
      api_id: input.apiId,
      version: input.version,
      stage: input.stage,
      status: input.status || 'DRAFT',
      published_at: input.publishedAt,
    }),
  });
  });}

/**
 * List all API Lifecycle entries
 */
export async function listApiLifecycles(apiId?: number, stage?: string, status?: string) {
  return prisma.apiLifecycle.findMany({
    where: {
      api_id: apiId,
      stage: stage,
      status: status,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific API Lifecycle entry
 */
export async function getApiLifecycle(id: number) {
  return prisma.apiLifecycle.findUnique({
    where: { id },
  });
}

/**
 * Get API Lifecycle by api_id and version
 */
export async function getApiLifecycleByVersion(apiId: number, version: string) {
  return prisma.apiLifecycle.findUnique({
    where: {
      api_id_version: {
        api_id: apiId,
        version: version,
      },
    },
  });
}

/**
 * Update an API Lifecycle entry
 */
export async function updateApiLifecycle(
  id: number,
  input: {
    version?: string;
    stage?: string;
    status?: string;
    publishedAt?: Date;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.version !== undefined) data.version = input.version;
  if (input.stage !== undefined) data.stage = input.stage;
  if (input.status !== undefined) data.status = input.status;
  if (input.publishedAt !== undefined) data.published_at = input.publishedAt;

  return prisma.apiLifecycle.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an API Lifecycle entry
 */
export async function deleteApiLifecycle(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiLifecycle.delete({
    where: { id },
  });
  });}
