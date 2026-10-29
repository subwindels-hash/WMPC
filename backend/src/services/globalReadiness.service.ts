import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 24 Part XX Batch 2 — Global Readiness Center
// Cross-cutting completion of Steps 261–270: combines the ten
// Part XX dimension scores (data mesh, reliability, accessibility,
// i18n, ESG, decision mgmt, documentation, certification, maturity,
// governance) into one global readiness score + multi-country
// coverage, and gates production readiness on the weakest links.
// ============================================================

export const READINESS_DIMENSIONS = ['data_mesh','reliability','accessibility','i18n','esg','decision_mgmt','documentation','certification','maturity','governance'] as const;

export function globalReadinessScore(scores: Record<string, number>): { overall: number; status: 'READY' | 'PARTIAL' | 'NOT_READY'; weakest: string | null; strongest: string | null } {
  const vals = Object.values(scores).filter(v => typeof v === 'number');
  if (!vals.length) return { overall: 0, status: 'NOT_READY', weakest: null, strongest: null };
  const overall = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 100) / 100;
  const entries = Object.entries(scores) as Array<[string, number]>;
  const weakest = entries.sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  const strongest = entries.sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { overall, status: overall >= 90 ? 'READY' : overall >= 70 ? 'PARTIAL' : 'NOT_READY', weakest, strongest };
}

export function globalCoverage(total: number, supported: number): { pct: number; supported: number; missing: number } {
  return { pct: total ? Math.round((supported / total) * 100) : 100, supported, missing: Math.max(0, total - supported) };
}

export function crossCuttingGap(required: string[], present: string[]): { complete: boolean; missing: string[]; pct: number } {
  const missing = required.filter(r => !present.includes(r));
  return { complete: missing.length === 0, missing, pct: required.length ? Math.round(((required.length - missing.length) / required.length) * 100) : 100 };
}

export function certificationReadiness(certs: Array<{ status: string }>): { certified: number; pending: number; pct: number; ready: boolean } {
  const certified = certs.filter(c => c.status === 'CERTIFIED').length;
  const pct = certs.length ? Math.round((certified / certs.length) * 100) : 0;
  return { certified, pending: certs.length - certified, pct, ready: certs.length > 0 && certified === certs.length };
}

export function weakestLinkGate(scores: Record<string, number>, minPerDimension = 70): { pass: boolean; failing: string[] } {
  const failing = Object.entries(scores).filter(([, v]) => v < minPerDimension).map(([d]) => d);
  return { pass: failing.length === 0, failing };
}

// ---- Prisma wrappers ----

export async function upsertReadinessScore(period: string, scores: Record<string, number>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('globalReadiness.service'), async (dbtx) => {
  const prisma = dbtx;

  const { overall, status } = globalReadinessScore(scores);
  const existing = await prisma.globalReadinessScore.findUnique({ where: { period } });
  if (existing) return prisma.globalReadinessScore.update({ where: { id: existing.id }, data: { dimension_scores: scores as Prisma.InputJsonValue, overall, status, computed_at: new Date() } });
  return prisma.globalReadinessScore.create({ data: withTenantId({ period, dimension_scores: scores as Prisma.InputJsonValue, overall, status }) });
  });}

export async function listReadinessScores() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.globalReadinessScore.findMany({ orderBy: { period: 'desc' }, take: 50 }));
}
