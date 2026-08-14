
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
const prisma = new PrismaClient(prismaClientOptions());
// Step 167 Learning & Certification Platform
export function learningProgressPct(completed: number, total: number): number {
  if (total===0) return 0;
  return Math.min(100, Math.round((completed/total)*100));
}
export function assessmentScore(correct: number, total: number): { score: number; passed: boolean } {
  const score = total===0?0:Math.round((correct/total)*100);
  return { score, passed: score>=70 };
}
export function ceCredits(completedCourses: number, hoursPerCourse=2): number {
  return completedCourses * hoursPerCourse;
}
export function certificationEligibility(progressPct: number, assessmentPassed: boolean): boolean {
  return progressPct>=80 && assessmentPassed;
}
export async function createLearningPath(name: string, description?: string, courses?: Array<{ program_id: number; order: number }>, durationHours=0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('learningPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.learningPath.create({ data: withTenantId({ name, description, courses: courses as any ?? [], duration_hours: durationHours, is_active:true }) });
  });}
export async function createAssessment(programId: number, title: string, questions: Array<{ q: string; options: string[]; answer: string; points?: number }>, passingScore=70, durationMin=60) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('learningPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assessment.create({ data: withTenantId({ program_id: programId, title, questions: questions as any, passing_score: passingScore, duration_min: durationMin }) });
  });}
export async function submitAssessment(assessmentId: number, userId: number, answers: Record<string, string>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('learningPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const assessment = await prisma.assessment.findUnique({ where:{ id:assessmentId } });
  if (!assessment) throw new Error('Assessment not found');
  const questions = assessment.questions as any[];
  let correct=0;
  for (const q of questions) {
    const userAns = answers[q.q];
    if (userAns===q.answer) correct++;
  }
  const result = assessmentScore(correct, questions.length);
  return prisma.assessmentResult.create({ data: withTenantId({ assessment_id: assessmentId, user_id: userId, score: result.score, passed: result.passed, answers: answers as any }) });
  });}
