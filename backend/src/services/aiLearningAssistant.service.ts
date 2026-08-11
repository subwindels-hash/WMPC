import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Learning Assistant Module
// ============================================================

/**
 * Create a new AI learning assistant record
 */
export async function createAiLearningAssistant(input: {
  name: string;
  description?: string;
  specialty?: string;
  modelId?: string;
  isActive?: boolean;
}) {
  return prisma.aiLearningAssistant.create({
    data: withTenantId({
      name: input.name,
      description: input.description,
      specialty: input.specialty,
      model_id: input.modelId,
      is_active: input.isActive ?? true,
    }),
  });
}

/**
 * List AI learning assistants
 */
export async function listAiLearningAssistants(specialty?: string, isActive?: boolean) {
  return prisma.aiLearningAssistant.findMany({
    where: {
      ...(specialty ? { specialty } : {}),
      ...(isActive !== undefined ? { is_active: isActive } : {}),
    },
    orderBy: { name: 'asc' },
    take: 50,
  });
}

/**
 * Get a specific AI learning assistant by ID
 */
export async function getAiLearningAssistant(id: number) {
  return prisma.aiLearningAssistant.findUnique({
    where: { id },
  });
}

/**
 * Update an AI learning assistant
 */
export async function updateAiLearningAssistant(
  id: number,
  input: {
    name?: string;
    description?: string;
    specialty?: string;
    modelId?: string;
    isActive?: boolean;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.description !== undefined) data.description = input.description;
  if (input.specialty !== undefined) data.specialty = input.specialty;
  if (input.modelId !== undefined) data.model_id = input.modelId;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.aiLearningAssistant.update({
    where: { id },
    data,
  });
}

/**
 * Delete an AI learning assistant
 */
export async function deleteAiLearningAssistant(id: number) {
  return prisma.aiLearningAssistant.delete({
    where: { id },
  });
}
