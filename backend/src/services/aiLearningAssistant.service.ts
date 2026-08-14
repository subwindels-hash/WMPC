import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — AI learning-assistant read posture.
// GET / + GET /:id are PUBLIC read-only listing/detail surfaces
// (aiLearningAssistant.routes.ts). Optional userId is a filter,
// not an auth-bound "my logs" path. Post-FORCE an unscoped base
// read returns zero rows.
// ------------------------------------------------------------------
export function aiLearningAssistantPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'aiLearningAssistant.public',
    requestId: undefined,
  };
}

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
  // Module 34 — public/admin listing (optional userId is a filter, not a user-owned path).
  return withTenantContext(aiLearningAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiLearningAssistant.findMany({
      where: {
        ...(userId ? { user_id: userId } : {}),
        ...(search ? { query: { contains: search, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}

/**
 * Get a specific interaction by ID
 */
export async function getAiLearningAssistant(id: number) {
  // Module 34 — public by-id read (id is the credential).
  return withTenantContext(aiLearningAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiLearningAssistant.findUnique({
      where: { id },
    });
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
