import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 40 (2026-08-12) — Vendor Store / SLA / Success read posture.
// getVendorSlaScore is the VENDOR's OWN fulfillment score served to
// header-less clients (record-derived tenant, module-12 doctrine).
// getSlaConfig is get-or-CREATE (writer, already ambient). Nested
// from getVendorSlaScore reuses the outer vendor-tenant tx.
// ------------------------------------------------------------------
export function vendorSlaUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'vendorSla.user',
    requestId: undefined,
  };
}

export async function resolveVendorSlaUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 7 — Vendor SLA & performance tracking (Step 73)
// Derives a health score from a vendor's fulfillment metrics vs their SLA
// targets. Pure scoring helper (unit-tested) + thin config CRUD.
// ============================================================

export interface VendorMetrics {
  onTimeRatePct: number; // % of orders delivered on/before target
  fulfillmentRatePct: number; // % of orders fulfilled (not cancelled)
  avgResponseHours: number;
}

export interface SlaTargets {
  on_time_target_pct: number;
  fulfillment_target_pct: number;
  max_response_hours: number;
}

/** SLA health score 0–100 with per-metric pass/fail. Pure (unit-tested). */
export function scoreSla(metrics: VendorMetrics, targets: SlaTargets): {
  score: number;
  level: 'GREEN' | 'AMBER' | 'RED';
  checks: Record<string, { met: boolean; value: number; target: number }>;
} {
  const onTimeMet = metrics.onTimeRatePct >= targets.on_time_target_pct;
  const fulfillmentMet = metrics.fulfillmentRatePct >= targets.fulfillment_target_pct;
  const responseMet = metrics.avgResponseHours <= targets.max_response_hours;

  const checks = {
    onTime: { met: onTimeMet, value: metrics.onTimeRatePct, target: targets.on_time_target_pct },
    fulfillment: { met: fulfillmentMet, value: metrics.fulfillmentRatePct, target: targets.fulfillment_target_pct },
    response: { met: responseMet, value: metrics.avgResponseHours, target: targets.max_response_hours },
  };

  const metCount = [onTimeMet, fulfillmentMet, responseMet].filter(Boolean).length;
  const score = Math.round((metCount / 3) * 100);
  const level: 'GREEN' | 'AMBER' | 'RED' = score >= 100 ? 'GREEN' : score >= 50 ? 'AMBER' : 'RED';
  return { score, level, checks };
}

export async function getSlaConfig(vendorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('vendorSla.service'), async (dbtx) => {
  const prisma = dbtx;

  let cfg = await prisma.vendorSla.findUnique({ where: { vendor_id: vendorId } });
  if (!cfg) cfg = await prisma.vendorSla.create({ data: withTenantId({ vendor_id: vendorId }) });
  return cfg;
  });}

export async function updateSlaConfig(vendorId: number, input: Partial<{ onTimeTargetPct: number; fulfillmentTargetPct: number; maxResponseHours: number }>) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('vendorSla.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.vendorSla.upsert({
    where: { vendor_id: vendorId },
    update: {
      ...(input.onTimeTargetPct !== undefined ? { on_time_target_pct: input.onTimeTargetPct } : {}),
      ...(input.fulfillmentTargetPct !== undefined ? { fulfillment_target_pct: input.fulfillmentTargetPct } : {}),
      ...(input.maxResponseHours !== undefined ? { max_response_hours: input.maxResponseHours } : {}),
    },
    create: {
      vendor_id: vendorId,
      on_time_target_pct: input.onTimeTargetPct ?? 95,
      fulfillment_target_pct: input.fulfillmentTargetPct ?? 98,
      max_response_hours: input.maxResponseHours ?? 24,
    },
  });
  });}

/**
 * Compute a vendor's metrics from their orders + derive the SLA score.
 * Reuses existing Order data — no parallel metrics store.
 */
export async function getVendorSlaScore(vendorId: number) {
  // Module 40 — the vendor's OWN SLA score under the vendor's OWN tenant.
  return withTenantContext(vendorSlaUserContext(await resolveVendorSlaUserTenant(vendorId)), async (dbtx) => {
  const prisma = dbtx;
  const cfg = await getSlaConfig(vendorId);
  const orders = await prisma.order.findMany({
    where: { vendor_id: vendorId },
    select: { status: true, delivered_at: true, created_at: true, paid_at: true },
    take: 500,
  });

  const total = orders.length;
  const cancelled = orders.filter((o) => o.status === 'CANCELLED').length;
  const delivered = orders.filter((o) => o.delivered_at);
  const fulfillmentRatePct = total > 0 ? ((total - cancelled) / total) * 100 : 100;

  // "on time" = delivered within 7 days of payment (platform default window).
  const onTime = delivered.filter((o) => {
    if (!o.delivered_at || !o.paid_at) return false;
    return o.delivered_at.getTime() - o.paid_at.getTime() <= 7 * 24 * 60 * 60 * 1000;
  });
  const onTimeRatePct = delivered.length > 0 ? (onTime.length / delivered.length) * 100 : 100;

  const paidWithTimes = orders.filter((o) => o.paid_at);
  const avgResponseHours = paidWithTimes.length > 0
    ? paidWithTimes.reduce((sum, o) => sum + ((o.delivered_at ? o.delivered_at.getTime() : Date.now()) - o.paid_at!.getTime()) / (60 * 60 * 1000), 0) / paidWithTimes.length
    : 0;

  const metrics: VendorMetrics = { onTimeRatePct: round2(onTimeRatePct), fulfillmentRatePct: round2(fulfillmentRatePct), avgResponseHours: round2(avgResponseHours) };
  const score = scoreSla(metrics, {
    on_time_target_pct: Number(cfg.on_time_target_pct),
    fulfillment_target_pct: Number(cfg.fulfillment_target_pct),
    max_response_hours: cfg.max_response_hours,
  });
  return { metrics, ...score, config: cfg };
  });
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function assertAdmin(roleName: string): void {
  if (roleName !== 'ADMIN' && roleName !== 'SUPER_ADMIN') throw createError(403, 'FORBIDDEN', 'SLA management is admin-only');
}
