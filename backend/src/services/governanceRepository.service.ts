import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 48 (2026-08-12) — Workflow / Governance read posture.
// Policy / SOP / checklist / risk / radar / metadata catalogs
// are AUTH admin consoles (GET /governance/*). Policy names
// are globally unique, so lists span tenants — constructed
// directly (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function governanceRepositoryPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'governanceRepository.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 19 Step 180 — Metadata, Governance & Architecture Repository
// Configurable metadata for products/categories/vendors/customers/orders/
// wallets/payments/shipments/warehouses/documents/AI agents/workflows/
// notifications/reports; architecture governance repository (ADRs, DDD
// domain map, bounded contexts, glossary, coding/API/UI standards, naming,
// versioning, DB/event standards, security baselines, performance budgets,
// dependency policies, doc standards, release governance, deprecation
// policies, technology radar, approved framework registry); enterprise
// governance (policy mgmt, SOPs, compliance checklists, governance
// dashboards, risk register, decision logs, audit readiness, CAB workflows).
// ============================================================

export const META_ENTITY_TYPES = ['product','category','vendor','customer','order','wallet','payment','shipment','warehouse','document','ai_agent','workflow','notification','report'] as const;

export function riskScore(likelihood: number, impact: number): number {
  return Math.max(1, Math.min(25, likelihood * impact));
}

export function riskLevel(score: number): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
  if (score >= 20) return 'CRITICAL';
  if (score >= 12) return 'HIGH';
  if (score >= 6) return 'MEDIUM';
  return 'LOW';
}

export function checklistProgress(items: Array<{ done: boolean }>): { pct: number; done: number; total: number } {
  const done = items.filter(i => i.done).length;
  return { pct: items.length ? Math.round((done / items.length) * 100) : 0, done, total: items.length };
}

export function policyVersion(bump: 'major' | 'minor' | 'patch', current: number): number {
  if (bump === 'major') return current + 1000;
  if (bump === 'minor') return current + 10;
  return current + 1;
}

export function validateMetadata(fields: Array<{ name: string; required?: boolean }>, data: Record<string, unknown>): { ok: boolean; missing: string[] } {
  const missing = fields.filter(f => f.required && data[f.name] === undefined).map(f => f.name);
  return { ok: missing.length === 0, missing };
}

export function radarRingApproval(ring: string): { requiresApproval: boolean; note: string } {
  switch (ring) {
    case 'ADOPT': return { requiresApproval: true, note: 'ADOPT requires CAB approval + technology radar entry' };
    case 'TRIAL': return { requiresApproval: false, note: 'TRIAL allowed in sandbox/staging with owner' };
    case 'ASSESS': return { requiresApproval: false, note: 'ASSESS is exploratory — no approval needed' };
    case 'HOLD': return { requiresApproval: true, note: 'HOLD requires deprecation review sign-off' };
    default: return { requiresApproval: true, note: 'Unknown ring' };
  }
}

export function complianceSummary(items: Array<{ regulation: string; status: string }>): { total: number; passed: number; inProgress: number; failed: number } {
  const passed = items.filter(i => i.status === 'PASSED').length;
  const inProgress = items.filter(i => i.status === 'IN_PROGRESS').length;
  const failed = items.filter(i => i.status === 'FAILED').length;
  return { total: items.length, passed, inProgress, failed };
}

// ---- Prisma wrappers ----

export async function createMetadataSchema(entityType: string, name: string, fields: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceRepository.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!META_ENTITY_TYPES.includes(entityType as any)) throw createError(400, 'INVALID_ENTITY_TYPE', `entity_type must be one of ${META_ENTITY_TYPES.join(', ')}`);
  return prisma.metadataSchema.create({ data: withTenantId({ entity_type: entityType, name, fields: fields as any }) });
  });}

export async function listMetadataSchemas(entityType?: string) {
  // Module 48 — AUTH admin metadata-schema catalog (spans tenants).
  return withTenantContext(governanceRepositoryPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.metadataSchema.findMany({ where: entityType ? { entity_type: entityType, is_active: true } : { is_active: true }, orderBy: { entity_type: 'asc' } });
  });
}

export async function createPolicy(name: string, category: string, content: string, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceRepository.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.governancePolicy.create({ data: withTenantId({ name, category, content, version: 1, created_by: createdBy }) });
  });}

export async function listPolicies(category?: string, status?: string) {
  // Module 48 — AUTH admin policy catalog (unique names span tenants).
  return withTenantContext(governanceRepositoryPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.governancePolicy.findMany({ where: { ...(category ? { category } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function createSop(title: string, category: string, steps: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceRepository.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.sop.create({ data: withTenantId({ title, category, steps: steps as any }) });
  });}

export async function listSops(category?: string) {
  // Module 48 — AUTH admin SOP catalog (spans tenants).
  return withTenantContext(governanceRepositoryPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.sop.findMany({ where: category ? { category, is_active: true } : { is_active: true }, orderBy: { title: 'asc' } });
  });
}

export async function createChecklist(name: string, regulation: string, items: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceRepository.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.complianceChecklist.create({ data: withTenantId({ name, regulation, items: items as any }) });
  });}

export async function listChecklists(regulation?: string) {
  // Module 48 — AUTH admin compliance-checklist catalog (spans tenants).
  return withTenantContext(governanceRepositoryPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.complianceChecklist.findMany({ where: regulation ? { regulation } : {}, orderBy: { created_at: 'desc' } });
  });
}

export async function createRisk(title: string, category: string, likelihood: number, impact: number, mitigation?: string, owner?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceRepository.service'), async (dbtx) => {
  const prisma = dbtx;

  if (likelihood < 1 || likelihood > 5 || impact < 1 || impact > 5) throw createError(400, 'INVALID_RISK_SCALE', 'likelihood/impact 1-5');
  return prisma.riskRegister.create({ data: withTenantId({ title, category, likelihood, impact, score: riskScore(likelihood, impact), mitigation, owner }) });
  });}

export async function listRisks(category?: string) {
  // Module 48 — AUTH admin risk-register console (spans tenants).
  return withTenantContext(governanceRepositoryPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.riskRegister.findMany({ where: category ? { category } : {}, orderBy: { score: 'desc' }, take: 50 });
  });
}

export async function addRadarEntry(name: string, quadrant: string, ring: string, description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('governanceRepository.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.technologyRadar.create({ data: withTenantId({ name, quadrant, ring, description }) });
  });}

export async function listRadar(quadrant?: string) {
  // Module 48 — AUTH admin technology-radar catalog (unique names span tenants).
  return withTenantContext(governanceRepositoryPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.technologyRadar.findMany({ where: quadrant ? { quadrant } : {}, orderBy: [{ quadrant: 'asc' }, { ring: 'asc' }] });
  });
}
