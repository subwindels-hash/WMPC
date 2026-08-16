import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Workflow / Governance read posture.
// Policy versions / approvals / enforcements / evidence are AUTH
// admin consoles (GET /policies/:id/*). upsertComplianceDashboard
// stays get-or-CREATE. Constructed directly (ambient ALS always
// wins inside getServiceContext).
// ------------------------------------------------------------------
export function policyManagementPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'policyManagement.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 20 Step 186 — Policy Management Platform
// (doubles as the Enterprise Audit & Compliance Center, v4.7 merge)
// Centralizes security/marketplace/AI-governance/privacy/compliance/
// data-retention/vendor/customer/financial/moderation policies; versioning,
// approval workflows, effective dates, policy enforcement APIs, compliance
// monitoring, audit logs + compliance dashboards, evidence repository
// (built on Step 151 DAM), approval chains, compliance/audit reporting, and
// an AI compliance assistant (surfaces Step 137 AI Copilot output).
// Policy master data lives in governance_policies (Step 180) — this step is
// the compliance/versioning/enforcement/evidence layer over it.
// ============================================================

export function policyEffective(policy: { status: string; effective_from?: Date | null }, now = new Date()): boolean {
  return policy.status === 'ENFORCED' || (policy.status === 'APPROVED' && (!policy.effective_from || new Date(policy.effective_from) <= now));
}

export function enforcementCheck(rules: Array<{ rule: string; passed: boolean }>): { compliant: boolean; failed: string[]; compliancePct: number } {
  const failed = rules.filter(r => !r.passed).map(r => r.rule);
  return { compliant: failed.length === 0, failed, compliancePct: rules.length ? Math.round(((rules.length - failed.length) / rules.length) * 100) : 100 };
}

export function approvalChain(levels: Array<{ level: number; status: string }>): { currentLevel: number; complete: boolean; pendingLevels: number[] } {
  const pending = levels.filter(l => l.status === 'PENDING').map(l => l.level);
  return { currentLevel: pending[0] ?? levels.length + 1, complete: pending.length === 0, pendingLevels: pending };
}

export function evidenceChain(items: Array<{ evidence_type: string; status: string }>): { verified: number; total: number; complete: boolean } {
  const verified = items.filter(i => i.status === 'VERIFIED').length;
  return { verified, total: items.length, complete: items.length > 0 && verified === items.length };
}

export function complianceSummary(checklists: Array<{ regulation: string; status: string }>): { total: number; passed: number; inProgress: number; failed: number; pct: number } {
  const passed = checklists.filter(c => c.status === 'PASSED').length;
  const inProgress = checklists.filter(c => c.status === 'IN_PROGRESS').length;
  const failed = checklists.filter(c => c.status === 'FAILED').length;
  return { total: checklists.length, passed, inProgress, failed, pct: checklists.length ? Math.round((passed / checklists.length) * 100) : 100 };
}

export function aiComplianceAssistant(policy: { name: string; category: string; status: string }, violations: number): { summary: string; recommendation: string; confidence: number } {
  const base = `Policy "${policy.name}" (${policy.category}) is ${policy.status.toLowerCase()} with ${violations} recorded violations.`;
  if (violations > 10) return { summary: base, recommendation: 'Immediate enforcement review + remediation plan required', confidence: 85 };
  if (violations > 0) return { summary: base, recommendation: 'Schedule compliance training + audit follow-up', confidence: 70 };
  return { summary: base, recommendation: 'No action — maintain monitoring cadence', confidence: 90 };
}

// ---- Prisma wrappers ----

export async function createPolicyVersion(policyId: number, version: number, content: string, createdBy?: number, effectiveFrom?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('policyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.policyVersion.create({ data: withTenantId({ policy_id: policyId, version, content, created_by: createdBy, effective_from: effectiveFrom }) });
  });}

export async function listPolicyVersions(policyId: number) {
  // Module 48 — AUTH admin policy-version console (spans tenants).
  return withTenantContext(policyManagementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.policyVersion.findMany({ where: { policy_id: policyId }, orderBy: { version: 'desc' } });
  });
}

export async function addPolicyApproval(policyId: number, approverId: number, level = 1, comments?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('policyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.policyApproval.create({ data: withTenantId({ policy_id: policyId, approver_id: approverId, level, comments }) });
  });}

export async function listPolicyApprovals(policyId: number) {
  // Module 48 — AUTH admin policy-approval console (spans tenants).
  return withTenantContext(policyManagementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.policyApproval.findMany({ where: { policy_id: policyId }, orderBy: { level: 'asc' } });
  });
}

export async function recordEnforcement(policyId: number, entityType: string, entityId: number, rule: string, enforced: boolean, result?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('policyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.policyEnforcement.create({ data: withTenantId({ policy_id: policyId, entity_type: entityType, entity_id: entityId, rule, enforced, result: result as Prisma.InputJsonValue }) });
  });}

export async function listEnforcements(policyId?: number) {
  // Module 48 — AUTH admin policy-enforcement console (spans tenants).
  return withTenantContext(policyManagementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.policyEnforcement.findMany({ where: policyId ? { policy_id: policyId } : {}, orderBy: { enforced_at: 'desc' }, take: 100 });
  });
}

export async function upsertComplianceDashboard(period: string, policyCount: number, violations: number, openActions: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('policyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  const pct = Math.max(0, Math.min(100, Math.round(((policyCount - violations) / Math.max(1, policyCount)) * 100)));
  const existing = await prisma.complianceDashboard.findUnique({ where: { period } });
  if (existing) return prisma.complianceDashboard.update({ where: { id: existing.id }, data: { policy_count: policyCount, violations, compliance_pct: pct, open_actions: openActions } });
  return prisma.complianceDashboard.create({ data: withTenantId({ period, policy_count: policyCount, violations, compliance_pct: pct, open_actions: openActions }) });
  });}

export async function attachEvidence(policyId: number, evidenceType: string, fileUrl: string, description?: string, attachedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('policyManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.evidenceItem.create({ data: withTenantId({ policy_id: policyId, evidence_type: evidenceType, file_url: fileUrl, description, attached_by: attachedBy }) });
  });}

export async function listEvidence(policyId: number) {
  // Module 48 — AUTH admin evidence console (spans tenants).
  return withTenantContext(policyManagementPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.evidenceItem.findMany({ where: { policy_id: policyId }, orderBy: { created_at: 'desc' } });
  });
}
