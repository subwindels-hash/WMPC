import { PrismaClient, Prisma } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// AI Learning Assistant Module
// Realigned 2026-08-12 to the authoritative schema model, which is a
// per-user Q&A INTERACTION LOG (user_id/query/response/context) — not
// an assistant profile registry (no name/description/specialty/model_id/
// is_active columns exist in the frozen baseline).
// ============================================================

/**
 * Record a learning assistant interaction (query + response)
 */
export async function createAiLearningAssistant(input: {
  userId: number;
  query: string;
  response: string;
  context?: Record<string, unknown>;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiLearningAssistant.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiLearningAssistant.create({
    data: withTenantId({
      user_id: input.userId,
      query: input.query,
      response: input.response,
      context: input.context as Prisma.InputJsonValue,
    }),
  });
  });}

/**
 * List learning assistant interactions
 */
export async function listAiLearningAssistants(userId?: number, search?: string) {
  return prisma.aiLearningAssistant.findMany({
    where: {
      ...(userId ? { user_id: userId } : {}),
      ...(search ? { query: { contains: search, mode: 'insensitive' as const } } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific interaction by ID
 */
export async function getAiLearningAssistant(id: number) {
  return prisma.aiLearningAssistant.findUnique({
    where: { id },
  });
}

/**
 * Update an interaction (response correction / context annotation)
 */
export async function updateAiLearningAssistant(
  id: number,
  input: {
    query?: string;
    response?: string;
    context?: Record<string, unknown>;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiLearningAssistant.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Prisma.AiLearningAssistantUpdateInput = {};
  if (input.query !== undefined) data.query = input.query;
  if (input.response !== undefined) data.response = input.response;
  if (input.context !== undefined) data.context = input.context as Prisma.InputJsonValue;

  return prisma.aiLearningAssistant.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an interaction
 */
export async function deleteAiLearningAssistant(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiLearningAssistant.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiLearningAssistant.delete({
    where: { id },
  });
  });}
