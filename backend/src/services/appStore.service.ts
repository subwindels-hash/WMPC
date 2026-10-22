import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { appendWalletInvalidation } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 39 (2026-08-12) — App Store / Theme Studio read posture.
// listApps is a PUBLIC marketplace catalog (any tenant's verified
// extension must show on GET /app-store/apps). Post-FORCE an
// unscoped base read returns zero rows and the app store empties.
// ------------------------------------------------------------------
export function appStorePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'appStore.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 17 Step 154 — Marketplace App Store & Extension Platform
// App types, SDKs, lifecycle, marketplace, billing via Step 157
// ============================================================

export const APP_TYPES = ['marketplace','payment','shipping','erp','crm','marketing','ai','analytics','security','tax','identity','vendor','customer','mobile','internal'] as const;
export const APP_LIFECYCLE = ['registration','verification','security_review','digital_signing','versioning','auto_update','rollback','compatibility_validation','permissions','usage_analytics','billing'] as const;

export function validateAppType(type: string): boolean {
  return (APP_TYPES as readonly string[]).includes(type);
}

export function calculateAppRating(reviews: Array<{ rating: number }>): number {
  if (reviews.length===0) return 0;
  const sum = reviews.reduce((a,b)=>a+b.rating,0);
  return Math.round((sum/reviews.length)*100)/100;
}

export function featureApp(rating: number, installCount: number): boolean {
  return rating >= 4.5 && installCount >= 100;
}

export function aiRecommendApp(userApps: string[], appType: string): number {
  // Simple: if user has similar app types, lower score, else higher for discovery
  const similarCount = userApps.filter(t=>t===appType).length;
  return Math.max(10, 90 - similarCount*20);
}

export function verifyApp(checks: { security: boolean; compatibility: boolean; permissions: boolean }): { verified: boolean; reasons: string[] } {
  const reasons:string[]=[];
  if(!checks.security) reasons.push('Security review failed');
  if(!checks.compatibility) reasons.push('Compatibility failed');
  if(!checks.permissions) reasons.push('Permissions invalid');
  return { verified: reasons.length===0, reasons };
}

export function versionApp(current: string, bump: 'major'|'minor'|'patch'='patch'): string {
  const parts=current.split('.').map(Number);
  if(bump==='major') return `${parts[0]+1}.0.0`;
  if(bump==='minor') return `${parts[0]}.${parts[1]+1}.0`;
  return `${parts[0]}.${parts[1]}.${(parts[2]??0)+1}`;
}

export async function createApp(input: { name: string; slug: string; appType?: string; developer: string; description?: string; permissions?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStore.service'), async (dbtx) => {
  const prisma = dbtx;

  if (input.appType && !validateAppType(input.appType)) throw createError(400,'INVALID_TYPE',`App type must be ${APP_TYPES.join(', ')}`);
  const existing = await prisma.appStoreApp.findUnique({ where: { slug: input.slug } });
  if (existing) throw createError(409,'EXISTS','Slug exists');
  return prisma.appStoreApp.create({ data: withTenantId({ name: input.name, slug: input.slug, app_type: input.appType ?? 'marketplace', developer: input.developer, description: input.description, permissions: input.permissions??[] }) });
  });}

export async function listApps(appType?: string, verifiedOnly=false) {
  // Module 39 — public app-store catalog (any tenant's verified app must show).
  return withTenantContext(appStorePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.appStoreApp.findMany({ where: { ...(appType?{app_type:appType}:{}), ...(verifiedOnly?{is_verified:true}:{}) , is_active:true }, orderBy:{ rating:'desc' }, take:50 });
  });
}

export async function createVersion(appId: number, version: string, changelog?: string, fileUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStore.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.appStoreVersion.create({ data: withTenantId({ app_id: appId, version, changelog, file_url: fileUrl, is_active:true }) });
  });}

export function computeAppInstallBilling(price: number, walletBalance: number): { requiresPayment: boolean; sufficient: boolean; remainingBalance: number } {
  const cleanPrice = Math.max(0, Math.round(price * 100) / 100);
  if (cleanPrice === 0) return { requiresPayment: false, sufficient: true, remainingBalance: walletBalance };
  const sufficient = walletBalance >= cleanPrice;
  return {
    requiresPayment: true,
    sufficient,
    remainingBalance: sufficient ? Math.round((walletBalance - cleanPrice) * 100) / 100 : walletBalance,
  };
}

export async function installApp(appId: number, userId: number, tenantId?: number, config?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStore.service'), async (dbtx) => {
  const prisma = dbtx;

  const paidPrice = Number((config as Record<string, unknown> | undefined)?.price ?? 0);
  if (paidPrice > 0) {
    const wallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
    if (wallet) {
      const balanceBefore = Number(wallet.balance);
      const billing = computeAppInstallBilling(paidPrice, balanceBefore);
      if (!billing.sufficient) throw createError(400, 'INSUFFICIENT_BALANCE', 'Insufficient wallet balance for paid app installation');
      await prisma.wallet.update({ where: { id: wallet.id }, data: { balance: { decrement: paidPrice } } });
      await prisma.walletLedger.create({
        data: withTenantId({
          wallet_id: wallet.id,
          type: 'DEBIT',
          category: 'PURCHASE',
          amount: paidPrice,
          balance_before: balanceBefore,
          balance_after: billing.remainingBalance,
          reference: `APP-INSTALL-${appId}-${userId}-${Date.now()}`,
          description: `App Store installation #${appId}`,
          status: 'COMPLETED',
        }),
      });
      await appendWalletInvalidation(prisma, wallet.id);
    }
  }
  await prisma.appStoreApp.update({ where: { id: appId }, data: { install_count: { increment: 1 } } }).catch(() => undefined);
  return prisma.appInstallation.create({ data: withTenantId({ app_id: appId, user_id: userId, tenant_id: tenantId, installed_by: userId, status:'INSTALLED', config: config as any }) });
  });}

export async function addReview(appId: number, userId: number, rating: number, review?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('appStore.service'), async (dbtx) => {
  const prisma = dbtx;

  if (rating<1||rating>5) throw createError(400,'INVALID_RATING','Rating 1-5');
  const rev = await prisma.appReview.create({ data: withTenantId({ app_id: appId, user_id: userId, rating, review }) });
  const allReviews = await prisma.appReview.findMany({ where:{app_id:appId} });
  const avg = calculateAppRating(allReviews as any);
  await prisma.appStoreApp.update({ where:{id:appId}, data:{ rating: avg, install_count:{ increment:0 } } });
  return rev;
  });}
