import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 265 — Sustainability & ESG Intelligence
// Carbon footprint tracking, energy consumption monitoring, infra efficiency
// metrics, cloud sustainability metrics, green hosting analytics, vendor
// sustainability scores, supplier ESG evaluation, sustainability dashboards,
// carbon-reduction goals, ESG reports, regulatory sustainability reporting,
// benchmarking. Extends EsgReport/SustainabilityMetric/CarbonFootprint
// (Session 16 Feature Management) + featureManagement ESG helpers.
// ============================================================

export function carbonTrend(entries: Array<{ co2e_kg: number }>): { deltaPct: number; improving: boolean } {
  if (entries.length < 2) return { deltaPct: 0, improving: true };
  const first = entries[0].co2e_kg;
  const last = entries[entries.length - 1].co2e_kg;
  const deltaPct = first ? Math.round(((last - first) / first) * 1000) / 10 : 0;
  return { deltaPct, improving: last <= first };
}

export function goalStatus(currentTons: number, targetTons: number): 'ON_TRACK' | 'BEHIND' | 'ACHIEVED' {
  if (currentTons <= targetTons) return 'ACHIEVED';
  const over = ((currentTons - targetTons) / targetTons) * 100;
  return over > 20 ? 'BEHIND' : 'ON_TRACK';
}

export function esgScore(environmental: number, social: number, governance: number): number {
  return Math.round((environmental + social + governance) / 3);
}

export function supplierEsg(sustainabilityScores: Array<{ score: number }>): { avg: number; highRisk: number } {
  const avg = sustainabilityScores.length ? Math.round(sustainabilityScores.reduce((a, s) => a + s.score, 0) / sustainabilityScores.length) : 0;
  return { avg, highRisk: sustainabilityScores.filter(s => s.score < 50).length };
}

// ---- Prisma wrappers ----

export async function recordSustainabilityMetric(metricType: string, value: number, unit: string, period: string, region?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('esgIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.sustainabilityMetric.create({ data: withTenantId({ metric_type: metricType, value, unit, period, region }) });
  });}

export async function recordCarbonFootprint(scope: string, source: string, co2eKg: number, period: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('esgIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.carbonFootprint.create({ data: withTenantId({ scope, source, co2e_kg: co2eKg, period }) });
  });}

export async function listCarbonFootprints(period?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.carbonFootprint.findMany({ where: period ? { period } : {}, orderBy: { created_at: 'desc' }, take: 100 }));
}

export async function createCarbonGoal(year: number, targetTons: number, baselineTons: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('esgIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.carbonGoal.create({ data: withTenantId({ year, target_tons: targetTons, baseline_tons: baselineTons }) });
  });}

export async function upsertEsgReport(period: string, environmental: number, social: number, governance: number, data?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('esgIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const overall = esgScore(environmental, social, governance);
  const existing = await prisma.esgReport.findUnique({ where: { period } });
  if (existing) return prisma.esgReport.update({ where: { id: existing.id }, data: { environmental_score: environmental, social_score: social, governance_score: governance, overall_score: overall, data: data as Prisma.InputJsonValue } });
  return prisma.esgReport.create({ data: withTenantId({ period, environmental_score: environmental, social_score: social, governance_score: governance, overall_score: overall, data: data as Prisma.InputJsonValue }) });
  });}

export async function listEsgReports() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.esgReport.findMany({ orderBy: { period: 'desc' }, take: 50 }));
}
