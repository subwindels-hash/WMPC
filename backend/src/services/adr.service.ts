import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Architecture Decision Record (ADR) Module
// ============================================================

/**
 * Create a new Architecture Decision Record
 */
export async function createAdr(input: {
  title: string;
  context: string;
  decision: string;
  consequences?: string;
  status?: string;
  tags?: string[];
  createdBy?: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('adr.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.adr.create({
    data: withTenantId({
      title: input.title,
      context: input.context,
      decision: input.decision,
      consequences: input.consequences,
      status: input.status ?? 'PROPOSED',
      tags: input.tags ?? [],
      created_by: input.createdBy,
    }),
  });
  });}

/**
 * List all Architecture Decision Records
 */
export async function listAdrs(status?: string, tag?: string) {
  return withTenantContext(adrPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.adr.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(tag ? { tags: { has: tag } } : {}),
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific Architecture Decision Record by ID
 */
export async function getAdr(id: number) {
  return withTenantContext(adrPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.adr.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an Architecture Decision Record
 */
export async function updateAdr(
  id: number,
  input: {
    title?: string;
    context?: string;
    decision?: string;
    consequences?: string;
    status?: string;
    tags?: string[];
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('adr.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.context !== undefined) data.context = input.context;
  if (input.decision !== undefined) data.decision = input.decision;
  if (input.consequences !== undefined) data.consequences = input.consequences;
  if (input.status !== undefined) data.status = input.status;
  if (input.tags !== undefined) data.tags = input.tags;

  return prisma.adr.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Architecture Decision Record
 */
export async function deleteAdr(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('adr.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.adr.delete({
    where: { id },
  });
  });}

/**
 * Search ADRs by title
 */
export async function searchAdrs(query: string) {
  return withTenantContext(adrPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.adr.findMany({
    where: {
      title: { contains: query, mode: 'insensitive' },
    },
    orderBy: { created_at: 'desc' },
    take: 20,
  });

  });
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function adrPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'adr.public',
    requestId: undefined,
  };
}
