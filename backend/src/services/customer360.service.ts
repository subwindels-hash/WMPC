import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 16 Step 145 — CRM & Customer 360 Platform (enhanced)
// Tracks purchase/browsing/wishlist/cart history, communication timeline, support tickets, refunds/returns, loyalty/rewards, LTV, churn risk, segments, campaign history, preferred channels, AI customer score.
// AI CRM: auto-segments, predicts churn, suggests campaigns/offers, identifies upsell, generates insights.
// ============================================================

// ------------------------------------------------------------------
// Module 46 (2026-08-12) — Customer Care / AI Workforce / Support
// Tickets read posture. getTimeline is the USER's OWN CRM timeline
// (record-derived tenant). getOrCreate360Profile stays get-or-CREATE.
// ------------------------------------------------------------------
export function customer360UserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'customer360.user',
    requestId: undefined,
  };
}

export async function resolveCustomer360UserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export function buildCustomerTimeline(events: Array<{ type: string; date: string; channel?: string; summary?: string }>): Array<{ type: string; date: string; channel?: string; summary?: string }> {
  return events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
}

export function calculateLTV(orders: Array<{ total: number; date: string }>, months = 12): number {
  if (orders.length === 0) return 0;
  const total = orders.reduce((sum, o) => sum + o.total, 0);
  const avgPerMonth = total / months;
  const projectedYear = avgPerMonth * 12;
  return Math.round(projectedYear * 100) / 100;
}

export function calculateChurnRisk(daysSinceLastOrder: number, avgDaysBetween: number, satisfaction: number): { risk: number; level: 'LOW' | 'MEDIUM' | 'HIGH'; factors: Record<string, number> } {
  const recencyScore = Math.min(100, (daysSinceLastOrder / Math.max(1, avgDaysBetween)) * 50);
  const satisfactionFactor = Math.max(0, 100 - satisfaction * 20);
  const risk = Math.min(100, Math.round(recencyScore * 0.6 + satisfactionFactor * 0.4));
  let level: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
  if (risk > 70) level = 'HIGH';
  else if (risk > 40) level = 'MEDIUM';
  return { risk, level, factors: { recency: Math.round(recencyScore), satisfaction: Math.round(satisfactionFactor) } };
}

export function autoSegmentRFM(recencyDays: number, frequency: number, monetary: number): { segment: string; score: number } {
  const r = recencyDays < 30 ? 5 : recencyDays < 90 ? 4 : recencyDays < 180 ? 3 : recencyDays < 365 ? 2 : 1;
  const f = frequency > 20 ? 5 : frequency > 10 ? 4 : frequency > 5 ? 3 : frequency > 2 ? 2 : 1;
  const m = monetary > 100000 ? 5 : monetary > 50000 ? 4 : monetary > 20000 ? 3 : monetary > 5000 ? 2 : 1;
  const score = r + f + m;
  let segment = 'At Risk';
  if (score >= 12) segment = 'Champions';
  else if (score >= 10) segment = 'Loyal';
  else if (score >= 8) segment = 'Potential';
  else if (score >= 5) segment = 'Needs Attention';
  return { segment, score };
}

export function aiCustomerScore(input: { ltv: number; churnRisk: number; satisfaction: number; loyaltyPoints: number; supportTickets: number }): number {
  const ltvScore = Math.min(30, (input.ltv / 100000) * 30);
  const churnPenalty = (100 - input.churnRisk) * 0.25;
  const satisfactionScore = (input.satisfaction / 5) * 20;
  const loyaltyScore = Math.min(15, input.loyaltyPoints / 100);
  const supportPenalty = Math.max(0, 10 - input.supportTickets * 2);
  return Math.round(Math.min(100, ltvScore + churnPenalty + satisfactionScore + loyaltyScore + supportPenalty));
}

