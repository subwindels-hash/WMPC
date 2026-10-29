import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Steps 201–240 — Engineering Blueprint & Delivery Standards
// Registry for the "how to build it" standards: API spec repository, event
// catalog, database architecture, microservice architecture, reference
// architecture (C4/DDD), IaC, CI/CD & DevSecOps, testing framework, security
// engineering, AI engineering standards, UI/UX design system, docs portal,
// operational runbooks, compliance mapping, performance engineering, release
// governance, developer experience, quality gates, support & operations,
// continuous improvement framework.
// ============================================================

export const STANDARD_CATEGORIES = ['api_spec','event_catalog','db_architecture','microservice','reference_arch','iac','cicd','testing','security','ai_engineering','design_system','docs_portal','runbooks','compliance_mapping','performance','release_governance','dx','quality_gates','support_ops','continuous_improvement'] as const;

export function qualityGateCheck(gates: Array<{ name: string; passed: boolean }>): { allPassed: boolean; failed: string[]; pct: number } {
  const failed = gates.filter(g => !g.passed).map(g => g.name);
  return { allPassed: failed.length === 0, failed, pct: gates.length ? Math.round(((gates.length - failed.length) / gates.length) * 100) : 100 };
}

export function complianceCoverage(mappings: Array<{ requirement: string; mapped: boolean }>): { pct: number; unmapped: string[] } {
  const unmapped = mappings.filter(m => !m.mapped).map(m => m.requirement);
  return { pct: mappings.length ? Math.round(((mappings.length - unmapped.length) / mappings.length) * 100) : 100, unmapped };
}

export function perfBudgetStatus(actualMs: number, budgetMs: number): 'PASS' | 'WARN' | 'FAIL' {
  if (actualMs <= budgetMs) return 'PASS';
  if (actualMs <= budgetMs * 1.2) return 'WARN';
  return 'FAIL';
}

export function releaseGateStatus(gates: Array<{ name: string; passed: boolean }>): { releasable: boolean; blockers: string[] } {
  const blockers = gates.filter(g => !g.passed).map(g => g.name);
  return { releasable: blockers.length === 0, blockers };
}

export async function createStandard(step: number, category: string, title: string, description?: string, docUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('engineeringBlueprint.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!STANDARD_CATEGORIES.includes(category as any)) throw createError(400, 'INVALID_CATEGORY', `category must be one of ${STANDARD_CATEGORIES.join(', ')}`);
  return prisma.engineeringStandard.create({ data: withTenantId({ step, category, title, description, doc_url: docUrl }) });
  });}

export async function listStandards(category?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.engineeringStandard.findMany({ where: category ? { category, status: 'ACTIVE' } : { status: 'ACTIVE' }, orderBy: [{ category: 'asc' }, { step: 'asc' }], take: 200 }));
}
