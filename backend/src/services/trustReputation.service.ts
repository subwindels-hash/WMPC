import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 19 Step 178 — Trust & Reputation Platform
// Customer trust score (purchase/payment reliability, dispute history,
// community reputation); vendor seller-trust score (delivery performance,
// product quality, satisfaction, cancellation/return rate, response time,
// verification level); AI continuously updates scores with explainability
// and auditability. Reuses Step 168 community reputation — same scoring
// discipline, different dimensions.
// ============================================================

export function trustLevel(score: number): 'LOW' | 'NEUTRAL' | 'GOOD' | 'EXCELLENT' {
  if (score >= 80) return 'EXCELLENT';
  if (score >= 60) return 'GOOD';
  if (score >= 40) return 'NEUTRAL';
  return 'LOW';
}

export function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function weightedTrustScore(factors: Array<{ weight: number; value: number }>): number {
  const totalWeight = factors.reduce((a, f) => a + Number(f.weight), 0);
  if (!totalWeight) return 50;
  const score = factors.reduce((a, f) => a + Number(f.weight) * Number(f.value), 0) / totalWeight;
  return clampScore(score);
}

export function factorImpact(delta: number, current: number): { impact: 'POSITIVE' | 'NEGATIVE' | 'NEUTRAL'; newScore: number } {
  const newScore = clampScore(current + delta);
  return { impact: delta > 0 ? 'POSITIVE' : delta < 0 ? 'NEGATIVE' : 'NEUTRAL', newScore };
}

export function disputePenalty(openDisputes: number, resolvedAgainst: number): number {
  return -(Math.min(30, openDisputes * 8) + Math.min(25, resolvedAgainst * 5));
}

export function deliveryFactor(onTimeRate: number, avgResponseHours: number): number {
  let score = 80;
  score += (onTimeRate - 90) * 1.5;
  score -= Math.max(0, avgResponseHours - 24) * 0.5;
  return clampScore(score);
}

export function explainScore(score: number, factors: Array<{ factor: string; score: number; weight: number }>): string[] {
  const lines = factors.map(f => `${f.factor}: ${f.score}/100 (weight ${f.weight})`);
  return [`Overall trust ${score}/100 (${trustLevel(score)})`, ...lines];
}

// ---- Prisma wrappers ----

export async function upsertTrustScore(entityType: string, entityId: number, score: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('trustReputation.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.trustScore.findUnique({ where: { entity_type_entity_id: { entity_type: entityType, entity_id: entityId } } });
  const data = { score: clampScore(score), level: trustLevel(score) };
  if (existing) return prisma.trustScore.update({ where: { id: existing.id }, data });
  return prisma.trustScore.create({ data: withTenantId({ entity_type: entityType, entity_id: entityId, ...data }) });
  });}

export async function listTrustScores(entityType?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.trustScore.findMany({ where: entityType ? { entity_type: entityType } : {}, orderBy: { score: 'desc' }, take: 100 }));
}

export async function addTrustFactor(trustScoreId: number, factor: string, weight: number, value: number, score: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('trustReputation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.trustFactor.create({ data: withTenantId({ trust_score_id: trustScoreId, factor, weight, value, score: clampScore(score) }) });
  });}

export async function recordAdjustment(entityType: string, entityId: number, delta: number, reason: string, source = 'ai', createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('trustReputation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.trustAdjustment.create({ data: withTenantId({ entity_type: entityType, entity_id: entityId, delta, reason, source, created_by: createdBy }) });
  });}

export async function logTrustAudit(entityType: string, entityId: number, beforeScore: number, afterScore: number, reason: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('trustReputation.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.trustAuditLog.create({ data: withTenantId({ entity_type: entityType, entity_id: entityId, before_score: beforeScore, after_score: afterScore, reason }) });
  });}