export function suggestCampaign(churnLevel: string, segment: string, ltv: number): { campaignType: string; reason: string } {
  if (churnLevel === 'HIGH') return { campaignType: 'winback', reason: 'High churn risk — winback campaign with discount' };
  if (segment === 'At Risk') return { campaignType: 're-engagement', reason: 'At risk segment — personalized offers' };
  if (ltv > 50000) return { campaignType: 'vip', reason: 'High LTV — VIP exclusive offers' };
  if (segment === 'Champions') return { campaignType: 'referral', reason: 'Champion — referral program' };
  return { campaignType: 'nurture', reason: 'General nurture campaign' };
}

export function identifyUpsell(purchaseHistory: Array<{ category: string; total: number }>): { category: string; potential: number } | null {
  if (purchaseHistory.length === 0) return null;
  const byCategory = new Map<string, number>();
  for (const p of purchaseHistory) byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + p.total);
  const top = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  return { category: top[0], potential: Math.round(top[1] * 0.3) };
}

export async function getOrCreate360Profile(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customer360.service'), async (dbtx) => {
  const prisma = dbtx;

  let profile = await prisma.customer360Profile.findUnique({ where: { user_id: userId } });
  if (!profile) {
    profile = await prisma.customer360Profile.create({ data: withTenantId({ user_id: userId, purchase_history: [], browsing_history: [], wishlist: [], cart: {}, communication_timeline: [], support_tickets_count: 0, refunds_returns_count: 0, loyalty_points: 0, rewards: [], ltv: 0, churn_risk: 0, churn_level: 'LOW', segments: [], campaign_history: [], preferred_channels: ['email'], ai_customer_score: 0 }) });
  }
  return profile;
  });}

export async function recordInteraction(userId: number, interactionType: string, entityType?: string, entityId?: number, metadata?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customer360.service'), async (dbtx) => {
  const prisma = dbtx;

  const interaction = await prisma.customerInteraction.create({ data: withTenantId({ user_id: userId, interaction_type: interactionType, entity_type: entityType, entity_id: entityId, metadata: metadata as any }) });
  // Update 360 profile communication timeline
  const profile = await getOrCreate360Profile(userId);
  const timeline = (profile.communication_timeline as Array<Record<string, unknown>>) ?? [];
  timeline.push({ type: interactionType, date: new Date().toISOString(), entity_type: entityType, entity_id: entityId, metadata });
  await prisma.customer360Profile.update({ where: { user_id: userId }, data: { communication_timeline: timeline.slice(-100) as any } });
  return interaction;
  });}

export async function getTimeline(userId: number, limit = 50) {
  // Module 46 — the user's OWN CRM timeline under the user's OWN tenant.
  return withTenantContext(customer360UserContext(await resolveCustomer360UserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  return prisma.customerInteraction.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: limit });
  });
}

export async function createSupportTicket(userId: number, subject: string, description: string, priority = 'MEDIUM') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customer360.service'), async (dbtx) => {
  const prisma = dbtx;

  const ticket = await prisma.supportTicket.create({ data: withTenantId({ user_id: userId, subject, description, priority, status: 'OPEN' }) });
  await prisma.customer360Profile.update({ where: { user_id: userId }, data: { support_tickets_count: { increment: 1 } } }).catch(() => {});
  return ticket;
  });}

export async function updateChurnPrediction(userId: number, daysSinceLastOrder: number, avgDaysBetween: number, satisfaction: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('customer360.service'), async (dbtx) => {
  const prisma = dbtx;

  const churn = calculateChurnRisk(daysSinceLastOrder, avgDaysBetween, satisfaction);
  return prisma.customerChurnPrediction.upsert({
    where: { user_id: userId },
    create: { user_id: userId, churn_risk: churn.risk, churn_level: churn.level, factors: churn.factors as any, predicted_churn_date: new Date(Date.now() + churn.risk * 24 * 60 * 60 * 1000) },
    update: { churn_risk: churn.risk, churn_level: churn.level, factors: churn.factors as any },
  });
  });}
