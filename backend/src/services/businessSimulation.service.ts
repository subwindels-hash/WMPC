import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 244 — Business Simulation Platform
// Simulate pricing, promotions, tax, inventory, supply chain, logistics,
// fraud rules, security policy, AI decisions, marketplace rules, financial
// forecasts before deployment; scenario comparison, impact analysis, AI
// recommendations, rollback planning, executive reports.
// ============================================================

export const SIM_DOMAINS = ['pricing','promotions','tax','inventory','supply_chain','logistics','fraud_rules','security_policy','ai_decisions','marketplace_rules','financial_forecast'] as const;

export function priceElasticity(priceChangePct: number, demandChangePct: number): { elasticity: number; elastic: boolean } {
  const e = priceChangePct !== 0 ? Math.round((demandChangePct / priceChangePct) * 100) / 100 : 0;
  return { elasticity: e, elastic: Math.abs(e) > 1 };
}

export function promoImpact(redemptionRate: number, margin: number, expectedUplift: number): { revenueImpact: number; profitable: boolean } {
  const revenueImpact = Math.round(expectedUplift * redemptionRate * 100) / 100;
  return { revenueImpact, profitable: revenueImpact > 0 && margin >= 0 };
}

export function fraudRuleSimulation(currentDetectionRate: number, newRuleDetectionRate: number, falsePositiveRate: number): { improvementPct: number; falsePositiveCost: number; adopt: boolean } {
  const improvementPct = Math.max(0, Math.round((newRuleDetectionRate - currentDetectionRate) * 100) / 100);
  return { improvementPct, falsePositiveCost: Math.round(falsePositiveRate * 100), adopt: improvementPct >= 5 && falsePositiveRate <= 0.15 };
}

export function scenarioCompare(scenarios: Array<{ name: string; projectedRevenue: number; risk: number }>): { best: string; safest: string } {
  const sorted = [...scenarios].sort((a, b) => b.projectedRevenue - a.projectedRevenue);
  const safest = [...scenarios].sort((a, b) => a.risk - b.risk)[0];
  return { best: sorted[0].name, safest: safest.name };
}

export function rollbackPlan(changes: string[], rollbackSteps: Record<string, string[]>): { ready: boolean; missing: string[] } {
  const missing = changes.filter(c => !rollbackSteps[c] || rollbackSteps[c].length === 0);
  return { ready: missing.length === 0, missing };
}

// ---- Prisma wrappers ----

export async function createScenario(name: string, domain: string, parameters?: Record<string, unknown>, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('businessSimulation.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!SIM_DOMAINS.includes(domain as any)) throw createError(400, 'INVALID_DOMAIN', `domain must be one of ${SIM_DOMAINS.join(', ')}`);
  return prisma.simulationScenario.create({ data: withTenantId({ name, domain, parameters: (parameters ?? {}) as Prisma.InputJsonValue, created_by: createdBy }) });
  });}

export async function listScenarios(domain?: string, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.simulationScenario.findMany({ where: { ...(domain ? { domain } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 }));
}

export async function runScenario(scenarioId: number, runNumber: number, outcome?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('businessSimulation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.simulationRun.create({ data: withTenantId({ scenario_id: scenarioId, run_number: runNumber, outcome: (outcome ?? {}) as Prisma.InputJsonValue, status: 'DONE' }) });
  });}

export async function listRuns(scenarioId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.simulationRun.findMany({ where: { scenario_id: scenarioId }, orderBy: { run_number: 'desc' }, take: 20 }));
}
