import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Assessment Result Module
// ============================================================

/**
 * Create a new Assessment Result
 */
export async function createAssessmentResult(input: {
  assessmentId: number;
  userId: number;
  score: number;
  answers?: Record<string, unknown>;
  passed?: boolean;
  completedAt?: Date;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assessmentResult.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assessmentResult.create({
    data: withTenantId({
      assessment_id: input.assessmentId,
      user_id: input.userId,
      score: input.score,
      answers: input.answers as Prisma.InputJsonValue,
      passed: input.passed ?? false,
      submitted_at: input.completedAt ?? new Date(),
    }),
  });
  });}

/**
 * List all Assessment Results
 */
export async function listAssessmentResults(
  assessmentId?: number,
  userId?: number,
  passed?: boolean
) {
  return withTenantContext(assessmentResultPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assessmentResult.findMany({
    where: {
      assessment_id: assessmentId,
      user_id: userId,
      passed: passed,
    },
    orderBy: { submitted_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific Assessment Result
 */
export async function getAssessmentResult(id: number) {
  return withTenantContext(assessmentResultPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assessmentResult.findUnique({
    where: { id },
  });

  });
}

/**
 * Get Assessment Result by assessment_id and user_id
 */
export async function getAssessmentResultByUser(assessmentId: number, userId: number) {
  return withTenantContext(assessmentResultPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assessmentResult.findUnique({
    where: {
      assessment_id_user_id: {
        assessment_id: assessmentId,
        user_id: userId,
      },
    },
  });

  });
}

/**
 * Update an Assessment Result
 */
export async function updateAssessmentResult(
  id: number,
  input: {
    score?: number;
    answers?: Record<string, unknown>;
    passed?: boolean;
    completedAt?: Date;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assessmentResult.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.score !== undefined) data.score = input.score;
  if (input.answers !== undefined) data.answers = input.answers;
  if (input.passed !== undefined) data.passed = input.passed;
  if (input.completedAt !== undefined) data.completed_at = input.completedAt;

  return prisma.assessmentResult.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Assessment Result
 */
export async function deleteAssessmentResult(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assessmentResult.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assessmentResult.delete({
    where: { id },
  });
  });}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function assessmentResultPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'assessmentResult.public',
    requestId: undefined,
  };
}
