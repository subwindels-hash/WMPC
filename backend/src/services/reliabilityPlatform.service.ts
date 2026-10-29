import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 262 — Observability & Reliability Platform
// Centralized logging, distributed tracing, metrics, business-KPI
// monitoring, AI model/agent observability, API/DB/infra monitoring, RUM,
// synthetic monitoring, service dependency mapping, SLO/SLA dashboards,
// error-budget tracking, root-cause analysis, alert correlation, predictive
// failure detection, executive ops dashboard. Extends Step 148
// Observability + Step 170 SloSliSla — not a second telemetry stack.
// ============================================================

export function errorBudgetStatus(budgetPct: number): 'HEALTHY' | 'DEPLETING' | 'EXHAUSTED' {
  if (budgetPct <= 0) return 'EXHAUSTED';
  if (budgetPct < 30) return 'DEPLETING';
  return 'HEALTHY';
}

export function budgetConsumption(sloTarget: number, observed: number): { consumedPct: number; remainingPct: number } {
  const allowedErrors = 100 - sloTarget;
  const observedErrors = 100 - observed;
  const consumedPct = allowedErrors > 0 ? Math.round((observedErrors / allowedErrors) * 100) : 100;
  return { consumedPct: Math.min(200, consumedPct), remainingPct: Math.max(0, 100 - consumedPct) };
}

export function rcaHypothesis(symptoms: string[], dependencies: Array<{ service: string; error_rate: number }>): Array<{ service: string; likelihood: number }> {
  const score = (s: string) => {
    let l = 30;
    if (symptoms.some(x => s.toLowerCase().includes(x.toLowerCase().split(' ')[0]))) l += 40;
    return l;
  };
  return dependencies.map(d => ({ service: d.service, likelihood: Math.min(95, score(d.service) + Math.round(d.error_rate * 2)) })).sort((a, b) => b.likelihood - a.likelihood);
}

export function predictiveFailure(series: number[], threshold: number): { predicted: boolean; nextValue: number; trend: 'up' | 'down' | 'flat' } {
  if (series.length < 2) return { predicted: false, nextValue: series[0] ?? 0, trend: 'flat' };
  const last = series[series.length - 1];
  const prev = series[series.length - 2];
  const delta = last - prev;
  const nextValue = Math.round((last + delta) * 100) / 100;
  return { predicted: nextValue > threshold, nextValue, trend: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat' };
}

// ---- Prisma wrappers ----

export async function upsertErrorBudget(service: string, period: string, sloTarget: number, errorBudgetPct: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('reliabilityPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const status = errorBudgetStatus(errorBudgetPct);
  const existing = await prisma.errorBudget.findUnique({ where: { service_period: { service, period } } });
  if (existing) return prisma.errorBudget.update({ where: { id: existing.id }, data: { slo_target: sloTarget, error_budget_pct: errorBudgetPct, status } });
  return prisma.errorBudget.create({ data: withTenantId({ service, period, slo_target: sloTarget, error_budget_pct: errorBudgetPct, status }) });
  });}

export async function listErrorBudgets(service?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.errorBudget.findMany({ where: service ? { service } : {}, orderBy: { period: 'desc' }, take: 50 }));
}

export async function createRca(incidentId: string, service: string, symptoms?: string[], rootCause?: string, fix?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('reliabilityPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.rootCauseAnalysis.create({ data: withTenantId({ incident_id: incidentId, service, symptoms: (symptoms ?? []) as Prisma.InputJsonValue, root_cause: rootCause, fix }) });
  });}

export async function listRcas(service?: string, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.rootCauseAnalysis.findMany({ where: { ...(service ? { service } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 }));
}
