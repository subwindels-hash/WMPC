import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// AI Community Assistant Module
// Realigned 2026-08-12 to the authoritative schema model, which is a
// Q&A INTERACTION LOG (query/response/context) — not an assistant
// profile registry (no name/description/community_id/capabilities/
// is_active columns exist in the frozen baseline).
// ============================================================

/**
 * Record a community assistant interaction (query + response)
 */
export async function createAiCommunityAssistant(input: {
  query: string;
  response: string;
  context?: Record<string, unknown>;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiCommunityAssistant.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiCommunityAssistant.create({
    data: withTenantId({
      query: input.query,
      response: input.response,
      context: input.context as Prisma.InputJsonValue,
    }),
  });
  });}

/**
 * List community assistant interactions (optional full-text-ish search on the query)
 */
export async function listAiCommunityAssistants(search?: string, limit?: number) {
  return withTenantContext(aiCommunityAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiCommunityAssistant.findMany({
    where: {
      ...(search ? { query: { contains: search, mode: 'insensitive' as const } } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: limit ?? 50,
  });

  });
}

/**
 * Get a specific interaction by ID
 */
export async function getAiCommunityAssistant(id: number) {
  return withTenantContext(aiCommunityAssistantPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.aiCommunityAssistant.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an interaction (response correction / context annotation)
 */
export async function updateAiCommunityAssistant(
  id: number,
  input: {
    query?: string;
    response?: string;
    context?: Record<string, unknown>;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiCommunityAssistant.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Prisma.AiCommunityAssistantUpdateInput = {};
  if (input.query !== undefined) data.query = input.query;
  if (input.response !== undefined) data.response = input.response;
  if (input.context !== undefined) data.context = input.context as Prisma.InputJsonValue;

  return prisma.aiCommunityAssistant.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an interaction
 */
export async function deleteAiCommunityAssistant(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiCommunityAssistant.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.aiCommunityAssistant.delete({
    where: { id },
  });
  });}

/**
 * Toggle is not supported by this model (no is_active column) — kept as a
 * route-stable no-op delete so the API surface stays predictable.
 */
export async function toggleAiCommunityAssistant(id: number, _isActive: boolean) {
  return withTenantContext(aiCommunityAssistantPlatformContext(), (tx) =>
    tx.aiCommunityAssistant.findUnique({ where: { id } }),
  );
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function aiCommunityAssistantPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'aiCommunityAssistant.public',
    requestId: undefined,
  };
}
