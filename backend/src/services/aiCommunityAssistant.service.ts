import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Community Assistant Module
// ============================================================

/**
 * Create a new AI community assistant record
 */
export async function createAiCommunityAssistant(input: {
  name: string;
  description?: string;
  communityId?: number;
  capabilities: string[];
  isActive?: boolean;
}) {
  return prisma.aiCommunityAssistant.create({
    data: withTenantId({
      name: input.name,
      description: input.description,
      community_id: input.communityId,
      capabilities: input.capabilities,
      is_active: input.isActive ?? true,
    }),
  });
}

/**
 * List AI community assistants
 */
export async function listAiCommunityAssistants(communityId?: number, isActive?: boolean) {
  return prisma.aiCommunityAssistant.findMany({
    where: {
      ...(communityId ? { community_id: communityId } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
    },
    orderBy: { name: 'asc' },
    take: 50,
  });
}

/**
 * Get a specific AI community assistant by ID
 */
export async function getAiCommunityAssistant(id: number) {
  return prisma.aiCommunityAssistant.findUnique({
    where: { id },
  });
}

/**
 * Update an AI community assistant
 */
export async function updateAiCommunityAssistant(
  id: number,
  input: {
    name?: string;
    description?: string;
    communityId?: number;
    capabilities?: string[];
    isActive?: boolean;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.communityId !== undefined) data.community_id = input.communityId;
  if (input.capabilities !== undefined) data.capabilities = input.capabilities;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.aiCommunityAssistant.update({
    where: { id },
    data,
  });
}

/**
 * Delete an AI community assistant
 */
export async function deleteAiCommunityAssistant(id: number) {
  return prisma.aiCommunityAssistant.delete({
    where: { id },
  });
}

/**
 * Toggle AI community assistant active status
 */
export async function toggleAiCommunityAssistant(id: number, isActive: boolean) {
  return prisma.aiCommunityAssistant.update({
    where: { id },
    data: { is_active: isActive },
  });
}
