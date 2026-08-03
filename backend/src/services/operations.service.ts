import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();

// Session 18 — Tax Intelligence (161), Financial Crime/AML (162),
// Procurement (165), Learning & Certification (167).

// ---- Tax Intelligence (161) ----
export async function upsertTaxRule(input: { jurisdiction: string; taxType?: string; rate: number; isInclusive?: boolean; minAmount?: number; maxAmount?: number }) {
  return prisma.taxRule.upsert({
    where: { jurisdiction_tax_type: { jurisdiction: input.jurisdiction, tax_type: input.taxType ?? 'VAT' } },
    update: { rate: input.rate, is_inclusive: input.isInclusive ?? false },
    create: { jurisdiction: input.jurisdiction, tax_type: input.taxType ?? 'VAT', rate: input.rate, is_inclusive: input.isInclusive ?? false, min_amount: input.minAmount ?? 0, max_amount: input.maxAmount },
  });
}
export async function listTaxRules(jurisdiction?: string) {
  return prisma.taxRule.findMany({ where: { is_active: true, ...(jurisdiction ? { jurisdiction } : {}) }, orderBy: { jurisdiction: 'asc' } });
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

// ---- Financial Crime / Compliance (162) ----
export async function createComplianceCheck(userId: number, input: { checkType: string; provider?: string }) {
  return prisma.complianceCheck.create({ data: { user_id: userId, check_type: input.checkType, provider: input.provider, status: 'PENDING' } });
}
export async function listComplianceChecks(opts: { userId?: number; status?: string } = {}) {
  return prisma.complianceCheck.findMany({ where: { ...(opts.userId ? { user_id: opts.userId } : {}), ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
}
export async function resolveCheck(checkId: number, reviewerId: number, status: string, riskLevel: string, result?: Record<string, unknown>) {
  return prisma.complianceCheck.update({ where: { id: checkId }, data: { status, risk_level: riskLevel, reviewed_by: reviewerId, result: result as Prisma.InputJsonValue } });
}

// ---- Procurement (165) ----
export async function createSupplier(input: { name: string; email?: string; phone?: string; category?: string }) {
  return prisma.supplier.create({ data: { name: input.name, email: input.email, phone: input.phone, category: input.category } });
}
export async function listSuppliers() { return prisma.supplier.findMany({ orderBy: { rating: 'desc' } }); }
export async function createProcurementRequest(creatorId: number, input: { requestType?: string; title: string; description?: string; supplierId?: number; items?: Array<Record<string, unknown>>; budget?: number; deadline?: Date }) {
  return prisma.procurementRequest.create({ data: { request_type: input.requestType ?? 'RFQ', title: input.title, description: input.description, supplier_id: input.supplierId, items: (input.items ?? []) as Prisma.InputJsonValue, budget: input.budget, deadline: input.deadline, created_by: creatorId } });
}
export async function listProcurementRequests(status?: string) {
  return prisma.procurementRequest.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 });
}

// ---- Learning & Certification (167) ----
export async function createProgram(input: { name: string; description?: string; modules?: Array<Record<string, unknown>>; passingScore?: number }) {
  return prisma.certificationProgram.create({ data: { name: input.name, description: input.description, modules: (input.modules ?? []) as Prisma.InputJsonValue, passing_score: input.passingScore ?? 70 } });
}
export async function listPrograms() { return prisma.certificationProgram.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } }); }
export async function issueCertificate(programId: number, userId: number, score: number) {
  const program = await prisma.certificationProgram.findUnique({ where: { id: programId } });
  if (!program) throw createError(404, 'NOT_FOUND', 'Program not found');
  const passed = score >= program.passing_score;
  if (!passed) throw createError(400, 'FAILED', `Score ${score} below passing ${program.passing_score}`);
  const code = `CERT-${programId}-${userId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.certificate.create({ data: { program_id: programId, user_id: userId, certificate_code: code, score } });
}
export async function listMyCertificates(userId: number) {
  return prisma.certificate.findMany({ where: { user_id: userId }, include: { program: { select: { name: true } } }, orderBy: { issued_at: 'desc' } });
}
/** Determine if a score passes. Pure (unit-tested). */
export function hasPassed(score: number, passingScore: number): boolean { return score >= passingScore; }
