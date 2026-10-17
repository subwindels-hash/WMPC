import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 49 (2026-08-12) — Data Platform / Mesh read posture.
// listTwinAssets is an AUTH admin console (GET /digital-twin/assets).
// The twin inventory spans tenants — constructed directly
// (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function digitalTwinPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'digitalTwin.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 17 Step 160 — Digital Twin & Operations Center
// ============================================================

export const ASSET_TYPES = ['marketplace','warehouse','logistics','infrastructure','financial','customer_journey','vendor_ops','security_ops','ai_ops','network'] as const;
export const EVENT_TYPES = ['status_change','capacity_alert','failure_prediction','maintenance'] as const;

export function twinHealthScore(metrics: { cpu?: number; memory?: number; latency?: number; error_rate?: number; capacity?: number; utilization?: number }): number {
  let score = 100;
  if (metrics.cpu !== undefined && metrics.cpu > 80) score -= 15;
  if (metrics.memory !== undefined && metrics.memory > 85) score -= 15;
  if (metrics.latency !== undefined && metrics.latency > 500) score -= 20;
  if (metrics.error_rate !== undefined && metrics.error_rate > 5) score -= 30;
  if (metrics.capacity !== undefined && metrics.capacity > 90) score -= 10;
  if (metrics.utilization !== undefined && metrics.utilization > 90) score -= 10;
  return Math.max(0, Math.min(100, score));
}

export function predictFailure(metricsHistory: Array<{ timestamp: Date; value: number }>, threshold: number): { willFail: boolean; predictedAt?: Date; confidence: number } {
  if (metricsHistory.length < 3) return { willFail: false, confidence: 0 };
  const recent = metricsHistory.slice(-3);
  const increasing = recent[0].value < recent[1].value && recent[1].value < recent[2].value;
  const lastValue = recent[2].value;
  if (increasing && lastValue > threshold * 0.8) {
    const predictedAt = new Date(Date.now() + 60 * 60 * 1000); // 1h from now
    return { willFail: true, predictedAt, confidence: 75 };
  }
  return { willFail: false, confidence: 20 };
}

export function forecastCapacity(currentUtilization: number, growthRatePerDay: number, days = 30): { projectedUtilization: number; willExceed: boolean; daysUntilFull: number } {
  const projected = currentUtilization + growthRatePerDay * days;
  const willExceed = projected >= 100;
  const daysUntilFull = growthRatePerDay > 0 ? Math.floor((100 - currentUtilization) / growthRatePerDay) : 999;
  return { projectedUtilization: Math.min(100, Math.round(projected * 100) / 100), willExceed, daysUntilFull };
}

export function utilizationRate(used: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((used / total) * 10000) / 100;
}


export function simulateMaintenance(input: { currentHealth: number; failureRiskPct: number; maintenanceWindowHours?: number; redundancy?: boolean }) {
  const currentHealth = Math.max(0, Math.min(100, Number(input.currentHealth) || 0));
  const risk = Math.max(0, Math.min(100, Number(input.failureRiskPct) || 0));
  const redundancyBonus = input.redundancy ? 10 : 0;
  const postMaintenanceHealth = Math.min(100, currentHealth + (100 - currentHealth) * 0.65 + redundancyBonus);
  const residualRisk = Math.max(0, risk * (input.redundancy ? 0.35 : 0.55));
  const priority = risk >= 70 || currentHealth < 50 ? 'HIGH' : risk >= 40 ? 'MEDIUM' : 'LOW';
  return {
    preHealth: Math.round(currentHealth * 100) / 100,
    postHealth: Math.round(postMaintenanceHealth * 100) / 100,
    residualRisk: Math.round(residualRisk * 100) / 100,
    maintenanceWindowHours: input.maintenanceWindowHours ?? 4,
    priority,
    recommendation: priority === 'HIGH' ? 'Schedule emergency maintenance' : priority === 'MEDIUM' ? 'Plan maintenance within the next cycle' : 'Continue normal monitoring',
  };
}

export function simulateWhatIf(input: { baselineUtilization: number; loadIncreasePct: number; capacityAddedPct?: number; days?: number }) {
  const baseline = Math.max(0, Math.min(100, Number(input.baselineUtilization) || 0));
  const increase = Math.max(0, Number(input.loadIncreasePct) || 0);
  const addedCapacity = Math.max(0, Number(input.capacityAddedPct) || 0);
  const projectedUtilization = Math.round(Math.min(100, baseline * (1 + increase / 100) / (1 + addedCapacity / 100)) * 100) / 100;
  const daysUntilSaturation = projectedUtilization >= 100 ? 0 : Math.ceil((100 - projectedUtilization) / Math.max(0.1, increase / Math.max(1, input.days ?? 30)));
  return {
    projectedUtilization,
    saturates: projectedUtilization >= 85,
    atRisk: projectedUtilization >= 95,
    daysUntilSaturation,
    recommendation: projectedUtilization >= 95 ? 'Immediate capacity expansion required' : projectedUtilization >= 85 ? 'Plan capacity expansion' : 'No immediate capacity action required',
  };
}

