import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 34 (2026-08-12) — Course progress read posture.
// getProgress is the USER's OWN tracker served to header-less
// clients (creator dashboard). Reads resolve the caller's OWN
// tenant (record-derived via authIdentityContext, module-12
// doctrine) — a NULL GUC would return zero rows post-FORCE.
// ------------------------------------------------------------------
export function courseProgressUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'courseProgress.user',
    requestId: undefined,
  };
}

export async function resolveCourseProgressUserTenant(userId: number): Promise<number | null> {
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

// Session 9 — Lightweight course progress tracker (Step 103/110 precursor).
// The full Hosted Courses engine (lessons/chapters/quizzes) is Step 129 (S14);
// this tracks a single progress % + completion flag that Step 129 extends.

export function clampProgress(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

export async function upsertProgress(userId: number, digitalProductId: number, pct: number, lastPosition?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('courseProgress.service'), async (dbtx) => {
  const prisma = dbtx;

  const access = await prisma.digitalAccess.findUnique({
    where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
  });
  if (!access) throw createError(403, 'NO_ACCESS', 'Purchase the course to track progress');
  const progress = clampProgress(pct);
  return prisma.digitalCourseProgress.upsert({
    where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } },
    update: { progress_pct: progress, completed: progress >= 100, ...(lastPosition !== undefined ? { last_position: lastPosition } : {}) },
    create: { user_id: userId, digital_product_id: digitalProductId, progress_pct: progress, completed: progress >= 100, last_position: lastPosition },
  });
  });}

export async function getProgress(userId: number, digitalProductId: number) {
  // Module 34 — the user's OWN course progress under the user's OWN tenant.
  return withTenantContext(courseProgressUserContext(await resolveCourseProgressUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.digitalCourseProgress.findUnique({ where: { user_id_digital_product_id: { user_id: userId, digital_product_id: digitalProductId } } });
  });
}
