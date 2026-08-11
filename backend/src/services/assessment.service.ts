import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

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
  return prisma.assessment.create({
    data: withTenantId({
      program_id: input.programId,
      title: input.title,
      questions: input.questions as unknown as Array<Record<string, unknown>>,
      passing_score: input.passingScore || 70,
      duration_min: input.durationMin || 60,
    }),
  });
}

/**
 * List all Assessments
 */
export async function listAssessments(programId?: number) {
  return prisma.assessment.findMany({
    where: {
      program_id: programId,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}

/**
 * Get a specific Assessment
 */
export async function getAssessment(id: number) {
  return prisma.assessment.findUnique({
    where: { id },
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
}

/**
 * Delete an Assessment
 */
export async function deleteAssessment(id: number) {
  return prisma.assessment.delete({
    where: { id },
  });
}
