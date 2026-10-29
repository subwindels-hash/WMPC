import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 20 Step 184 — Contract Lifecycle Management (CLM)
// Contract authoring, AI drafting, clause library, version control, approval
// workflow, negotiation tracking, e-signatures, renewal management, obligation
// tracking, compliance monitoring, contract analytics, risk scoring.
// Reuses Step 165 ContractManagement + existing Contract placeholder + e-sign
// from Step 174 forms. isContractExpired stays in commerceOS.service.ts.
// ============================================================

export const CLAUSE_CATEGORIES = ['payment','delivery','liability','termination','ip','sla','general'] as const;

export function clauseCoverage(clauses: Array<{ category: string }>, required: string[]): { covered: string[]; missing: string[]; pct: number } {
  const present = new Set(clauses.map(c => c.category));
  const missing = required.filter(r => !present.has(r));
  const covered = required.filter(r => present.has(r));
  return { covered, missing, pct: required.length ? Math.round((covered.length / required.length) * 100) : 100 };
}

export function contractRiskScore(contract: { status: string; start_date?: Date | null; end_date?: Date | null; value?: number | null }, obligations: Array<{ status: string; due_date?: Date | null }>, now = new Date()): { score: number; level: 'LOW' | 'MEDIUM' | 'HIGH'; reasons: string[] } {
  let score = 20;
  const reasons: string[] = [];
  if (contract.end_date && new Date(contract.end_date) < now) { score += 40; reasons.push('contract expired'); }
  else if (contract.end_date && (new Date(contract.end_date).getTime() - now.getTime()) < 90 * 86400000) { score += 15; reasons.push('expiring within 90 days'); }
  const overdue = obligations.filter(o => o.status === 'OVERDUE' || (o.status === 'OPEN' && o.due_date && new Date(o.due_date) < now)).length;
  if (overdue > 0) { score += Math.min(30, overdue * 10); reasons.push(`${overdue} overdue obligations`); }
  if (contract.value != null && Number(contract.value) > 50000000) { score += 15; reasons.push('high-value contract'); }
  return { score: Math.min(100, score), level: score >= 70 ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW', reasons };
}

export function renewalNoticeWindow(endDate: Date, noticeDays: number, now = new Date()): { dueSoon: boolean; daysLeft: number; action: 'NONE' | 'NOTICE' | 'RENEW' | 'EXPIRED' } {
  const daysLeft = Math.round((new Date(endDate).getTime() - now.getTime()) / 86400000);
  if (daysLeft < 0) return { dueSoon: false, daysLeft, action: 'EXPIRED' };
  if (daysLeft <= noticeDays) return { dueSoon: true, daysLeft, action: 'NOTICE' };
  if (daysLeft <= noticeDays * 2) return { dueSoon: true, daysLeft, action: 'RENEW' };
  return { dueSoon: false, daysLeft, action: 'NONE' };
}

export function obligationStatus(dueDate: Date | null, status: string, now = new Date()): string {
  if (status === 'COMPLETED' || status === 'WAIVED') return status;
  if (dueDate && new Date(dueDate) < now) return 'OVERDUE';
  return status;
}

// ---- Prisma wrappers (existing /commerce-os createContract/executeContract reused) ----

export async function addClause(contractId: number, clauseNumber: number, title: string, content: string, category = 'general', isStandard = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contractLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  const contract = await prisma.contract.findUnique({ where: { id: contractId } });
  if (!contract) throw createError(404, 'NOT_FOUND', 'Contract not found');
  return prisma.contractClause.create({ data: withTenantId({ contract_id: contractId, clause_number: clauseNumber, title, content, category, is_standard: isStandard }) });
  });}

export async function listClauses(contractId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.contractClause.findMany({ where: { contract_id: contractId }, orderBy: { clause_number: 'asc' } }));
}

export async function versionContract(contractId: number, version: number, changeSummary: string, createdBy?: number, contentUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contractLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contractVersion.create({ data: withTenantId({ contract_id: contractId, version, change_summary: changeSummary, created_by: createdBy, content_url: contentUrl }) });
  });}

export async function listVersions(contractId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.contractVersion.findMany({ where: { contract_id: contractId }, orderBy: { version: 'desc' } }));
}

export async function addApproval(contractId: number, approverId: number, level = 1, comments?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contractLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contractApproval.create({ data: withTenantId({ contract_id: contractId, approver_id: approverId, level, comments }) });
  });}

export async function listApprovals(contractId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.contractApproval.findMany({ where: { contract_id: contractId }, orderBy: { level: 'asc' } }));
}

export async function addObligation(contractId: number, obligationType: string, description: string, dueDate?: Date, assigneeId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contractLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contractObligation.create({ data: withTenantId({ contract_id: contractId, obligation_type: obligationType, description, due_date: dueDate, assignee_id: assigneeId }) });
  });}

export async function listObligations(contractId: number, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.contractObligation.findMany({ where: { contract_id: contractId, ...(status ? { status } : {}) }, orderBy: { due_date: 'asc' } }));
}

export async function scheduleRenewal(contractId: number, renewalType = 'MANUAL', noticeDays = 30) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('contractLifecycle.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contractRenewal.create({ data: withTenantId({ contract_id: contractId, renewal_type: renewalType, notice_days: noticeDays }) });
  });}

export async function listRenewals(contractId?: number, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.contractRenewal.findMany({ where: { ...(contractId ? { contract_id: contractId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' } }));
}
