import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 22 Part XVIII — Enterprise Delivery Framework &
// Reference Implementation (Steps 221–240, v4.2)
// Formalizes Part XVII's standards into concrete, maintained
// repositories — one step per repository/framework (221–240):
// Reference Implementation, API, Database, Event, Architecture,
// Infrastructure, Design System, AI, Security, Testing, DevSecOps,
// Developer Experience, Documentation, Operations, Compliance
// Evidence, Performance, Release & Lifecycle, Knowledge, Governance
// & Portfolio, Continuous Evolution.
// ============================================================

export const REPO_CATEGORIES = ['reference_implementation','api','database','events','architecture','infrastructure','design_system','ai','security','testing','devsecops','dx','documentation','operations','compliance_evidence','performance','release_lifecycle','knowledge','governance_portfolio','continuous_evolution'] as const;

export const RELEASE_CRITERIA = [
  'API contract validation passes (100%)',
  'Additive DB migrations succeed',
  'Security gates pass',
  'AI safety validation passes',
  'Performance objectives met',
  'WCAG 2.2 AA compliance verified',
  'DR validation completed',
  'Observability coverage verified',
  'Docs updated',
  'Compliance evidence generated',
  'Runbooks approved',
  'Executive production-readiness review completed',
] as const;


// ------------------------------------------------------------------
// Module 19 — the delivery-framework repository catalog is a
// PLATFORM-wide admin surface (repos/reference implementations span
// tenants). Post-FORCE an unscoped base read returns zero rows; these
// run under the explicit SUPER_ADMIN context (constructed directly).
// ------------------------------------------------------------------
export function deliveryFrameworkPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'deliveryFramework.admin',
    requestId: undefined,
  };
}

export function repoCoverage(repos: Array<{ status: string }>): { populated: number; draft: number; stale: number; pct: number } {
  const populated = repos.filter(r => r.status === 'POPULATED').length;
  const stale = repos.filter(r => r.status === 'STALE').length;
  return { populated, draft: repos.length - populated - stale, stale, pct: repos.length ? Math.round((populated / repos.length) * 100) : 0 };
}

export function devsecopsGate(stages: Array<{ name: string; gate_passed: boolean }>): { passed: boolean; blockers: string[]; pct: number } {
  const blockers = stages.filter(s => !s.gate_passed).map(s => s.name);
  return { passed: blockers.length === 0, blockers, pct: stages.length ? Math.round(((stages.length - blockers.length) / stages.length) * 100) : 100 };
}

export function releaseReadiness(checklist: Array<{ criterion: string; passed: boolean }>): { ready: boolean; failed: string[]; pct: number } {
  const failed = checklist.filter(c => !c.passed).map(c => c.criterion);
  return { ready: failed.length === 0, failed, pct: checklist.length ? Math.round(((checklist.length - failed.length) / checklist.length) * 100) : 0 };
}

export function complianceEvidence(evidence: Array<{ regulation: string; items: number }>, minItemsPerReg = 3): { sufficient: boolean; insufficient: string[] } {
  const insufficient = evidence.filter(e => e.items < minItemsPerReg).map(e => e.regulation);
  return { sufficient: insufficient.length === 0, insufficient };
}

export function dxReadiness(metrics: { sdkSamples: number; mockServices: number; cliTools: number; docsPct: number }): { score: number; ready: boolean } {
  const score = Math.max(0, Math.min(100, Math.round(metrics.sdkSamples * 10 + metrics.mockServices * 15 + metrics.cliTools * 10 + metrics.docsPct * 0.6)));
  return { score, ready: score >= 70 };
}

export function evolutionCadence(reviews: Array<{ review_type: string; status: string }>, due: string[]): { onTrack: boolean; missing: string[] } {
  const done = new Set(reviews.filter(r => r.status === 'COMPLETED').map(r => r.review_type));
  const missing = due.filter(d => !done.has(d));
  return { onTrack: missing.length === 0, missing };
}

export function referencePatternsValid(patterns: string[]): { ok: boolean; invalid: string[] } {
  const valid = ['clean_architecture','ddd','solid','12_factor','event_driven','api_first'];
  const invalid = patterns.filter(p => !valid.includes(p));
  return { ok: invalid.length === 0, invalid };
}

// ---- Prisma wrappers ----

export async function createRepository(step: number, category: string, name: string, description?: string, url?: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  if (step < 221 || step > 240) throw createError(400, 'INVALID_STEP', 'step must be 221-240');
  if (!REPO_CATEGORIES.includes(category as any)) throw createError(400, 'INVALID_CATEGORY', `category must be one of ${REPO_CATEGORIES.join(', ')}`);
  return prisma.deliveryRepository.create({ data: withTenantId({ step, category, name, description, url, status: 'DRAFT' }) });
  });}

export async function listRepositories(category?: string, status?: string) {
  // Module 19 — platform-wide admin catalog read.
  return withTenantContext(deliveryFrameworkPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.deliveryRepository.findMany({ where: { ...(category ? { category } : {}), ...(status ? { status } : {}) }, orderBy: { step: 'asc' } });
  });
}

export async function markPopulated(repoId: number, artifactCount: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.deliveryRepository.update({ where: { id: repoId }, data: { status: 'POPULATED', artifact_count: artifactCount } });
  });}

export async function addReferenceImplementation(repoId: number, artifact: string, pattern = 'clean_architecture', contentUrl?: string) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  const v = referencePatternsValid([pattern]);
  if (!v.ok) throw createError(400, 'INVALID_PATTERN', v.invalid.join(', '));
  return prisma.referenceImplementation.create({ data: withTenantId({ repo_id: repoId, artifact, pattern, content_url: contentUrl }) });
  });}

export async function listReferenceImplementations(repoId?: number) {
  // Module 19 — platform-wide admin catalog read.
  return withTenantContext(deliveryFrameworkPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.referenceImplementation.findMany({ where: repoId ? { repo_id: repoId } : {}, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function createPipelineStage(name: string, stage = 'code', gatePassed = false) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.devSecOpsPipeline.create({ data: withTenantId({ name, stage, gate_passed: gatePassed, last_run_at: new Date() }) });
  });}

export async function listPipelines(stage?: string) {
  return prisma.devSecOpsPipeline.findMany({ where: stage ? { stage } : {}, orderBy: [{ stage: 'asc' }, { name: 'asc' }] });
}

export async function setGatePassed(pipelineId: number, passed: boolean) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.devSecOpsPipeline.update({ where: { id: pipelineId }, data: { gate_passed: passed, last_run_at: new Date() } });
  });}

export async function createEvolutionReview(reviewType: string, period: string, findings?: Array<Record<string, unknown>>, actions?: Array<Record<string, unknown>>) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.evolutionReview.create({ data: withTenantId({ review_type: reviewType, period, findings: (findings ?? []) as Prisma.InputJsonValue, actions: (actions ?? []) as Prisma.InputJsonValue }) });
  });}

export async function completeEvolutionReview(reviewId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('deliveryFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.evolutionReview.update({ where: { id: reviewId }, data: { status: 'COMPLETED', conducted_at: new Date() } });
  });}

export async function listEvolutionReviews(reviewType?: string) {
  return prisma.evolutionReview.findMany({ where: reviewType ? { review_type: reviewType } : {}, orderBy: { created_at: 'desc' }, take: 50 });
}
