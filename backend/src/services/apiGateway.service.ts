import { PrismaClient, Prisma } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// API Gateway Module
// ============================================================

/**
 * Create a new API Gateway
 */
export async function createApiGateway(input: {
  name: string;
  endpoint: string;
  targetService: string;
  config?: Record<string, unknown>;
  isActive?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiGateway.create({
    data: withTenantId({
      name: input.name,
      endpoint: input.endpoint,
      target_service: input.targetService,
      config: input.config as Prisma.InputJsonValue,
      is_active: input.isActive !== undefined ? input.isActive : true,
    }),
  });
  });}

/**
 * List all API Gateways
 */
export async function listApiGateways(isActive?: boolean) {
  return prisma.apiGateway.findMany({
    where: isActive !== undefined ? { is_active: isActive } : {},
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific API Gateway
 */
export async function getApiGateway(id: number) {
  return prisma.apiGateway.findUnique({
    where: { id },
  });
}

/**
 * Update an API Gateway
 */
export async function updateApiGateway(
  id: number,
  input: {
    name?: string;
    endpoint?: string;
    targetService?: string;
    config?: Record<string, unknown>;
    isActive?: boolean;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.endpoint !== undefined) data.endpoint = input.endpoint;
  if (input.targetService !== undefined) data.target_service = input.targetService;
  if (input.config !== undefined) data.config = input.config;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.apiGateway.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an API Gateway
 */
export async function deleteApiGateway(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiGateway.delete({
    where: { id },
  });
  });}
