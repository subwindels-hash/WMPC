import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 50 (2026-08-12) — Tax / AML / Financial Crime read posture.
// listComplianceChecks is an AUTH admin console
// (GET /financial-crime/checks). The queue spans tenants —
// constructed directly (ambient ALS always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function financialCrimePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'financialCrime.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 18 Step 162 — Financial Crime Prevention Platform
// AML/KYC/KYB/CDD/EDD/sanctions/PEP/adverse media; transaction monitoring, suspicious-activity detection, case management, risk scoring, network analysis, fraud-ring detection, AI behavioral analytics, dashboards.
// ============================================================

export function sanctionsMatch(name: string, sanctionsList: Array<{ name: string; country?: string }>): { matched: boolean; matches: Array<{ name: string; score: number }> } {
  const lower = name.toLowerCase();
  const matches: Array<{ name: string; score: number }> = [];
  for (const s of sanctionsList) {
    const sLower = s.name.toLowerCase();
    if (lower.includes(sLower) || sLower.includes(lower)) {
      const score = lower === sLower ? 100 : 80;
      matches.push({ name: s.name, score });
    }
  }
  return { matched: matches.length > 0, matches };
}

export function pepMatch(name: string, pepList: Array<{ name: string; position?: string }>): { matched: boolean; matches: Array<{ name: string; position?: string; score: number }> } {
  const lower = name.toLowerCase();
  const matches: Array<{ name: string; position?: string; score: number }> = [];
  for (const p of pepList) {
    if (lower.includes(p.name.toLowerCase())) matches.push({ name: p.name, position: p.position, score: 85 });
  }
  return { matched: matches.length > 0, matches };
}

export function adverseMediaMatch(name: string, articles: Array<{ title: string; sentiment: string }>): { matched: boolean; riskScore: number; articles: Array<{ title: string; sentiment: string }> } {
  const lower = name.toLowerCase();
  const matched = articles.filter(a => a.title.toLowerCase().includes(lower) && a.sentiment === 'negative');
  const riskScore = Math.min(100, matched.length * 25);
  return { matched: matched.length > 0, riskScore, articles: matched };
}

export function transactionRiskScore(amount: number, currency: string, frequencyPerDay: number, isCrossBorder: boolean, isRoundAmount: boolean): { score: number; factors: Record<string, number> } {
  let score = 0;
  const factors: Record<string, number> = {};
  if (amount > 1000000) { score += 30; factors.high_amount = 30; }
  else if (amount > 100000) { score += 15; factors.medium_amount = 15; }
  if (frequencyPerDay > 10) { score += 25; factors.high_frequency = 25; }
  else if (frequencyPerDay > 5) { score += 10; factors.medium_frequency = 10; }
  if (isCrossBorder) { score += 20; factors.cross_border = 20; }
  if (isRoundAmount) { score += 10; factors.round_amount = 10; }
  if (['USD','EUR'].includes(currency) && amount > 500000) { score += 10; factors.major_currency_large = 10; }
  return { score: Math.min(100, score), factors };
}

export function networkRiskScore(relatedUsers: number, sameDevice: number, sameIp: number, sameAddress: number): number {
  let score = 0;
  score += Math.min(30, relatedUsers * 5);
  score += sameDevice * 10;
  score += sameIp * 5;
  score += sameAddress * 8;
  return Math.min(100, score);
}

export async function listComplianceChecks(opts: { userId?: number; status?: string } = {}) {
  // Module 50 — AUTH admin KYC/AML check console (spans tenants).
  return withTenantContext(financialCrimePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.complianceCheck.findMany({
    where: { ...(opts.userId ? { user_id: opts.userId } : {}), ...(opts.status ? { status: opts.status } : {}) },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
  });
}

export async function createComplianceCheck(userId: number, checkType: string, provider?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('financialCrime.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.complianceCheck.create({ data: withTenantId({ user_id: userId, check_type: checkType, status: 'PENDING', provider, risk_level: 'LOW' }) });
  });}

export async function updateComplianceCheck(checkId: number, status: string, result?: Record<string, unknown>, riskLevel?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('financialCrime.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.complianceCheck.update({ where: { id: checkId }, data: { status, result: result as any, risk_level: riskLevel ?? 'LOW' } });
  });}

export async function monitorTransaction(userId: number, amount: number, currency = 'NGN') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('financialCrime.service'), async (dbtx) => {
  const prisma = dbtx;

  const score = transactionRiskScore(amount, currency, 1, false, amount % 100000 === 0);
  return prisma.amlTransactionMonitoring.create({ data: withTenantId({ user_id: userId, amount, currency: currency as any, risk_score: score.score, status: score.score > 60 ? 'FLAGGED' : 'CLEARED' }) });
  });}

export async function createCase(checkId: number | undefined, priority = 'MEDIUM') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('financialCrime.service'), async (dbtx) => {
  const prisma = dbtx;

  const caseNumber = `FC-${Date.now().toString(36).toUpperCase()}`;
  return prisma.financialCrimeCase.create({ data: withTenantId({ case_number: caseNumber, check_id: checkId, status: 'OPEN', priority }) });
  });}
