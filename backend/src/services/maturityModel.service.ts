import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 269 — Platform Maturity Model
// Measures architecture, security, AI, data governance, observability,
// operations, DX, marketplace ops, customer experience, vendor success,
// compliance, and platform reliability across maturity Levels 1 (Initial)
// → 5 (Optimized), with measurable assessment criteria and continuous
// improvement plans.
// ============================================================

export const MATURITY_DIMENSIONS = ['architecture','security','ai','data_governance','observability','operations','dx','marketplace_ops','customer_experience','vendor_success','compliance','platform_reliability'] as const;

export function levelName(level: number): string {
  const names: Record<number, string> = { 1: 'Initial', 2: 'Managed', 3: 'Defined', 4: 'Quantitatively Managed', 5: 'Optimized' };
  return names[level] ?? 'Initial';
}

export function overallMaturity(levels: Record<string, number>): number {
  const vals = Object.values(levels).filter(l => l >= 1 && l <= 5);
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 1;
}

export function improvementPlan(dimension: string, level: number): string[] {
  const base: Record<string, string[]> = {
    security: ['Implement security scanning in CI', 'Adopt threat modeling per release', 'Continuous security monitoring'],
    observability: ['Centralized logging', 'Distributed tracing', 'Predictive failure detection'],
    ai: ['Document model governance', 'Add guardrails + human review', 'Continuous drift monitoring'],
    data_governance: ['PII classification', 'Data contracts', 'Automated quality monitoring'],
  };
  const steps = base[dimension] ?? ['Define metrics', 'Automate measurement', 'Optimize process'];
  return steps.slice(0, Math.min(3, Math.max(1, level)));
}

export function gapAnalysis(current: Record<string, number>, target: Record<string, number>): Array<{ dimension: string; current: number; target: number; gap: number }> {
  return Object.entries(target)
    .map(([dimension, t]) => ({ dimension, current: current[dimension] ?? 1, target: t, gap: Math.max(0, t - (current[dimension] ?? 1)) }))
    .filter(g => g.gap > 0)
    .sort((a, b) => b.gap - a.gap);
}

// ---- Prisma wrappers ----

export async function upsertDimension(dimension: string, level: number, criteria?: string[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('maturityModel.service'), async (dbtx) => {
  const prisma = dbtx;

  if (level < 1 || level > 5) throw createError(400, 'INVALID_LEVEL', 'level must be 1-5');
  if (!MATURITY_DIMENSIONS.includes(dimension as any)) throw createError(400, 'INVALID_DIMENSION', `dimension must be one of ${MATURITY_DIMENSIONS.join(', ')}`);
  const existing = await prisma.maturityDimension.findUnique({ where: { dimension } });
  if (existing) return prisma.maturityDimension.update({ where: { id: existing.id }, data: { level, criteria: (criteria ?? []) as Prisma.InputJsonValue } });
  return prisma.maturityDimension.create({ data: withTenantId({ dimension, level, criteria: (criteria ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listDimensions() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.maturityDimension.findMany({ orderBy: { dimension: 'asc' } }));
}

export async function createAssessment(period: string, levels: Record<string, number>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('maturityModel.service'), async (dbtx) => {
  const prisma = dbtx;

  const overall = overallMaturity(levels);
  const existing = await prisma.maturityAssessment.findUnique({ where: { period } });
  if (existing) return prisma.maturityAssessment.update({ where: { id: existing.id }, data: { dimensions: levels as Prisma.InputJsonValue, overall } });
  return prisma.maturityAssessment.create({ data: withTenantId({ period, dimensions: levels as Prisma.InputJsonValue, overall }) });
  });}

export async function listAssessments() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.maturityAssessment.findMany({ orderBy: { period: 'desc' }, take: 50 }));
}
