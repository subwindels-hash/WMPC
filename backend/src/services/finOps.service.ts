import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 19 Step 176 — FinOps & Cost Intelligence Platform
// Cloud/AI-model/storage/API/database/network cost analysis, marketplace
// revenue, vendor profitability, CAC, ROI dashboards, cost forecasting,
// budget alerts. Reuses Wallet/Ledger double-entry + BI (Step 138) +
// Observability metrics (Step 148) — no second cost stack.
// ============================================================

export const COST_CATEGORIES = ['cloud','ai_model','storage','api','database','network','infra','support'] as const;

export function categoryTotals(items: Array<{ category: string; amount: number }>): Array<{ category: string; total: number }> {
  const map = new Map<string, number>();
  for (const i of items) map.set(i.category, (map.get(i.category) ?? 0) + Number(i.amount));
  return [...map.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total);
}

export function costForecast(history: number[], method: 'avg' | 'linear' = 'avg'): { forecast: number; confidence: number } {
  if (history.length === 0) return { forecast: 0, confidence: 50 };
  if (method === 'avg') {
    const forecast = history.reduce((a, b) => a + b, 0) / history.length;
    const variance = history.reduce((a, b) => a + Math.pow(b - forecast, 2), 0) / history.length;
    const confidence = Math.max(50, Math.round(100 - Math.sqrt(variance) / (forecast || 1) * 100));
    return { forecast: Math.round(forecast * 100) / 100, confidence };
  }
  const n = history.length;
  const xMean = (n - 1) / 2;
  const yMean = history.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (i - xMean) * (history[i] - yMean); den += Math.pow(i - xMean, 2); }
  const slope = den ? num / den : 0;
  const forecast = yMean + slope * (n - xMean);
  return { forecast: Math.round(Math.max(0, forecast) * 100) / 100, confidence: n >= 4 ? 85 : 65 };
}

export function budgetStatus(budgetAmount: number, spentAmount: number, thresholdPct = 80): { spentPct: number; remaining: number; alerted: boolean; overBudget: boolean } {
  const spentPct = budgetAmount ? Math.round((spentAmount / budgetAmount) * 100) : 0;
  return {
    spentPct,
    remaining: Math.round((budgetAmount - spentAmount) * 100) / 100,
    alerted: spentPct >= thresholdPct,
    overBudget: spentAmount > budgetAmount,
  };
}

export function cac(customerAcquisitionCost: number, newCustomers: number): number {
  return newCustomers ? Math.round((customerAcquisitionCost / newCustomers) * 100) / 100 : 0;
}

export function roi(investment: number, returnValue: number): number {
  return investment ? Math.round(((returnValue - investment) / investment) * 1000) / 10 : 0;
}

export function vendorProfitability(revenue: number, costOfGoods: number, opsCost: number): { margin: number; profit: number } {
  const profit = revenue - costOfGoods - opsCost;
  return { margin: revenue ? Math.round((profit / revenue) * 1000) / 10 : 0, profit: Math.round(profit * 100) / 100 };
}

// ---- Prisma wrappers ----

export async function recordCost(category: string, service: string, amount: number, period: string, currency = 'USD') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('finOps.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!COST_CATEGORIES.includes(category as any)) throw createError(400, 'INVALID_CATEGORY', `category must be one of ${COST_CATEGORIES.join(', ')}`);
  return prisma.costItem.create({ data: withTenantId({ category, service, amount, currency, period }) });
  });}

export async function listCosts(period?: string, category?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.costItem.findMany({ where: { ...(period ? { period } : {}), ...(category ? { category } : {}) }, orderBy: { created_at: 'desc' }, take: 100 }));
}

export async function upsertForecast(category: string, period: string, predictedCost: number, confidence = 75) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('finOps.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.costForecast.upsert({ where: { category_period: { category, period } }, create: { category, period, predicted_cost: predictedCost, confidence }, update: { predicted_cost: predictedCost, confidence } });
  });}

export async function upsertBudgetAlert(category: string, budgetAmount: number, spentAmount: number, thresholdPct = 80) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('finOps.service'), async (dbtx) => {
  const prisma = dbtx;

  const st = budgetStatus(budgetAmount, spentAmount, thresholdPct);
  const existing = await prisma.budgetAlert.findFirst({ where: { category } });
  if (existing) {
    return prisma.budgetAlert.update({ where: { id: existing.id }, data: { budget_amount: budgetAmount, spent_amount: spentAmount, threshold_pct: thresholdPct, triggered: st.alerted } });
  }
  return prisma.budgetAlert.create({ data: withTenantId({ category, budget_amount: budgetAmount, spent_amount: spentAmount, threshold_pct: thresholdPct, triggered: st.alerted }) });
  });}
