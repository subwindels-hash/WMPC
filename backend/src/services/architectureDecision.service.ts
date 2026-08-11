import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// ============================================================
// Architecture Decision Module (ADR)
// ============================================================

/**
 * Create a new Architecture Decision
 */
export async function createArchitectureDecision(input: {
  title: string;
  status?: string;
  context: string;
  decision: string;
  consequences?: string;
  tags?: string[];
  createdBy?: number;
}) {
  return prisma.architectureDecision.create({
    data: withTenantId({
      title: input.title,
      status: input.status || 'PROPOSED',
      context: input.context,
      decision: input.decision,
      consequences: input.consequences,
      tags: input.tags || [],
      created_by: input.createdBy,
    }),
  });
}

/**
 * List all Architecture Decisions
 */
export async function listArchitectureDecisions(
  status?: string,
  tag?: string,
  createdBy?: number
) {
  return prisma.architectureDecision.findMany({
    where: {
      status: status,
      tags: tag ? { has: tag } : undefined,
      created_by: createdBy,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Architecture Decision
 */
export async function getArchitectureDecision(id: number) {
  return prisma.architectureDecision.findUnique({
    where: { id },
  });
}

/**
 * Update an Architecture Decision
 */
export async function updateArchitectureDecision(
  id: number,
  input: {
    title?: string;
    status?: string;
    context?: string;
    decision?: string;
    consequences?: string;
    tags?: string[];
    createdBy?: number;
  }
) {
  const data: Record<string, unknown> = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.status !== undefined) data.status = input.status;
  if (input.context !== undefined) data.context = input.context;
  if (input.decision !== undefined) data.decision = input.decision;
  if (input.consequences !== undefined) data.consequences = input.consequences;
  if (input.tags !== undefined) data.tags = input.tags;
  if (input.createdBy !== undefined) data.created_by = input.createdBy;

  return prisma.architectureDecision.update({
    where: { id },
    data,
  });
}

/**
 * Delete an Architecture Decision
 */
export async function deleteArchitectureDecision(id: number) {
  return prisma.architectureDecision.delete({
    where: { id },
  });
}
