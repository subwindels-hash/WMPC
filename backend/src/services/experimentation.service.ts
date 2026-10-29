import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 19 Step 179 — Experimentation & Feature Optimization Platform
// A/B and multivariate testing, feature/AI experiments, canary releases,
// experiment dashboards, statistical analysis, automatic rollback, AI
// experiment recommendations, performance comparison. Reuses Feature Flags
// Step 153 (canary/percentage/kill switch) + CMS A/B tests Step 142 — no
// second flag/traffic-split system.
// ============================================================

export function assignVariant(userHash: number, variants: Array<{ name: string; weight: number }>): string {
  const total = variants.reduce((a, v) => a + v.weight, 0);
  if (!total) return variants[0]?.name ?? 'control';
  const bucket = userHash % 100;
  let acc = 0;
  for (const v of variants) {
    acc += Math.round((v.weight / total) * 100);
    if (bucket < acc) return v.name;
  }
  return variants[variants.length - 1].name;
}

export function conversionRate(conversions: number, impressions: number): number {
  return impressions ? Math.round((conversions / impressions) * 10000) / 100 : 0;
}

export function liftPercent(controlRate: number, variantRate: number): number {
  if (!controlRate) return 0;
  return Math.round(((variantRate - controlRate) / controlRate) * 10000) / 100;
}

export function significant(pValue: number, alpha = 0.05): boolean {
  return pValue < alpha;
}

export function recommendRollback(metrics: Array<{ metric: string; control_value?: number | null; variant_value?: number | null; p_value?: number | null; significant: boolean }>): { rollback: boolean; reasons: string[] } {
  const reasons: string[] = [];
  for (const m of metrics) {
    if (!m.significant) continue;
    if (m.variant_value != null && m.control_value != null && m.variant_value < m.control_value) {
      reasons.push(`${m.metric} significantly worse (${m.variant_value} vs ${m.control_value}, p=${m.p_value})`);
    }
  }
  return { rollback: reasons.length > 0, reasons };
}

export function trafficEligible(trafficPct: number, userHash: number): boolean {
  return userHash % 100 < trafficPct;
}

export function experimentHealth(daysRunning: number, samples: number, minSamples = 1000): { adequate: boolean; pctOfTarget: number } {
  const pct = Math.min(100, Math.round((samples / minSamples) * 100));
  return { adequate: samples >= minSamples, pctOfTarget: pct };
}

// ---- Prisma wrappers ----

export async function createExperiment(name: string, description: string | undefined, hypothesis: string | undefined, trafficPct = 100, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('experimentation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.experiment.create({ data: withTenantId({ name, description, hypothesis, traffic_pct: trafficPct, created_by: createdBy }) });
  });}

export async function listExperiments(status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.experiment.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 }));
}

export async function addVariant(experimentId: number, name: string, config?: Record<string, unknown>, weight = 50) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('experimentation.service'), async (dbtx) => {
  const prisma = dbtx;

  const exp = await prisma.experiment.findUnique({ where: { id: experimentId } });
  if (!exp) throw createError(404, 'NOT_FOUND', 'Experiment not found');
  return prisma.experimentVariant.create({ data: withTenantId({ experiment_id: experimentId, name, config: (config ?? {}) as any, weight }) });
  });}

export async function recordMetric(experimentId: number, metric: string, controlValue: number, variantValue: number, pValue: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('experimentation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.experimentMetric.create({ data: withTenantId({ experiment_id: experimentId, metric, control_value: controlValue, variant_value: variantValue, p_value: pValue, significant: significant(pValue) }) });
  });}

export async function updateExperimentStatus(experimentId: number, status: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('experimentation.service'), async (dbtx) => {
  const prisma = dbtx;

  const allowed = ['DRAFT','RUNNING','PAUSED','COMPLETED','ROLLED_BACK'];
  if (!allowed.includes(status)) throw createError(400, 'INVALID_STATUS', `status must be one of ${allowed.join(', ')}`);
  return prisma.experiment.update({ where: { id: experimentId }, data: { status } });
  });}
