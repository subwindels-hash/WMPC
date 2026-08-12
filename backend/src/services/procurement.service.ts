import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 18 Step 165 — Procurement Platform (enhanced)
// ============================================================

export function evaluateBid(bid: { amount: number; deliveryTimeDays?: number; qualityScore?: number }, criteria: { maxAmount?: number; maxDeliveryDays?: number; minQuality?: number }): { score: number; passed: boolean; reasons: string[] } {
  let score = 100;
  const reasons: string[] = [];
  if (criteria.maxAmount && bid.amount > criteria.maxAmount) { score -= 30; reasons.push(`Amount ${bid.amount} exceeds max ${criteria.maxAmount}`); }
  if (criteria.maxDeliveryDays && (bid.deliveryTimeDays ?? 999) > criteria.maxDeliveryDays) { score -= 20; reasons.push(`Delivery ${bid.deliveryTimeDays}d exceeds max ${criteria.maxDeliveryDays}d`); }
  if (criteria.minQuality && (bid.qualityScore ?? 0) < criteria.minQuality) { score -= 25; reasons.push(`Quality ${bid.qualityScore} below min ${criteria.minQuality}`); }
  return { score: Math.max(0, score), passed: score >= 60, reasons };
}

export function approvalWorkflow(level: number, totalLevels: number): { nextLevel: number; isFinal: boolean } {
  return { nextLevel: level + 1, isFinal: level >= totalLevels };
}

export function contractStatus(startDate: Date, endDate?: Date, now = new Date()): 'DRAFT' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED' {
  if (now < startDate) return 'DRAFT';
  if (endDate && now > endDate) return 'EXPIRED';
  return 'ACTIVE';
}

export async function registerSupplier(companyName: string, contactEmail: string, category?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.supplierRegistration.create({ data: { company_name: companyName, contact_email: contactEmail, category, status: 'PENDING', documents: [] } });
  });}

export async function createTender(title: string, description: string, type: string, deadline?: Date, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.tender.create({ data: { title, description, type, status: 'DRAFT', deadline, created_by: createdBy } });
  });}

export async function submitBid(tenderId: number, supplierId: number, amount: number, proposal?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  const tender = await prisma.tender.findUnique({ where: { id: tenderId } });
  if (!tender) throw createError(404, 'NOT_FOUND', 'Tender not found');
  if (tender.status !== 'PUBLISHED' && tender.status !== 'OPEN') throw createError(400, 'INVALID_STATUS', 'Tender not open for bids');
  return prisma.bid.create({ data: { tender_id: tenderId, supplier_id: supplierId, amount, proposal: proposal as any, status: 'SUBMITTED' } });
  });}

export async function evaluateBidRecord(bidId: number, evaluatorId: number, score: number, criteria?: Record<string, unknown>, comments?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  if (score < 0 || score > 100) throw createError(400, 'INVALID_SCORE', 'Score 0-100');
  return prisma.bidEvaluation.create({ data: { bid_id: bidId, evaluator_id: evaluatorId, score, criteria: criteria as any, comments } });
  });}

export async function approvePurchase(purchaseOrderId: number | undefined, requestId: number | undefined, approverId: number, level = 1, status = 'APPROVED', comments?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.purchaseApproval.create({ data: { purchase_order_id: purchaseOrderId, request_id: requestId, approver_id: approverId, level, status, comments } });
  });}

export async function createContract(supplierId: number, contractNumber: string, title: string, type: string, startDate: Date, endDate?: Date, value?: number, fileUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.contractManagement.create({ data: { supplier_id: supplierId, contract_number: contractNumber, title, type, start_date: startDate, end_date: endDate, value, status: 'DRAFT', file_url: fileUrl } });
  });}

export async function supplierPerformance(supplierId: number, period: string, quality: number, delivery: number, cost: number, responsiveness = 80) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  const overall = Math.round((quality * 0.3 + delivery * 0.3 + cost * 0.2 + responsiveness * 0.2));
  return prisma.supplierPerformance.create({ data: { supplier_id: supplierId, period, quality, delivery, cost, responsiveness, overall } });
  });}

export async function procurementDashboard(period: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('procurement.service'), async (dbtx) => {
  const prisma = dbtx;

  const pos = await prisma.purchaseOrder.count({ where: { created_at: { gte: new Date(`${period}-01`) } } }).catch(() => 0);
  return prisma.procurementDashboard.upsert({
    where: { period },
    create: { period, total_spend: 0, savings: 0, supplier_count: 0, po_count: pos, avg_lead_time: 10 },
    update: { po_count: pos },
  });
  });}
