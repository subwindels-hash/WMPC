import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { CACHE_NAMESPACE, cacheDelete, cacheKeys } from './cache.service.js';

/** Drop every cached reference row for a tenant after a mutation commits. */
function invalidateTenantCache(tenantId: number, slug: string): void {
  onPostCommit(() => {
    void cacheDelete(
      cacheKeys.tenant(tenantId),
      `${CACHE_NAMESPACE}:tenant-slug:${slug.trim().toLowerCase()}:v1`,
    ).catch(() => undefined);
  });
}

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 17 Step 157 — SaaS & Tenant Management Platform
// ============================================================

export const TENANT_PLANS = ['FREE','STARTER','PROFESSIONAL','ENTERPRISE','GOVERNMENT','CUSTOM'] as const;
export const BILLING_METRICS = ['api_calls','storage_gb','ai_tokens','users','seats'] as const;

export function tenantPlanLimits(plan: string): { maxUsers:number; maxStorageGb:number; maxApiCalls:number; maxAiTokens:number } {
  switch(plan) {
    case 'FREE': return { maxUsers:3, maxStorageGb:5, maxApiCalls:1000, maxAiTokens:10000 };
    case 'STARTER': return { maxUsers:10, maxStorageGb:50, maxApiCalls:10000, maxAiTokens:100000 };
    case 'PROFESSIONAL': return { maxUsers:50, maxStorageGb:500, maxApiCalls:100000, maxAiTokens:1000000 };
    case 'ENTERPRISE': return { maxUsers:500, maxStorageGb:5000, maxApiCalls:1000000, maxAiTokens:10000000 };
    case 'GOVERNMENT': return { maxUsers:1000, maxStorageGb:10000, maxApiCalls:5000000, maxAiTokens:50000000 };
    default: return { maxUsers:5, maxStorageGb:10, maxApiCalls:2000, maxAiTokens:20000 };
  }
}

export function calculateTenantUsage(usages: Array<{ metric:string; quantity:number }>): { totalApiCalls:number; totalStorage:number; totalAiTokens:number; totalUsers:number } {
  let totalApiCalls=0, totalStorage=0, totalAiTokens=0, totalUsers=0;
  for (const u of usages) {
    if (u.metric==='api_calls') totalApiCalls+=u.quantity;
    if (u.metric==='storage_gb') totalStorage+=u.quantity;
    if (u.metric==='ai_tokens') totalAiTokens+=u.quantity;
    if (u.metric==='users' || u.metric==='seats') totalUsers+=u.quantity;
  }
  return { totalApiCalls, totalStorage, totalAiTokens, totalUsers };
}

export function calculateTenantBilling(plan: string, usage: { totalApiCalls:number; totalStorage:number; totalAiTokens:number; totalUsers:number }, basePrice: number): { amount:number; breakdown:Record<string,number> } {
  const limits=tenantPlanLimits(plan);
  let overage=0;
  const breakdown:Record<string,number>={ base: basePrice };
  if (usage.totalUsers>limits.maxUsers) { overage+=(usage.totalUsers-limits.maxUsers)*5; breakdown.users_overage=(usage.totalUsers-limits.maxUsers)*5; }
  if (usage.totalStorage>limits.maxStorageGb) { overage+=(usage.totalStorage-limits.maxStorageGb)*0.5; breakdown.storage_overage=(usage.totalStorage-limits.maxStorageGb)*0.5; }
  if (usage.totalApiCalls>limits.maxApiCalls) { overage+=(usage.totalApiCalls-limits.maxApiCalls)*0.001; breakdown.api_overage=(usage.totalApiCalls-limits.maxApiCalls)*0.001; }
  if (usage.totalAiTokens>limits.maxAiTokens) { overage+=(usage.totalAiTokens-limits.maxAiTokens)*0.0001; breakdown.ai_overage=(usage.totalAiTokens-limits.maxAiTokens)*0.0001; }
  return { amount: Math.round((basePrice+overage)*100)/100, breakdown };
}

export async function provisionTenant(input: { name:string; slug:string; domain?:string; plan?:string; settings?:Record<string,unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('saasTenant.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.tenant.findFirst({ where:{ OR:[{ slug:input.slug }, { name:input.name }, ...(input.domain?[{ domain:input.domain }]:[])] } });
  if (existing) throw createError(409,'EXISTS','Tenant exists');
  const created = await prisma.tenant.create({ data: { name:input.name, slug:input.slug, domain:input.domain, plan:input.plan??'STARTER', status:'ACTIVE', settings: input.settings as any ?? {} } });
  invalidateTenantCache(created.id, created.slug);
  return created;
  });}

export async function listTenants(status?:string) {
  return prisma.tenant.findMany({ where: status?{ status }: {}, orderBy:{ name:'asc' } });
}

/** Update a tenant's plan (canonical — the /ecosystem alias delegates here). */
export async function updateTenantPlan(tenantId:number, plan:string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('saasTenant.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!(TENANT_PLANS as readonly string[]).includes(plan)) throw createError(400,'INVALID_PLAN',`Plan must be ${TENANT_PLANS.join(', ')}`);
  const updated = await prisma.tenant.update({ where:{ id:tenantId }, data:{ plan } });
  invalidateTenantCache(updated.id, updated.slug);
  return updated;
  });}

export async function createSubscription(tenantId:number, plan:string, billingCycle='MONTHLY') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('saasTenant.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.tenantSubscription.create({ data: withTenantId({ tenant_id:tenantId, plan, status:'ACTIVE', billing_cycle:billingCycle, current_period_start:new Date(), current_period_end: new Date(Date.now()+30*24*60*60*1000), auto_renew:true }) });
  });}

export async function recordUsage(tenantId:number, metric:string, quantity:number, period?:string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('saasTenant.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!(BILLING_METRICS as readonly string[]).includes(metric)) throw createError(400,'INVALID_METRIC',`Metric must be ${BILLING_METRICS.join(', ')}`);
  return prisma.tenantUsage.create({ data: withTenantId({ tenant_id:tenantId, metric, quantity, period: period??new Date().toISOString().slice(0,7) }) });
  });}

export async function createBilling(tenantId:number, amount:number, currency='NGN', billingPeriod?:string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('saasTenant.service'), async (dbtx) => {
  const prisma = dbtx;

  const invoiceNumber=`INV-${tenantId}-${Date.now().toString(36).toUpperCase()}`;
  return prisma.tenantBilling.create({ data: withTenantId({ tenant_id:tenantId, invoice_number:invoiceNumber, amount, currency: currency as any, status:'PENDING', billing_period:billingPeriod }) });
  });}
