import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 268 — Platform Certification Framework
// Per-release certifications for architecture, security, performance,
// accessibility, AI governance, compliance, DR, scalability, marketplace,
// payment, mobile.
// ============================================================

export const CERT_NAMES = ['architecture','security','performance','accessibility','ai_governance','compliance','dr','scalability','marketplace','payment','mobile'] as const;

export function certificationResult(checklist: Array<{ passed: boolean }>): { score: number; certified: boolean; failed: number } {
  const failed = checklist.filter(c => !c.passed).length;
  const score = checklist.length ? Math.round(((checklist.length - failed) / checklist.length) * 100) : 100;
  return { score, certified: failed === 0, failed };
}

export function certificationGate(name: string, score: number): { passed: boolean; minScore: number } {
  const minScore = name === 'security' || name === 'payment' ? 90 : 80;
  return { passed: score >= minScore, minScore };
}

export function evidenceSufficiency(items: Array<{ evidence_url: string | null }>): { complete: boolean; missing: number } {
  const missing = items.filter(i => !i.evidence_url).length;
  return { complete: missing === 0 && items.length > 0, missing };
}

// ---- Prisma wrappers ----

export async function createCertification(name: string, releaseVersion: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('certificationFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!CERT_NAMES.includes(name as any)) throw createError(400, 'INVALID_CERT', `name must be one of ${CERT_NAMES.join(', ')}`);
  return prisma.platformCertification.create({ data: withTenantId({ name, release_version: releaseVersion }) });
  });}

export async function listCertifications(status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.platformCertification.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' }, take: 50 }));
}

export async function addChecklistItem(certificationId: number, item: string, evidenceUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('certificationFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.certificationChecklist.create({ data: withTenantId({ certification_id: certificationId, item, evidence_url: evidenceUrl }) });
  });}

export async function certify(certificationId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('certificationFramework.service'), async (dbtx) => {
  const prisma = dbtx;

  const items = await prisma.certificationChecklist.findMany({ where: { certification_id: certificationId } });
  const result = certificationResult(items);
  const gate = certificationGate((await prisma.platformCertification.findUnique({ where: { id: certificationId } }))?.name ?? '', result.score);
  if (!gate.passed) throw createError(400, 'CERT_FAILED', `score ${result.score} below min ${gate.minScore}`);
  return prisma.platformCertification.update({ where: { id: certificationId }, data: { status: 'CERTIFIED', score: result.score, certified_at: new Date() } });
  });}

export async function listChecklist(certificationId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.certificationChecklist.findMany({ where: { certification_id: certificationId } }));
}
