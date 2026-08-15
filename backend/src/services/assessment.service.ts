import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — Assessment catalog read posture.
// GET / + GET /:id are PUBLIC read-only catalog surfaces
// (assessment.routes.ts). Post-FORCE an unscoped base read
// returns zero rows and the certification catalog would empty.
// ------------------------------------------------------------------
export function assessmentPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'assessment.public',
    requestId: undefined,
  };
}

// ============================================================
// Assessment Module
// ============================================================

/**
 * Create a new Assessment
 */
export async function createAssessment(input: {
  programId: number;
  title: string;
  questions?: Array<Record<string, unknown>>;
  passingScore?: number;
  durationMin?: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assessment.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assessment.create({
    data: withTenantId({
      program_id: input.programId,
      title: input.title,
      questions: input.questions as Prisma.InputJsonValue,
      passing_score: input.passingScore || 70,
      duration_min: input.durationMin || 60,
    }),
  });
  });}

/**
 * List all Assessments
 */
export async function listAssessments(programId?: number) {
  // Module 34 — public certification-assessment catalog.
  return withTenantContext(assessmentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assessment.findMany({
      where: {
        program_id: programId,
      },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}

/**
 * Get a specific Assessment
 */
export async function getAssessment(id: number) {
  // Module 34 — public by-id catalog read (id is the credential).
  return withTenantContext(assessmentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assessment.findUnique({
      where: { id },
    });
  });
}

/**
 * Update an Assessment
 */
export async function updateAssessment(
  id: number,
  input: {
    programId?: number;
    title?: string;
    questions?: Array<Record<string, unknown>>;
    passingScore?: number;
    durationMin?: number;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assessment.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.programId !== undefined) data.program_id = input.programId;
  if (input.title !== undefined) data.title = input.title;
  if (input.questions !== undefined) data.questions = input.questions;
  if (input.passingScore !== undefined) data.passing_score = input.passingScore;
  if (input.durationMin !== undefined) data.duration_min = input.durationMin;

  return prisma.assessment.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an Assessment
 */
export async function deleteAssessment(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('assessment.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assessment.delete({
    where: { id },
  });
  });}
