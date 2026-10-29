import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 16 Step 153 — Feature Management, Accessibility & Sustainability
// Feature flags, canary/blue-green/percentage rollouts, tenant-specific features, kill switches, A/B testing.
// Accessibility: WCAG 2.2 AA. Sustainability: carbon footprint, packaging/green shipping, energy, ESG metrics.
// ============================================================

export function rolloutPercentage(userId: number, flagKey: string, percentage: number): boolean {
  // Deterministic hashing: user falls in rollout if hash % 100 < percentage
  let hash = 0;
  const str = `${flagKey}:${userId}`;
  for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash) + str.charCodeAt(i);
  const bucket = Math.abs(hash) % 100;
  return bucket < percentage;
}

export function canaryTraffic(totalTraffic: number, canaryPercent: number): { canary: number; control: number } {
  const canary = Math.round(totalTraffic * (canaryPercent / 100));
  return { canary, control: totalTraffic - canary };
}

export function evaluateAccessibility(issues: Array<{ impact: string }>): { score: number; level: 'A' | 'AA' | 'AAA'; status: 'PASS' | 'FAIL' } {
  const critical = issues.filter(i => i.impact === 'critical').length;
  const serious = issues.filter(i => i.impact === 'serious').length;
  const moderate = issues.filter(i => i.impact === 'moderate').length;
  const minor = issues.filter(i => i.impact === 'minor').length;
  const score = Math.max(0, 100 - critical * 25 - serious * 10 - moderate * 3 - minor * 1);
  let level: 'A' | 'AA' | 'AAA' = 'AAA';
  let status: 'PASS' | 'FAIL' = 'PASS';
  if (critical > 0) { level = 'A'; status = 'FAIL'; }
  else if (serious > 2) { level = 'A'; status = 'FAIL'; }
  else if (serious > 0 || moderate > 5) { level = 'AA'; status = score < 90 ? 'FAIL' : 'PASS'; }
  return { score, level, status };
}

export function calculateCarbonFootprint(input: { distanceKm: number; weightKg: number; transportMode: string; packagingMaterial?: string }): { co2eKg: number; breakdown: Record<string, number> } {
  const emissionFactors: Record<string, number> = { truck: 0.1, ship: 0.02, plane: 0.5, van: 0.15, bike: 0 };
  const transportFactor = emissionFactors[input.transportMode] ?? 0.1;
  const transportCo2 = input.distanceKm * input.weightKg * transportFactor / 1000;
  const packagingFactors: Record<string, number> = { recycled: 0.05, biodegradable: 0.03, compostable: 0.02, reusable: 0.01, plastic: 0.2 };
  const packagingCo2 = input.packagingMaterial ? (packagingFactors[input.packagingMaterial] ?? 0.1) * input.weightKg : 0;
  const total = Math.round((transportCo2 + packagingCo2) * 1000) / 1000;
  return { co2eKg: total, breakdown: { transport: Math.round(transportCo2 * 1000) / 1000, packaging: Math.round(packagingCo2 * 1000) / 1000 } };
}

export function esgScore(environmental: number, social: number, governance: number): { overall: number; level: 'LEADER' | 'AVERAGE' | 'LAGGARD' } {
  const overall = Math.round((environmental * 0.4 + social * 0.3 + governance * 0.3) * 100) / 100;
  let level: 'LEADER' | 'AVERAGE' | 'LAGGARD' = 'AVERAGE';
  if (overall >= 80) level = 'LEADER';
  else if (overall < 50) level = 'LAGGARD';
  return { overall, level };
}

export function killSwitchActive(killSwitches: Array<{ is_active: boolean; flag_id: number }>, flagId: number): boolean {
  return killSwitches.some(k => k.flag_id === flagId && k.is_active);
}

export async function createRollout(flagId: number, strategy: string, config: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.featureRollout.create({ data: { flag_id: flagId, strategy, config: config as any, status: 'DRAFT' } });
  });}

export async function startRollout(rolloutId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.featureRollout.update({ where: { id: rolloutId }, data: { status: 'RUNNING' } });
  });}

export async function completeRollout(rolloutId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.featureRollout.update({ where: { id: rolloutId }, data: { status: 'COMPLETED' } });
  });}

export async function triggerKillSwitch(flagId: number, reason: string, triggeredBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.killSwitch.create({ data: withTenantId({ flag_id: flagId, reason, triggered_by: triggeredBy, is_active: true }) });
  });}

export async function listKillSwitches(flagId?: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.killSwitch.findMany({ where: flagId ? { flag_id: flagId } : {}, orderBy: { triggered_at: 'desc' } }));
}

export async function createAccessibilityAudit(url: string, wcagVersion = '2.2', level = 'AA', issues: Array<{ rule: string; impact: string; description: string }> = []) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  const evalResult = evaluateAccessibility(issues);
  return prisma.accessibilityAudit.create({ data: withTenantId({ url, wcag_version: wcagVersion, level, status: evalResult.status, issues: issues as any, score: evalResult.score }) });
  });}

export async function createSustainabilityMetric(metricType: string, value: number, unit: string, period: string, region?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.sustainabilityMetric.create({ data: withTenantId({ metric_type: metricType, value, unit, period, region }) });
  });}

export async function recordCarbonFootprint(scope: string, source: string, co2eKg: number, period: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.carbonFootprint.create({ data: withTenantId({ scope, source, co2e_kg: co2eKg, period }) });
  });}

export async function createEsgReport(period: string, environmental: number, social: number, governance: number, data?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  const overall = esgScore(environmental, social, governance).overall;
  return prisma.esgReport.create({ data: withTenantId({ period, environmental_score: environmental, social_score: social, governance_score: governance, overall_score: overall, data: data as any }) });
  });}

export async function recordSustainablePackaging(orderId: number, material: string, isRecyclable = true, carbonSavedKg = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.sustainablePackaging.create({ data: withTenantId({ order_id: orderId, material, is_recyclable: isRecyclable, carbon_saved_kg: carbonSavedKg }) });
  });}
