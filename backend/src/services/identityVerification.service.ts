import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 54 (2026-08-12) — Identity verification read posture.
// listProviders is an AUTH catalog (name unique; not user-filtered).
// listAttempts splits: userId → record-derived user tenant; else
// AUTH admin console. Constructed directly (ambient ALS always
// wins inside getServiceContext).
// ------------------------------------------------------------------
export function identityVerificationPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'identityVerification.admin',
    requestId: undefined,
  };
}

export function identityVerificationUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'identityVerification.user',
    requestId: undefined,
  };
}

export async function resolveIdentityVerificationUserTenant(userId: number): Promise<number | null> {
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
// Session 19 Step 177 — Identity Verification Marketplace
// Provider-agnostic KYC/KYB, gov ID/passport/driver-license/address
// verification, face verification, liveness detection, AML/sanctions
// screening, business registry verification; multi-provider framework with
// failover, comparison, cost optimization, health monitoring, AI
// recommendations. Reuses ComplianceCheck Step 162 screening helpers — no
// second AML stack.
// ============================================================

export const CHECK_TYPES = ['KYC','KYB','GOV_ID','PASSPORT','DRIVERS','ADDRESS','FACE','LIVENESS','AML','BUSINESS'] as const;

export function providerScore(p: { cost_per_check: number; avg_latency_ms?: number | null; success_rate?: number | null }): number {
  let score = 100;
  score -= Math.min(40, Number(p.cost_per_check) * 10);
  if (p.avg_latency_ms) score -= Math.min(30, Math.round(p.avg_latency_ms / 100));
  if (p.success_rate != null) score += Math.round((Number(p.success_rate) - 90) * 2);
  return Math.max(0, Math.min(100, score));
}

export function bestProvider(providers: Array<{ id: number; name: string; provider_type: string; cost_per_check: number; avg_latency_ms?: number | null; success_rate?: number | null }>): { id: number; name: string; score: number } | null {
  if (!providers.length) return null;
  const ranked = providers.map(p => ({ id: p.id, name: p.name, score: providerScore(p) })).sort((a, b) => b.score - a.score);
  return ranked[0];
}

export function failoverChain(providers: Array<{ id: number; name: string; provider_type: string }>, primaryId: number, maxDepth = 3): Array<{ id: number; name: string; order: number }> {
  const primary = providers.find(p => p.id === primaryId);
  const rest = providers.filter(p => p.id !== primaryId);
  const chain: Array<{ id: number; name: string; order: number }> = [];
  if (primary) chain.push({ id: primary.id, name: primary.name, order: 1 });
  rest.slice(0, maxDepth - 1).forEach((p, i) => chain.push({ id: p.id, name: p.name, order: i + 2 }));
  return chain;
}

export function costOptimization(attempts: Array<{ check_type: string; cost: number }>): { total: number; byType: Record<string, number>; cheapestType: string | null } {
  const byType: Record<string, number> = {};
  for (const a of attempts) byType[a.check_type] = (byType[a.check_type] ?? 0) + Number(a.cost);
  const total = Object.values(byType).reduce((a, b) => a + b, 0);
  const cheapest = Object.entries(byType).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  return { total: Math.round(total * 100) / 100, byType, cheapestType: cheapest };
}

export function verificationStatus(steps: Array<{ name: string; verified: boolean }>): { verified: boolean; pending: string[]; verifiedCount: number } {
  const pending = steps.filter(s => !s.verified).map(s => s.name);
  return { verified: pending.length === 0, pending, verifiedCount: steps.length - pending.length };
}

export function aiProviderRecommendation(provider: { name: string; success_rate?: number | null; avg_latency_ms?: number | null }, recentAttempts: number): { recommend: boolean; reason: string; confidence: number } {
  const successRate = provider.success_rate != null ? Number(provider.success_rate) : 90;
  if (successRate < 80) return { recommend: false, reason: `${provider.name} success rate ${successRate}% below 80% — consider failover`, confidence: 70 };
  if (recentAttempts > 20 && (provider.avg_latency_ms ?? 0) > 5000) return { recommend: false, reason: `${provider.name} latency ${provider.avg_latency_ms}ms high under load`, confidence: 65 };
  return { recommend: true, reason: `${provider.name} healthy (${successRate}% success)`, confidence: 90 };
}

// ---- Prisma wrappers ----

export async function registerProvider(name: string, providerType: string, costPerCheck: number, input?: { avgLatencyMs?: number; successRate?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('identityVerification.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!CHECK_TYPES.includes(providerType.toUpperCase() as any) && !['kyc','kyb','gov_id','face','liveness','aml','business_registry'].includes(providerType)) {
    throw createError(400, 'INVALID_PROVIDER_TYPE', `providerType must be one of kyc|kyb|gov_id|face|liveness|aml|business_registry`);
  }
  return prisma.verificationProvider.create({ data: withTenantId({ name, provider_type: providerType, cost_per_check: costPerCheck, avg_latency_ms: input?.avgLatencyMs, success_rate: input?.successRate }) });
  });}

export async function listProviders(providerType?: string) {
  // Module 54 — AUTH verification-provider catalog (name unique; spans tenants).
  return withTenantContext(identityVerificationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.verificationProvider.findMany({ where: providerType ? { provider_type: providerType } : {}, orderBy: { name: 'asc' } });
  });
}

export async function createAttempt(userId: number, checkType: string, providerId?: number, cost?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('identityVerification.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!CHECK_TYPES.includes(checkType.toUpperCase() as any)) throw createError(400, 'INVALID_CHECK_TYPE', `checkType must be one of ${CHECK_TYPES.join(', ')}`);
  return prisma.verificationAttempt.create({ data: withTenantId({ user_id: userId, provider_id: providerId, check_type: checkType.toUpperCase(), cost, latency_ms: 0 }) });
  });}

export async function listAttempts(userId?: number, status?: string) {
  if (userId) {
    // Module 54 — the user's OWN verification attempts under the user's OWN tenant.
    return withTenantContext(identityVerificationUserContext(await resolveIdentityVerificationUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.verificationAttempt.findMany({ where: { user_id: userId, ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
    });
  }
  // Module 54 — AUTH admin verification-attempt console (spans tenants).
  return withTenantContext(identityVerificationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.verificationAttempt.findMany({ where: { ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function attachDocument(attemptId: number, documentType: string, fileUrl: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('identityVerification.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.verificationDocument.create({ data: withTenantId({ attempt_id: attemptId, document_type: documentType, file_url: fileUrl }) });
  });}
