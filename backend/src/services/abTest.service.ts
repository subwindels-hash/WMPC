import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// A/B Testing Module
// ============================================================

/**
 * Create a new A/B test
 */
export async function createAbTest(input: {
  name: string;
  pageId?: number;
  variants: Array<{ name: string; blocks: unknown; weight: number }>;
  trafficSplit?: Record<string, number>;
  status?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('abTest.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.abTest.create({
    data: withTenantId({
      name: input.name,
      page_id: input.pageId,
      variants: input.variants as Prisma.InputJsonValue,
      traffic_split: input.trafficSplit as Prisma.InputJsonValue,
      status: input.status || 'DRAFT',
    }),
  });
  });}

/**
 * List all A/B tests
 */
export async function listAbTests(status?: string) {
  return withTenantContext(abTestPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.abTest.findMany({
    where: status ? { status } : {},
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific A/B test
 */
export async function getAbTest(id: number) {
  return withTenantContext(abTestPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.abTest.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an A/B test
 */
export async function updateAbTest(
  id: number,
  input: {
    name?: string;
    pageId?: number;
    variants?: Array<{ name: string; blocks: unknown; weight: number }>;
    trafficSplit?: Record<string, number>;
    status?: string;
    winnerVariant?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('abTest.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.pageId !== undefined) data.page_id = input.pageId;
  if (input.variants !== undefined) data.variants = input.variants;
  if (input.trafficSplit !== undefined) data.traffic_split = input.trafficSplit;
  if (input.status !== undefined) data.status = input.status;
  if (input.winnerVariant !== undefined) data.winner_variant = input.winnerVariant;

  return prisma.abTest.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an A/B test
 */
export async function deleteAbTest(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('abTest.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.abTest.delete({
    where: { id },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function abTestPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'abTest.public',
    requestId: undefined,
  };
}
