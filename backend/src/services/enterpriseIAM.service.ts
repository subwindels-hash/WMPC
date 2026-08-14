import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
const prisma = new PrismaClient(prismaClientOptions());
// Session 16 — Step 146: Enterprise IAM — SSO/OIDC configuration + approval-based
// temporary privilege elevation (the TemporaryElevation table existed with zero
// usage — Deep Batch 2 wired the full lifecycle).
export function hashSecret(secret: string): string { return crypto.createHash('sha256').update(secret).digest('hex'); }
export async function upsertSsoConfig(input: { provider: string; displayName: string; clientId: string; clientSecret: string; scopes?: string[]; redirectUrl: string; isEnabled?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseIAM.service'), async (dbtx) => {
  const prisma = dbtx;

  const secretHash = hashSecret(input.clientSecret);
  return prisma.ssoConfig.upsert({
    where: { provider: input.provider },
    update: { display_name: input.displayName, client_id: input.clientId, client_secret_hash: secretHash, scopes: input.scopes ?? ['openid', 'profile', 'email'], redirect_url: input.redirectUrl, is_enabled: input.isEnabled ?? false },
    create: { provider: input.provider, display_name: input.displayName, client_id: input.clientId, client_secret_hash: secretHash, scopes: input.scopes ?? ['openid', 'profile', 'email'], redirect_url: input.redirectUrl, is_enabled: input.isEnabled ?? false },
  });
  });}
export async function listSsoConfigs() { return prisma.ssoConfig.findMany({ select: { id: true, provider: true, display_name: true, client_id: true, scopes: true, redirect_url: true, is_enabled: true }, orderBy: { provider: 'asc' } }); }
export async function toggleSso(provider: string, enabled: boolean) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseIAM.service'), async (dbtx) => {
  const prisma = dbtx;
 const cfg = await prisma.ssoConfig.findUnique({ where: { provider } }); if (!cfg) throw createError(404, 'NOT_FOUND', 'SSO config not found'); return prisma.ssoConfig.update({ where: { provider }, data: { is_enabled: enabled } });
  });}

// ---- Approval-based temporary privilege elevation (Step 146) ----

/** A temporary elevation may move through PENDING→APPROVED/REJECTED→EXPIRED. Pure (unit-tested). */
export function canTransitionElevation(from: string, to: string): boolean {
  const transitions: Record<string, string[]> = {
    PENDING: ['APPROVED', 'REJECTED', 'EXPIRED'],
    APPROVED: ['EXPIRED'],
    REJECTED: [],
    EXPIRED: [],
  };
  return (transitions[from] ?? []).includes(to);
}

/** Whether an elevation is currently effective (APPROVED + not expired). Pure (unit-tested). */
export function elevationEffective(status: string, expiresAt: Date | null, now = new Date()): boolean {
  if (status !== 'APPROVED') return false;
  if (!expiresAt) return true; // no expiry = effective until revoked
  return expiresAt.getTime() > now.getTime();
}

/** Request a temporary privilege elevation (audited). */
export async function requestElevation(input: { userId: number; requestedRole: string; reason: string; requestedBy: number; expiresAt?: Date }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseIAM.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!input.requestedRole.trim() || !input.reason.trim()) throw createError(400, 'INVALID_INPUT', 'Role and reason are required');
  const elevation = await prisma.temporaryElevation.create({
    data: withTenantId({
      user_id: input.userId,
      requested_role: input.requestedRole.trim(),
      reason: input.reason.trim(),
      requested_by: input.requestedBy,
      status: 'PENDING',
      expires_at: input.expiresAt,
    }),
  });
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: input.requestedBy,
      role: 'ADMIN',
      action_type: 'elevation_requested',
      entity_type: 'temporary_elevation',
      entity_id: elevation.id,
      metadata: { targetUserId: input.userId, requestedRole: input.requestedRole } as never,
    }),
  }).catch(() => undefined);
  return elevation;
  });}

/** Approve/reject/expire an elevation via a guarded status claim (409 on a lost race). */
export async function decideElevation(elevationId: number, approverId: number, to: 'APPROVED' | 'REJECTED') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseIAM.service'), async (dbtx) => {
  const prisma = dbtx;

  const elevation = await prisma.temporaryElevation.findUnique({ where: { id: elevationId } });
  if (!elevation) throw createError(404, 'ELEVATION_NOT_FOUND', 'Elevation not found');
  if (!canTransitionElevation(elevation.status, to)) {
    throw createError(400, 'INVALID_ELEVATION_TRANSITION', `Cannot go ${elevation.status} → ${to}`);
  }
  const claimed = await prisma.temporaryElevation.updateMany({
    where: { id: elevationId, status: 'PENDING' },
    data: { status: to, approved_by: approverId },
  });
  if (claimed.count === 0) throw createError(409, 'ELEVATION_STATE_CHANGED', 'Elevation already decided — refresh and retry');
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: approverId,
      role: 'SUPER_ADMIN',
      action_type: `elevation_${to.toLowerCase()}`,
      entity_type: 'temporary_elevation',
      entity_id: elevationId,
      metadata: { targetUserId: elevation.user_id, requestedRole: elevation.requested_role } as never,
    }),
  }).catch(() => undefined);
  return prisma.temporaryElevation.findUniqueOrThrow({ where: { id: elevationId } });
  });}

/** Auto-expire APPROVED elevations past their expiry (scheduler call; guarded). */
export async function expireOverdueElevations(now = new Date()) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('enterpriseIAM.service'), async (dbtx) => {
  const prisma = dbtx;

  const result = await prisma.temporaryElevation.updateMany({
    where: { status: 'APPROVED', expires_at: { not: null, lte: now } },
    data: { status: 'EXPIRED' },
  });
  return { expired: result.count };
  });}

/** List elevations (optionally by user/status). */
export async function listElevations(opts: { userId?: number; status?: string } = {}) {
  return prisma.temporaryElevation.findMany({
    where: { ...(opts.userId ? { user_id: opts.userId } : {}), ...(opts.status ? { status: opts.status } : {}) },
    orderBy: { created_at: 'desc' },
    take: 100,
  });
}
