import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 41 (2026-08-12) — Media / Files read posture.
// EAM asset + maintenance lists are AUTH but not user-filtered
// (GET /enterprise-assets/assets, /maintenance). Post-FORCE an
// unscoped base read empties the EAM console.
// ------------------------------------------------------------------
export function enterpriseAssetPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'enterpriseAsset.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 20 Step 183 — Enterprise Asset Management (EAM)
// Physical/IT/software assets, hardware inventory, vehicles, warehouses,
// buildings, equipment, licenses; assignment, maintenance scheduling,
// preventive maintenance, depreciation, audits, lifecycle tracking.
// Reuses Step 173 calendar for maintenance scheduling — no second scheduler.
// ============================================================

export const ASSET_TYPES = ['PHYSICAL','IT','SOFTWARE','VEHICLE','WAREHOUSE','BUILDING','EQUIPMENT','LICENSE'] as const;

export function assetLifecycle(status: string, lifecycleStage: string, lastMaintenance?: Date | null, now = new Date()): { state: string; needsAttention: boolean } {
  if (lifecycleStage === 'RETIRED' || lifecycleStage === 'DISPOSED') return { state: lifecycleStage, needsAttention: false };
  if (status === 'MAINTENANCE') return { state: 'IN_MAINTENANCE', needsAttention: false };
  if (lastMaintenance && now.getTime() - new Date(lastMaintenance).getTime() > 180 * 86400000) return { state: 'MAINTENANCE_OVERDUE', needsAttention: true };
  if (status === 'ASSIGNED') return { state: 'ASSIGNED', needsAttention: false };
  return { state: 'AVAILABLE', needsAttention: false };
}

export function maintenanceDue(scheduledAt: Date, now = new Date()): 'SCHEDULED' | 'DUE_TODAY' | 'OVERDUE' {
  const diffDays = Math.round((new Date(scheduledAt).getTime() - now.getTime()) / 86400000);
  if (diffDays < 0) return 'OVERDUE';
  if (diffDays === 0) return 'DUE_TODAY';
  return 'SCHEDULED';
}

export function straightLineDepreciation(initialValue: number, salvageValue: number, usefulLifeYears: number, yearsElapsed: number): { currentValue: number; accumulated: number; annualRate: number } {
  const annualRate = (initialValue - salvageValue) / Math.max(1, usefulLifeYears);
  const accumulated = Math.min(initialValue - salvageValue, annualRate * yearsElapsed);
  return { currentValue: Math.round((initialValue - accumulated) * 100) / 100, accumulated: Math.round(accumulated * 100) / 100, annualRate: Math.round(annualRate * 100) / 100 };
}

export function assetUtilization(asset: { capacity?: number | null; currentLoad?: number | null }): { utilizationPct: number; underutilized: boolean; overCapacity: boolean } {
  const cap = Number(asset.capacity ?? 1);
  const load = Number(asset.currentLoad ?? 0);
  const pct = cap ? Math.round((load / cap) * 100) : 0;
  return { utilizationPct: pct, underutilized: pct < 30, overCapacity: pct > 100 };
}

export function auditScore(findings: Array<{ severity: string }>): { score: number; needsAction: boolean } {
  const critical = findings.filter(f => f.severity === 'critical').length;
  const high = findings.filter(f => f.severity === 'high').length;
  const score = Math.max(0, 100 - critical * 40 - high * 15);
  return { score, needsAction: critical > 0 || high > 2 };
}

// ---- Prisma wrappers ----

export async function createAsset(name: string, assetType: string, input?: { serialNumber?: string; location?: string; value?: number; depreciationRate?: number; assignedTo?: number; metadata?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseAsset.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!ASSET_TYPES.includes(assetType as any)) throw createError(400, 'INVALID_ASSET_TYPE', `asset_type must be one of ${ASSET_TYPES.join(', ')}`);
  return prisma.asset.create({ data: withTenantId({ name, asset_type: assetType, serial_number: input?.serialNumber, location: input?.location, value: input?.value, depreciation_rate: input?.depreciationRate, assigned_to: input?.assignedTo, metadata: input?.metadata as Prisma.InputJsonValue }) });
  });}

export async function listAssets(assetType?: string, status?: string) {
  // Module 41 — AUTH EAM register (not user-filtered; any tenant's asset must show).
  return withTenantContext(enterpriseAssetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.asset.findMany({ where: { ...(assetType ? { asset_type: assetType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function assignAsset(assetId: number, assigneeId: number, condition?: string, notes?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseAsset.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.asset.update({ where: { id: assetId }, data: { status: 'ASSIGNED', assigned_to: assigneeId } });
  return prisma.assetAssignment.create({ data: withTenantId({ asset_id: assetId, assignee_id: assigneeId, condition, notes }) });
  });}

export async function scheduleMaintenance(assetId: number, scheduledAt: Date, maintenanceType = 'PREVENTIVE', notes?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseAsset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetMaintenance.create({ data: withTenantId({ asset_id: assetId, scheduled_at: scheduledAt, maintenance_type: maintenanceType, notes }) });
  });}

export async function listMaintenance(assetId?: number, status?: string) {
  // Module 41 — AUTH EAM maintenance console (not user-filtered).
  return withTenantContext(enterpriseAssetPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.assetMaintenance.findMany({ where: { ...(assetId ? { asset_id: assetId } : {}), ...(status ? { status } : {}) }, orderBy: { scheduled_at: 'desc' }, take: 50 });
  });
}

export async function recordDepreciation(assetId: number, period: string, valueBefore: number, valueAfter: number, accumulated: number, method = 'STRAIGHT_LINE') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseAsset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetDepreciation.create({ data: withTenantId({ asset_id: assetId, period, value_before: valueBefore, value_after: valueAfter, accumulated, method }) });
  });}

export async function conductAudit(assetId: number, findings: Record<string, unknown>, auditor?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseAsset.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.assetAudit.create({ data: withTenantId({ asset_id: assetId, findings: findings as Prisma.InputJsonValue, auditor }) });
  });}
