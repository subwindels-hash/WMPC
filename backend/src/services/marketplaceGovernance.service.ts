import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Workflow / Governance read posture.
// listReviewCases is an AUTH admin console
// (GET /marketplace-governance/review-cases). The queue spans
// tenants — constructed directly (ambient ALS always wins
// inside getServiceContext).
// ------------------------------------------------------------------
export function marketplaceGovernancePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'marketplaceGovernance.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Step 250 — Platform Marketplace Governance
// Extension approval workflow, security review, code signing, malware
// scanning, license compliance, marketplace moderation, policy enforcement,
// revenue settlement, dispute resolution, marketplace analytics. Extends
// Step 154 appStore governance + Step 247 listings.
// ============================================================

export const REVIEW_TYPES = ['security','code_signing','malware','license','moderation','policy'] as const;

export function reviewVerdict(findings: Array<{ severity: string }>): { verdict: 'PASSED' | 'FAILED' | 'ESCALATED'; score: number } {
  const critical = findings.filter(f => f.severity === 'critical').length;
  const high = findings.filter(f => f.severity === 'high').length;
  if (critical > 0) return { verdict: 'FAILED', score: Math.max(0, 100 - critical * 50) };
  if (high > 2) return { verdict: 'ESCALATED', score: Math.max(0, 100 - high * 15) };
  return { verdict: 'PASSED', score: Math.max(0, 100 - high * 10 - findings.length * 2) };
}

export function policyEnforcement(policies: Array<{ rule: string; enforced: boolean }>): { compliant: boolean; violated: string[] } {
  const violated = policies.filter(p => !p.enforced).map(p => p.rule);
  return { compliant: violated.length === 0, violated };
}

export function settlementRun(listings: Array<{ price: number; installs: number }>, platformPct: number): { gross: number; platform: number; publishers: number } {
  const gross = listings.reduce((a, l) => a + l.price * l.installs, 0);
  return { gross: Math.round(gross * 100) / 100, platform: Math.round(gross * (platformPct / 100) * 100) / 100, publishers: Math.round(gross * (1 - platformPct / 100) * 100) / 100 };
}

export function moderationDecision(reports: number, severity: 'low' | 'medium' | 'high'): 'APPROVE' | 'WARN' | 'REMOVE' | 'BAN' {
  if (reports >= 5 || severity === 'high') return 'BAN';
  if (reports >= 3 || severity === 'medium') return 'REMOVE';
  if (reports >= 1) return 'WARN';
  return 'APPROVE';
}

// ---- Prisma wrappers ----

export async function createReviewCase(listingType: string, listingId: number, reviewType: string, findings?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('marketplaceGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!REVIEW_TYPES.includes(reviewType as any)) throw createError(400, 'INVALID_REVIEW_TYPE', `review_type must be one of ${REVIEW_TYPES.join(', ')}`);
  return prisma.marketplaceReviewCase.create({ data: withTenantId({ listing_type: listingType, listing_id: listingId, review_type: reviewType, findings: (findings ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listReviewCases(status?: string) {
  // Module 48 — AUTH admin marketplace-review queue (spans tenants).
  return withTenantContext(marketplaceGovernancePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.marketplaceReviewCase.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function resolveReviewCase(caseId: number, verdict: string, reviewedBy: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('marketplaceGovernance.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!['PASSED','FAILED','ESCALATED'].includes(verdict)) throw createError(400, 'INVALID_VERDICT', 'verdict must be PASSED/FAILED/ESCALATED');
  return prisma.marketplaceReviewCase.update({ where: { id: caseId }, data: { status: verdict, reviewed_by: reviewedBy, resolved_at: new Date() } });
  });}
