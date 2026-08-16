import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 49 (2026-08-12) — Data Platform / Mesh read posture.
// listNetworks / listReplays are AUTH admin consoles
// (GET /digital-twin-platform/*). The twin-network catalog spans
// tenants — constructed directly (ambient ALS always wins
// inside getServiceContext).
// ------------------------------------------------------------------
export function digitalTwinNetworkPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'digitalTwinPlatform.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Step 243 — Digital Twin Platform (extends Step 160)
// Twins for marketplace/warehouse/logistics/infrastructure/financial/
// customer-journey/vendor-ops/security-ops/ai-ops/network; real-time sync,
// predictive analytics, capacity modeling, failure simulation, AI
// recommendations, historical replay, operational dashboards. Extends
// DigitalTwinAsset/Event/Metric/Simulation (Step 160) — not a new twin stack.
// ============================================================

export const NETWORK_TYPES = ['marketplace','warehouse','logistics','infrastructure','financial','customer_journey','vendor_ops','security_ops','ai_ops','network'] as const;

export function networkHealth(nodes: Array<{ status: string }>): { healthy: number; degraded: number; pct: number; status: 'HEALTHY' | 'DEGRADED' | 'CRITICAL' } {
  const healthy = nodes.filter(n => n.status === 'HEALTHY' || n.status === 'ACTIVE').length;
  const pct = nodes.length ? Math.round((healthy / nodes.length) * 100) : 100;
  return { healthy, degraded: nodes.length - healthy, pct, status: pct >= 90 ? 'HEALTHY' : pct >= 60 ? 'DEGRADED' : 'CRITICAL' };
}

export function replayWindow(from: Date, to: Date, maxDays = 90): { ok: boolean; days: number; error?: string } {
  const days = Math.round((to.getTime() - from.getTime()) / 86400000);
  if (days < 0) return { ok: false, days, error: 'to must be after from' };
  if (days > maxDays) return { ok: false, days, error: `window exceeds ${maxDays} days` };
  return { ok: true, days };
}

export function aiTwinRecommendation(healthScore: number, trend: 'up' | 'down' | 'flat', utilizationPct: number): { recommendation: string; priority: 'LOW' | 'MEDIUM' | 'HIGH' } {
  if (healthScore < 60 || trend === 'down') return { recommendation: 'Investigate twin degradation — consider capacity expansion or incident review', priority: 'HIGH' };
  if (utilizationPct > 90) return { recommendation: 'Capacity at risk — scale before saturation', priority: 'MEDIUM' };
  return { recommendation: 'Twin healthy — continue monitoring', priority: 'LOW' };
}

export function failureProbability(metrics: Array<{ value: number; threshold: number }>): { probability: number; atRisk: boolean } {
  if (!metrics.length) return { probability: 0, atRisk: false };
  const violations = metrics.filter(m => m.value > m.threshold).length;
  const probability = Math.min(95, Math.round((violations / metrics.length) * 80 + violations * 5));
  return { probability, atRisk: probability >= 50 };
}

// ---- Prisma wrappers ----

export async function createNetwork(name: string, networkType: string, nodes?: Array<Record<string, unknown>>, edges?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwinPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!NETWORK_TYPES.includes(networkType as any)) throw createError(400, 'INVALID_NETWORK_TYPE', `network_type must be one of ${NETWORK_TYPES.join(', ')}`);
  return prisma.digitalTwinNetwork.create({ data: withTenantId({ name, network_type: networkType, nodes: (nodes ?? []) as Prisma.InputJsonValue, edges: (edges ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listNetworks(networkType?: string) {
  // Module 49 — AUTH admin twin-network catalog (spans tenants).
  return withTenantContext(digitalTwinNetworkPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.digitalTwinNetwork.findMany({ where: networkType ? { network_type: networkType, is_active: true } : { is_active: true }, orderBy: { name: 'asc' } });
  });
}

export async function updateNetworkHealth(networkId: number, healthScore: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwinPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.digitalTwinNetwork.update({ where: { id: networkId }, data: { health_score: healthScore } });
  });}

export async function createReplay(networkId: number | undefined, replayType: string, fromTime: Date, toTime: Date, events?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('digitalTwinPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  const w = replayWindow(fromTime, toTime);
  if (!w.ok) throw createError(400, 'INVALID_WINDOW', w.error!);
  return prisma.twinReplay.create({ data: withTenantId({ network_id: networkId, replay_type: replayType, from_time: fromTime, to_time: toTime, events: (events ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listReplays(networkId?: number) {
  // Module 49 — AUTH admin twin-replay console (spans tenants).
  return withTenantContext(digitalTwinNetworkPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.twinReplay.findMany({ where: networkId ? { network_id: networkId } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
