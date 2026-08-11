import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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

export async function createTwinAsset(assetType: string, name: string, properties?: Record<string, unknown>, status = 'HEALTHY') {
  if (!ASSET_TYPES.includes(assetType as any)) throw createError(400, 'INVALID_ASSET_TYPE', `Asset type must be ${ASSET_TYPES.join(', ')}`);
  return prisma.digitalTwinAsset.create({ data: withTenantId({ asset_type: assetType, name, properties: properties as any ?? {}, status }) });
}

export async function listTwinAssets(assetType?: string, status?: string) {
  return prisma.digitalTwinAsset.findMany({ where: { ...(assetType ? { asset_type: assetType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
}

export async function recordEvent(assetId: number, eventType: string, data?: Record<string, unknown>) {
  if (!EVENT_TYPES.includes(eventType as any)) throw createError(400, 'INVALID_EVENT_TYPE', `Event type must be ${EVENT_TYPES.join(', ')}`);
  return prisma.digitalTwinEvent.create({ data: withTenantId({ asset_id: assetId, event_type: eventType, data: data as any }) });
}

export async function recordMetric(assetId: number, metricName: string, value: number) {
  return prisma.digitalTwinMetric.create({ data: withTenantId({ asset_id: assetId, metric_name: metricName, value }) });
}

export async function simulate(assetId: number, simulationType: string, input: Record<string, unknown>) {
  // Simple simulation stub
  let result: Record<string, unknown> = {};
  if (simulationType === 'capacity') {
    const current = Number(input.currentUtilization ?? 70);
    const growth = Number(input.growthRatePerDay ?? 1);
    result = forecastCapacity(current, growth, 30);
  } else if (simulationType === 'failure') {
    const history = (input.history as Array<{ timestamp: string; value: number }>) ?? [];
    const threshold = Number(input.threshold ?? 90);
    result = predictFailure(history.map(h => ({ timestamp: new Date(h.timestamp), value: h.value })), threshold);
  } else {
    result = { simulated: true, input };
  }
  return prisma.digitalTwinSimulation.create({ data: withTenantId({ asset_id: assetId, simulation_type: simulationType, input: input as any, result: result as any }) });
}
