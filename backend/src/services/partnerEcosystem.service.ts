import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 246 — Ecosystem & Partner Platform
// Partner types (technology, payment, logistics, government, financial
// institutions, AI providers, marketplace sellers, enterprise customers,
// developers, system integrators); partner portal, certification, revenue
// sharing, analytics, joint solutions, marketplace listings, partner APIs.
// Extends Step 170 PartnerPortal — not a second partner stack.
// ============================================================

export const PARTNER_TYPES = ['technology','payment','logistics','government','financial_institution','ai_provider','marketplace_seller','enterprise_customer','developer','system_integrator'] as const;

export function partnerTier(revenueShare: number, certified: boolean, activeMonths: number): 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' {
  if (certified && revenueShare >= 15 && activeMonths >= 12) return 'PLATINUM';
  if (certified && revenueShare >= 10 && activeMonths >= 6) return 'GOLD';
  if (certified && activeMonths >= 3) return 'SILVER';
  return 'BRONZE';
}

export function revenueShareDue(grossRevenue: number, sharePct: number): { due: number; netToPlatform: number } {
  const due = Math.round(grossRevenue * (sharePct / 100) * 100) / 100;
  return { due, netToPlatform: Math.round((grossRevenue - due) * 100) / 100 };
}

export function certificationStatus(expiresAt: Date | null, now = new Date()): 'VALID' | 'EXPIRING' | 'EXPIRED' {
  if (!expiresAt) return 'VALID';
  const daysLeft = Math.round((new Date(expiresAt).getTime() - now.getTime()) / 86400000);
  if (daysLeft < 0) return 'EXPIRED';
  if (daysLeft <= 30) return 'EXPIRING';
  return 'VALID';
}

export function partnerHealth(active: boolean, certifications: number, openIssues: number): { status: 'HEALTHY' | 'DEGRADED' | 'INACTIVE'; reason: string } {
  if (!active) return { status: 'INACTIVE', reason: 'partner inactive' };
  if (openIssues > 5) return { status: 'DEGRADED', reason: `${openIssues} open issues` };
  return { status: 'HEALTHY', reason: `active with ${certifications} certification(s)` };
}

// ---- Prisma wrappers ----

export async function createPartner(name: string, partnerType: string, contactEmail: string | undefined, revenueShare = 0) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('partnerEcosystem.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!PARTNER_TYPES.includes(partnerType as any)) throw createError(400, 'INVALID_PARTNER_TYPE', `partner_type must be one of ${PARTNER_TYPES.join(', ')}`);
  return prisma.partnerAccount.create({ data: withTenantId({ name, partner_type: partnerType, contact_email: contactEmail, revenue_share: revenueShare }) });
  });}

export async function listPartners(partnerType?: string, status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.partnerAccount.findMany({ where: { ...(partnerType ? { partner_type: partnerType } : {}), ...(status ? { status } : {}) }, orderBy: { name: 'asc' } }));
}

export async function certifyPartner(partnerId: number, certification: string, level = 'BRONZE', expiresAt?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('partnerEcosystem.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.partnerCertification.create({ data: withTenantId({ partner_id: partnerId, certification, level, expires_at: expiresAt, status: 'APPROVED' }) });
  });}

export async function listCertifications(partnerId?: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.partnerCertification.findMany({ where: partnerId ? { partner_id: partnerId } : {}, orderBy: { issued_at: 'desc' }, take: 50 }));
}
