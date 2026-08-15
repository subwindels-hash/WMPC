import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 49 (2026-08-12) — Data Platform / Mesh read posture.
// listDataProducts / listDataContracts are AUTH admin consoles
// (GET /data-mesh/*). Product names are globally unique, so the
// catalog spans tenants — constructed directly (ambient ALS
// always wins inside getServiceContext).
// ------------------------------------------------------------------
export function dataMeshPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'dataMesh.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 21 Step 261 — Data Governance & Data Mesh Platform
// Domain-based data ownership, data mesh architecture, data products,
// enterprise data catalog, business glossary, metadata repository, data
// lineage, master metadata registry, data stewardship, quality monitoring,
// classification, sensitive-data/PII tagging, retention/archiving, data
// contracts, cross-service sharing, AI + regulatory data governance.
// Extends Step 169 Data Platform + Step 147 Data Governance.
// ============================================================

export function dataProductQuality(checks: Array<{ name: string; passed: boolean }>): { score: number; failed: string[] } {
  const failed = checks.filter(c => !c.passed).map(c => c.name);
  return { score: checks.length ? Math.round(((checks.length - failed.length) / checks.length) * 100) : 100, failed };
}

export function contractCompliance(contract: { status: string; guarantees: Record<string, unknown> }, actual: Record<string, unknown>): { compliant: boolean; violations: string[] } {
  const violations: string[] = [];
  for (const [k, v] of Object.entries(contract.guarantees)) {
    if (actual[k] === undefined) continue;
    if (k === 'availability' && Number(actual[k]) < Number(v)) violations.push(`availability ${actual[k]} < ${v}`);
    if (k === 'freshness_minutes' && Number(actual[k]) > Number(v)) violations.push(`freshness ${actual[k]} > ${v} min`);
  }
  return { compliant: violations.length === 0, violations };
}

export function piiClassification(fields: Array<{ name: string }>): { pii: string[]; nonPii: string[] } {
  const PII_PATTERNS = ['email', 'phone', 'bvn', 'nin', 'address', 'dob', 'name', 'card', 'account', 'ip'];
  const pii = fields.filter(f => PII_PATTERNS.some(p => f.name.toLowerCase().includes(p))).map(f => f.name);
  const nonPii = fields.filter(f => !PII_PATTERNS.some(p => f.name.toLowerCase().includes(p))).map(f => f.name);
  return { pii, nonPii };
}

export function domainOwnership(domains: Array<{ domain: string; owner_id: number | null }>): { owned: number; orphaned: string[] } {
  return { owned: domains.filter(d => d.owner_id != null).length, orphaned: domains.filter(d => d.owner_id == null).map(d => d.domain) };
}

// ---- Prisma wrappers ----

export async function createDataProduct(name: string, domain: string, schema?: Record<string, unknown>, ownerId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataMesh.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.dataProduct.create({ data: withTenantId({ name, domain, schema: (schema ?? {}) as Prisma.InputJsonValue, owner_id: ownerId }) });
  });}

export async function listDataProducts(domain?: string, status?: string) {
  // Module 49 — AUTH admin data-product catalog (unique names span tenants).
  return withTenantContext(dataMeshPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.dataProduct.findMany({ where: { ...(domain ? { domain } : {}), ...(status ? { status } : {}) }, orderBy: { name: 'asc' } });
  });
}

export async function createDataContract(productId: number, consumer: string, schemaVersion: string, guarantees?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataMesh.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.dataProduct.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Data product not found');
  return prisma.dataContract.create({ data: withTenantId({ product_id: productId, consumer, schema_version: schemaVersion, guarantees: (guarantees ?? {}) as Prisma.InputJsonValue }) });
  });}

export async function listDataContracts(productId?: number) {
  // Module 49 — AUTH admin data-contract console (spans tenants).
  return withTenantContext(dataMeshPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.dataContract.findMany({ where: productId ? { product_id: productId } : {}, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