export async function createTwinAsset(assetType: string, name: string, properties?: Record<string, unknown>, status = 'HEALTHY') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwin.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!ASSET_TYPES.includes(assetType as any)) throw createError(400, 'INVALID_ASSET_TYPE', `Asset type must be ${ASSET_TYPES.join(', ')}`);
  return prisma.digitalTwinAsset.create({ data: withTenantId({ asset_type: assetType, name, properties: properties as any ?? {}, status }) });
  });}

export async function listTwinAssets(assetType?: string, status?: string) {
  // Module 49 — AUTH admin digital-twin inventory (spans tenants).
  return withTenantContext(digitalTwinPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.digitalTwinAsset.findMany({ where: { ...(assetType ? { asset_type: assetType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function recordEvent(assetId: number, eventType: string, data?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwin.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!EVENT_TYPES.includes(eventType as any)) throw createError(400, 'INVALID_EVENT_TYPE', `Event type must be ${EVENT_TYPES.join(', ')}`);
  return prisma.digitalTwinEvent.create({ data: withTenantId({ asset_id: assetId, event_type: eventType, data: data as any }) });
  });}

export async function recordMetric(assetId: number, metricName: string, value: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwin.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.digitalTwinMetric.create({ data: withTenantId({ asset_id: assetId, metric_name: metricName, value }) });
  });}

export async function simulate(assetId: number, simulationType: string, input: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwin.service'), async (dbtx) => {
  const prisma = dbtx;

  // Dispatches to the real (pure, unit-tested) simulation models:
  // forecastCapacity / predictFailure / simulateMaintenance / simulateWhatIf.
  // Unknown types echo their input rather than fabricating a result.
  let result: Record<string, unknown> = {};
  if (simulationType === 'capacity') {
    const current = Number(input.currentUtilization ?? 70);
    const growth = Number(input.growthRatePerDay ?? 1);
    result = forecastCapacity(current, growth, 30);
  } else if (simulationType === 'failure') {
    const history = (input.history as Array<{ timestamp: string; value: number }>) ?? [];
    const threshold = Number(input.threshold ?? 90);
    result = predictFailure(history.map(h => ({ timestamp: new Date(h.timestamp), value: h.value })), threshold);
  } else if (simulationType === 'maintenance') {
    result = simulateMaintenance({
      currentHealth: Number(input.currentHealth ?? 70),
      failureRiskPct: Number(input.failureRiskPct ?? 20),
      maintenanceWindowHours: Number(input.maintenanceWindowHours ?? 4),
      redundancy: Boolean(input.redundancy),
    });
  } else if (simulationType === 'what_if' || simulationType === 'scenario') {
    result = simulateWhatIf({
      baselineUtilization: Number(input.baselineUtilization ?? 60),
      loadIncreasePct: Number(input.loadIncreasePct ?? 0),
      capacityAddedPct: Number(input.capacityAddedPct ?? 0),
      days: Number(input.days ?? 30),
    });
  } else {
    result = {
      ...simulateWhatIf({
        baselineUtilization: Number(input.baselineUtilization ?? 60),
        loadIncreasePct: Number((Number(input.multiplier ?? 1) - 1) * 100 || (input.loadIncreasePct ?? 25)),
        capacityAddedPct: Number(input.capacityAddedPct ?? 0),
        days: Number(input.days ?? 30),
      }),
      simulationType,
      input,
    };
  }

  const derivedStatus = simulationType === 'failure' && (result as { willFail?: boolean }).willFail ? 'DEGRADED' : simulationType === 'maintenance' ? 'DEGRADED' : undefined;
  if (derivedStatus) {
    await prisma.digitalTwinAsset.update({ where: { id: assetId }, data: { status: derivedStatus, last_sync_at: new Date() } });
    await prisma.digitalTwinEvent.create({ data: withTenantId({ asset_id: assetId, event_type: 'maintenance', data: { simulationType, result } as Prisma.InputJsonValue }) });
  }
  return prisma.digitalTwinSimulation.create({ data: withTenantId({ asset_id: assetId, simulation_type: simulationType, input: input as any, result: result as any }) });
  });}
