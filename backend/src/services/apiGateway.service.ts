import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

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
  return prisma.apiGateway.create({
    data: withTenantId({
      name: input.name,
      endpoint: input.endpoint,
      target_service: input.targetService,
      config: input.config as unknown as Record<string, unknown>,
      is_active: input.isActive !== undefined ? input.isActive : true,
    }),
  });
}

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
}

/**
 * Delete an API Gateway
 */
export async function deleteApiGateway(id: number) {
  return prisma.apiGateway.delete({
    where: { id },
  });
}
