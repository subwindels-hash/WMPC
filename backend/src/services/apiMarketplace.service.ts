import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// API Marketplace Module
// ============================================================

/**
 * Create a new API Marketplace entry
 */
export async function createApiMarketplace(input: {
  apiId: number;
  name: string;
  description?: string;
  pricing?: Record<string, unknown>;
  isPublic?: boolean;
}) {
  return prisma.apiMarketplace.create({
    data: withTenantId({
      api_id: input.apiId,
      name: input.name,
      description: input.description,
      pricing: input.pricing as unknown as Record<string, unknown>,
      is_public: input.isPublic !== undefined ? input.isPublic : true,
    }),
  });
}

/**
 * List all API Marketplace entries
 */
export async function listApiMarketplaces(apiId?: number, isPublic?: boolean) {
  return prisma.apiMarketplace.findMany({
    where: {
      api_id: apiId,
      is_public: isPublic,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific API Marketplace entry
 */
export async function getApiMarketplace(id: number) {
  return prisma.apiMarketplace.findUnique({
    where: { id },
  });
}

/**
 * Get API Marketplace by api_id
 */
export async function getApiMarketplaceByApiId(apiId: number) {
  return prisma.apiMarketplace.findUnique({
    where: { api_id: apiId },
  });
}

/**
 * Update an API Marketplace entry
 */
export async function updateApiMarketplace(
  id: number,
  input: {
    name?: string;
    description?: string;
    pricing?: Record<string, unknown>;
    isPublic?: boolean;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.pricing !== undefined) data.pricing = input.pricing;
  if (input.isPublic !== undefined) data.is_public = input.isPublic;

  return prisma.apiMarketplace.update({
    where: { id },
    data,
  });
}

/**
 * Delete an API Marketplace entry
 */
export async function deleteApiMarketplace(id: number) {
  return prisma.apiMarketplace.delete({
    where: { id },
  });
}
