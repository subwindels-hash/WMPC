import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 32 (2026-08-12) — Blog / CMS / Page Builder read posture.
// GET /cms/landing-pages and GET /cms/faq are PUBLIC (no auth).
// Landing pages + published FAQ items are a marketplace CMS surface —
// post-FORCE an unscoped read empties the help/FAQ and landing catalog.
// ------------------------------------------------------------------
export function cmsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'cms.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 15 Step 142 — Enterprise CMS & Experience Builder
// No-code drag-drop builder for landing pages, blog, help center, FAQ, knowledge base, dynamic content, forms/popups/banners, email template builder, content scheduling, personalization, A/B testing.
// Reuses Page/PageBlock/BlogPost/DynamicForm/EmailTemplate.
// ============================================================

export function calculateAbTestWinner(variants: Array<{ name: string; conversions: number; views: number }>): { winner: string; conversionRates: Array<{ name: string; rate: number }> } {
  const rates = variants.map(v => ({ name: v.name, rate: v.views ? (v.conversions / v.views) * 100 : 0 }));
  const winner = rates.sort((a, b) => b.rate - a.rate)[0];
  return { winner: winner?.name ?? variants[0]?.name, conversionRates: rates };
}

export function personalizationScore(userSegments: string[], targetSegments: string[]): number {
  if (targetSegments.length === 0) return 100;
  const matched = targetSegments.filter(s => userSegments.includes(s)).length;
  return Math.round((matched / targetSegments.length) * 100);
}

export async function createLandingPage(input: { slug: string; title: string; blocks?: Array<Record<string, unknown>>; template?: string; seo?: Record<string, unknown>; abTestId?: number; createdBy?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cms.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.landingPage.findUnique({ where: { slug: input.slug } });
  if (existing) throw createError(409, 'EXISTS', 'Slug already exists');
  return prisma.landingPage.create({
    data: withTenantId({
      slug: input.slug,
      title: input.title,
      blocks: (input.blocks ?? []) as any,
      template: input.template ?? 'DEFAULT',
      seo: input.seo as any,
      ab_test_id: input.abTestId,
      created_by: input.createdBy,
      status: 'DRAFT',
    }),
  });
  });}

export async function listLandingPages(status?: string) {
  // Module 32 — public landing-page catalog spans the mall.
  return withTenantContext(cmsPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.landingPage.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' } });
  });
}

export async function publishLandingPage(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cms.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.landingPage.update({ where: { id }, data: { status: 'PUBLISHED' } });
  }).then(async (lp) => {
    if (lp?.id) await notifyWebsiteContentChanged({ entityType: 'LANDING_PAGE', entityId: lp.id, action: 'UPSERT', tenantId: lp.tenant_id ?? null });
    return lp;
  });}

export async function createHelpArticle(input: { slug: string; title: string; body: string; category?: string; order?: number; isPublished?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cms.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.helpArticle.create({ data: withTenantId({ slug: input.slug, title: input.title, body: input.body, category: input.category, order: input.order ?? 0, is_published: Boolean(input.isPublished) }) });
  }).then(async (art) => {
    if (art?.id) await notifyWebsiteContentChanged({ entityType: 'HELP_ARTICLE', entityId: art.id, action: 'UPSERT', tenantId: art.tenant_id ?? null });
    return art;
  });}

export async function publishHelpArticle(id: number, isPublished = true) {
  return withFreshTenantContext(cmsPlatformContext(), async (dbtx) => {
    return dbtx.helpArticle.update({ where: { id }, data: { is_published: isPublished } });
  }).then(async (art) => {
    if (art?.id) {
      await notifyWebsiteContentChanged({
        entityType: 'HELP_ARTICLE',
        entityId: art.id,
        action: isPublished ? 'UPSERT' : 'UNPUBLISH',
        tenantId: art.tenant_id ?? null,
      });
    }
    return art;
  });
}

export async function createFaq(input: { question: string; answer: string; category?: string; order?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cms.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.faqItem.create({ data: withTenantId({ question: input.question, answer: input.answer, category: input.category, order: input.order ?? 0, is_published: true }) });
  }).then(async (faq) => {
    if (faq?.id) await notifyWebsiteContentChanged({ entityType: 'FAQ_ITEM', entityId: faq.id, action: 'UPSERT', tenantId: faq.tenant_id ?? null });
    return faq;
  });}

export async function listFaq(category?: string) {
  // Module 32 — public FAQ listing spans the mall.
  return withTenantContext(cmsPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.faqItem.findMany({ where: { is_published: true, ...(category ? { category } : {}) }, orderBy: { order: 'asc' } });
  });
}

export async function createAbTest(input: { name: string; pageId?: number; variants: Array<{ name: string; blocks?: unknown; weight: number }>; trafficSplit?: Record<string, number> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cms.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.abTest.create({
    data: withTenantId({
      name: input.name,
      page_id: input.pageId,
      variants: input.variants as any,
      traffic_split: input.trafficSplit as any,
      status: 'DRAFT',
    }),
  });
  });}

export async function runAbTestWinnerCalc(abTestId: number, results: Array<{ name: string; conversions: number; views: number }>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('cms.service'), async (dbtx) => {
  const prisma = dbtx;

  const calc = calculateAbTestWinner(results);
  return prisma.abTest.update({ where: { id: abTestId }, data: { winner_variant: calc.winner, status: 'COMPLETED' } });
  });}
