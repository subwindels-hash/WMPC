import { withTenantId, withTenantContext, getServiceContext, type RequestContext } from '../config/database.js';
import { authIdentityContext } from './authContext.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient(prismaClientOptions());

function operationsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'operations.platform',
    requestId: undefined,
  };
}

// Session 18 — Tax Intelligence (161), Financial Crime/AML (162),
// Procurement (165), Learning & Certification (167).
//
// Deep Batch 2 (Session 18 audit): the /operations surface previously
// re-implemented Tax, Compliance and Procurement against the SAME tables as
// the canonical services (taxIntelligence.service, financialCrime.service,
// procurement.service) with divergent logic (e.g. operations.upsertTaxRule
// skipped jurisdiction validation; operations.createComplianceCheck defaulted
// risk_level differently; operations.createSupplier diverged from
// procurement.registerSupplier). Per the no-duplicate doctrine, this service
// is now a THIN DELEGATION to the canonical engines; /operations remains
// mounted as a backward-compatible alias. `calculateTax` is retained as a pure
// helper for its test contract (canonical tax math lives in
// taxIntelligence.isInclusivePricing/calculateTaxAmount).

// ---- Tax Intelligence (161) — delegates to taxIntelligence.service ----

export async function upsertTaxRule(input: { jurisdiction: string; taxType?: string; rate: number; isInclusive?: boolean; minAmount?: number; maxAmount?: number }) {
  const { createTaxRule } = await import('./taxIntelligence.service.js');
  return createTaxRule(input.jurisdiction, input.taxType ?? 'VAT', input.rate, input.isInclusive ?? false);
}
export async function listTaxRules(jurisdiction?: string) {
  const { listTaxRules } = await import('./taxIntelligence.service.js');
  return listTaxRules(jurisdiction);
}
/** Calculate tax for an amount. Pure (unit-tested). */
export function calculateTax(amount: number, ratePct: number, isInclusive: boolean): { tax: number; taxable: number } {
  if (isInclusive) {
    const taxable = Math.round((amount / (1 + ratePct / 100)) * 100) / 100;
    return { tax: Math.round((amount - taxable) * 100) / 100, taxable };
  }
  const tax = Math.round((amount * ratePct / 100) * 100) / 100;
  return { tax, taxable: amount };
}

// ---- Financial Crime / Compliance (162) — delegates to financialCrime.service ----

export async function createComplianceCheck(userId: number, input: { checkType: string; provider?: string }) {
  const { createComplianceCheck } = await import('./financialCrime.service.js');
  return createComplianceCheck(userId, input.checkType, input.provider);
}
export async function listComplianceChecks(opts: { userId?: number; status?: string } = {}) {
  const { listComplianceChecks } = await import('./financialCrime.service.js');
  return listComplianceChecks(opts);
}
export async function resolveCheck(checkId: number, reviewerId: number, status: string, riskLevel: string, result?: Record<string, unknown>) {
  const { updateComplianceCheck } = await import('./financialCrime.service.js');
  return updateComplianceCheck(checkId, status, result, riskLevel);
}

// ---- Procurement (165) — delegates to procurement.service ----

export async function createSupplier(input: { name: string; email?: string; phone?: string; category?: string }) {
  const { registerSupplier } = await import('./procurement.service.js');
  return registerSupplier(input.name, input.email ?? '', input.category);
}
export async function listSuppliers() {
  // Read-only over the canonical supplier table (no divergent writes).
  return withTenantContext(operationsPlatformContext(), (tx) =>
    tx.supplier.findMany({ orderBy: { rating: 'desc' } }),
  );
}

export async function createProcurementRequest(creatorId: number, input: { requestType?: string; title: string; description?: string; supplierId?: number; items?: Array<Record<string, unknown>>; budget?: number; deadline?: Date }) {
  // Canonical procurement uses tenders; map the alias's request onto a tender.
  const { createTender } = await import('./procurement.service.js');
  return createTender(input.title, input.description ?? '', input.requestType ?? 'RFQ', input.deadline, creatorId);
}
export async function listProcurementRequests(status?: string) {
  // Read-only over the canonical tender table.
  return withTenantContext(operationsPlatformContext(), (tx) =>
    tx.tender.findMany({
      where: status ? { status } : {},
      orderBy: { created_at: 'desc' },
      take: 50,
    }),
  );
}

// ---- Learning & Certification (167) — delegates to learningPlatform.service ----

// ---- Learning & Certification (167) — CertificationProgram/Certificate are
// the canonical S18 tables; /operations is their primary service surface ----

export async function createProgram(input: { name: string; description?: string; modules?: Array<Record<string, unknown>>; passingScore?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('operations.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.certificationProgram.create({
    data: withTenantId({ name: input.name, description: input.description, modules: (input.modules ?? []) as Prisma.InputJsonValue, passing_score: input.passingScore ?? 70 }),
  });
  });}
export async function listPrograms() {
  return withTenantContext(operationsPlatformContext(), (tx) =>
    tx.certificationProgram.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { certificates: true, assessments: true } } },
    }),
  );
}
export async function issueCertificate(programId: number, userId: number, score: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('operations.service'), async (dbtx) => {
  const prisma = dbtx;

  const code = `CERT-${programId}-${userId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.certificate.create({ data: withTenantId({ program_id: programId, user_id: userId, certificate_code: code, score }) });
  });}
export async function listMyCertificates(userId: number) {
  const u = await withTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  const tenantId = u?.tenant_id ?? null;
  return withTenantContext(
    {
      tenantId,
      userId,
      platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
      tenantRole: null,
      serviceIdentity: 'operations.user',
      requestId: undefined,
    },
    (tx) =>
      tx.certificate.findMany({
        where: { user_id: userId },
        orderBy: { issued_at: 'desc' },
        include: { program: { select: { name: true } } },
      }),
  );
}

/** Certification pass/fail decision. Pure (unit-tested). */
export function hasPassed(score: number, passingScore: number): boolean { return score >= passingScore; }
