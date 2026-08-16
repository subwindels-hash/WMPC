import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — Knowledge & learning catalog read posture.
// Tutorial + skill-assessment listings are a PLATFORM catalog
// (router is AUTH but lists are not user-filtered — any tenant's
// academy content must show). Post-FORCE an unscoped base read
// returns zero rows and the academy would empty.
// ------------------------------------------------------------------
export function knowledgeLearningPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'knowledgeLearning.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Step 249 — Knowledge & Learning Platform
// LMS, knowledge base, interactive tutorials, certification programs, AI
// learning assistant, documentation portal, training videos, skill
// assessments, developer/vendor/admin academies. Extends Step 167 Learning
// Platform + Step 142 CMS knowledge base — not a second LMS.
// ============================================================

export function tutorialRecommended(audience: string, topic: string): string {
  const t = topic.toLowerCase();
  if (t.includes('api')) return `api-${audience}-guide`;
  if (t.includes('payment')) return `payments-${audience}-guide`;
  if (t.includes('ai')) return `ai-${audience}-guide`;
  return `${t.replace(/\s+/g, '-').slice(0, 40)}-${audience}-guide`;
}

export function assessmentStats(assessment: { attempts: number; pass_count: number }): { passRate: number; needsReview: boolean } {
  const passRate = assessment.attempts ? Math.round((assessment.pass_count / assessment.attempts) * 100) : 0;
  return { passRate, needsReview: assessment.attempts > 10 && passRate < 60 };
}

export function skillGap(current: Record<string, number>, required: Record<string, number>): Array<{ skill: string; gap: number }> {
  return Object.entries(required)
    .map(([skill, target]) => ({ skill, gap: Math.max(0, target - (current[skill] ?? 0)) }))
    .filter(g => g.gap > 0)
    .sort((a, b) => b.gap - a.gap);
}

export function learningPathRecommendation(completed: string[], catalog: Array<{ title: string; prerequisites: string[] }>): string[] {
  return catalog
    .filter(c => c.prerequisites.every(p => completed.includes(p)) && !completed.includes(c.title))
    .map(c => c.title)
    .slice(0, 5);
}

// ---- Prisma wrappers ----

export async function createTutorial(title: string, audience: string, category: string, contentUrl?: string, durationMin?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('knowledgeLearning.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.tutorial.create({ data: withTenantId({ title, audience, category, content_url: contentUrl, duration_min: durationMin }) });
  });}

export async function listTutorials(audience?: string, category?: string) {
  // Module 34 — platform academy catalog (AUTH but not user-filtered).
  return withTenantContext(knowledgeLearningPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.tutorial.findMany({ where: { ...(audience ? { audience } : {}), ...(category ? { category } : {}) }, orderBy: { title: 'asc' } });
  });
}

export async function createSkillAssessment(title: string, skill: string, questions: Array<Record<string, unknown>>, passingScore = 70) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('knowledgeLearning.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.skillAssessment.create({ data: withTenantId({ title, skill, questions: questions as Prisma.InputJsonValue, passing_score: passingScore }) });
  });}

export async function recordAssessmentAttempt(assessmentId: number, passed: boolean) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('knowledgeLearning.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.skillAssessment.update({ where: { id: assessmentId }, data: { attempts: { increment: 1 }, ...(passed ? { pass_count: { increment: 1 } } : {}) } });
  });}

export async function listSkillAssessments(skill?: string) {
  // Module 34 — platform academy catalog (AUTH but not user-filtered).
  return withTenantContext(knowledgeLearningPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.skillAssessment.findMany({ where: skill ? { skill, is_active: true } : { is_active: true }, orderBy: { title: 'asc' } });
  });
}
