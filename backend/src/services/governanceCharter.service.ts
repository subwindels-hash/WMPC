import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Workflow / Governance read posture.
// listBodies / listCharterMembers are AUTH admin consoles
// (GET /governance/bodies). Bodies have globally unique names,
// so the catalog spans tenants — constructed directly
// (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function governanceCharterPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'governanceCharter.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Step 270 — Platform Governance Charter
// Governance bodies (Enterprise Architecture Board, AI Governance Council,
// Security Review Board, Data Governance Council, Compliance Committee,
// Platform Engineering Council, Product Steering Committee, CAB) with
// responsibilities spanning feature approval, architecture/security/AI-ethics
// review, compliance oversight, technology adoption, version management,
// risk acceptance, deprecation decisions, platform roadmap management.
// ============================================================

export const GOVERNANCE_BODIES = ['architecture_board','ai_governance_council','security_review_board','data_governance_council','compliance_committee','platform_engineering_council','product_steering','cab'] as const;

export function approvalRequired(change: { touchesArchitecture: boolean; usesAi: boolean; touchesSecurity: boolean; touchesData: boolean; affectsCompliance: boolean }): { bodies: string[]; quorum: number } {
  const bodies: string[] = [];
  if (change.touchesArchitecture) bodies.push('architecture_board');
  if (change.usesAi) bodies.push('ai_governance_council');
  if (change.touchesSecurity) bodies.push('security_review_board');
  if (change.touchesData) bodies.push('data_governance_council');
  if (change.affectsCompliance) bodies.push('compliance_committee');
  if (bodies.length >= 3) bodies.push('cab');
  return { bodies, quorum: bodies.length >= 3 ? 2 : 1 };
}

export function quorumMet(body: { members: unknown[] }, attendees: number): { met: boolean; required: number } {
  const required = Math.max(1, Math.ceil((body.members?.length ?? 1) / 2));
  return { met: attendees >= required, required };
}

export function riskAcceptance(score: number, policy: { maxAutoApprove: number }): { accepted: boolean; needsBoard: boolean } {
  return { accepted: score <= policy.maxAutoApprove, needsBoard: score > policy.maxAutoApprove };
}

export function deprecationDecision(monthsActive: number, usagePct: number): 'RETIRE' | 'HOLD' | 'KEEP' {
  if (monthsActive >= 18 && usagePct < 10) return 'RETIRE';
  if (usagePct < 30) return 'HOLD';
  return 'KEEP';
}

// ---- Prisma wrappers ----

export async function createBody(name: string, bodyType: string, mandate?: string, members?: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceCharter.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!GOVERNANCE_BODIES.includes(bodyType as any)) throw createError(400, 'INVALID_BODY_TYPE', `body_type must be one of ${GOVERNANCE_BODIES.join(', ')}`);
  return prisma.governanceBody.create({ data: withTenantId({ name, body_type: bodyType, mandate, members: (members ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listBodies(bodyType?: string) {
  // Module 48 — AUTH admin governance-body catalog (unique names span tenants).
  return withTenantContext(governanceCharterPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.governanceBody.findMany({ where: bodyType ? { body_type: bodyType, status: 'ACTIVE' } : { status: 'ACTIVE' }, orderBy: { name: 'asc' } });
  });
}

export async function addCharterMember(bodyId: number, userId: number, role = 'MEMBER') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceCharter.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.charterMember.create({ data: withTenantId({ body_id: bodyId, user_id: userId, role }) }).catch(() => prisma.charterMember.update({ where: { body_id_user_id: { body_id: bodyId, user_id: userId } }, data: { role } }));
  });}

export async function listCharterMembers(bodyId: number) {
  // Module 48 — AUTH admin charter-member console (spans tenants).
  return withTenantContext(governanceCharterPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.charterMember.findMany({ where: { body_id: bodyId } });
  });
}
