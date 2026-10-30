import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Session 8 — Page builder (Step 93). Drag-drop blocks with real-time preview.
// Precursor to the Step 142 Enterprise CMS & Experience Builder.

// ------------------------------------------------------------------
// Module 32 (2026-08-12) — Blog / CMS / Page Builder read posture.
// GET /pages and GET /pages/:slug are PUBLIC (no auth). Pages + blocks
// are a marketplace CMS surface — post-FORCE an unscoped read empties
// every published page. By-slug lookup uses the slug as the credential.
// ------------------------------------------------------------------
export function pageBuilderPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'pageBuilder.public',
    requestId: undefined,
  };
}

export const BLOCK_TYPES = ['HERO', 'PRODUCT_GRID', 'CTA', 'TEXT', 'IMAGE', 'VIDEO', 'TESTIMONIAL', 'FAQ'] as const;

function slugify(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
}

export async function listPages(opts: { publishedOnly?: boolean } = {}) {
  // Module 32 — public page listing spans the mall.
  return withTenantContext(pageBuilderPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.page.findMany({
      where: opts.publishedOnly ? { status: 'PUBLISHED' } : {},
      orderBy: { updated_at: 'desc' },
      include: { blocks: { orderBy: { position: 'asc' } } },
    });
  });
}

export async function getPage(slug: string, includeDraft = false) {
  // Module 32 — by-slug public page (slug is the credential).
  return withTenantContext(pageBuilderPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const page = await prisma.page.findUnique({ where: { slug }, include: { blocks: { orderBy: { position: 'asc' } } } });
    if (!page) throw createError(404, 'NOT_FOUND', 'Page not found');
    if (!includeDraft && page.status !== 'PUBLISHED') throw createError(404, 'NOT_FOUND', 'Page not found');
    return page;
  });
}

export async function createPage(authorId: number, input: { title: string; slug?: string; template?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('pageBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  const slug = input.slug?.trim() ? slugify(input.slug) : `${slugify(input.title) || 'page'}-${Date.now().toString(36)}`;
  return prisma.page.create({ data: withTenantId({ title: input.title, slug, template: input.template ?? 'DEFAULT', created_by: authorId }) });
  });}

export async function setBlocks(pageId: number, blocks: Array<{ type: string; config: Record<string, unknown>; position: number }>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('pageBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  for (const b of blocks) {
    if (!(BLOCK_TYPES as readonly string[]).includes(b.type)) {
      throw createError(400, 'INVALID_BLOCK_TYPE', `Unknown block type: ${b.type}`);
    }
  }
  // Sequential on the tenant-scoped tx (was array-form $transaction).
  await prisma.pageBlock.deleteMany({ where: { page_id: pageId } });
  // page_blocks carries a tenant_isolation RLS policy whose WITH CHECK
  // compares tenant_id against the GUC set by withTenantContext — rows must
  // be stamped with withTenantId() (like createPage does) or the insert is
  // rejected and every "Save blocks" call from the page builder 500s.
  await prisma.pageBlock.createMany({ data: blocks.map((b) => withTenantId({ page_id: pageId, type: b.type as never, config: b.config as Prisma.InputJsonValue, position: b.position })) });
  return prisma.page.findUnique({ where: { id: pageId }, include: { blocks: { orderBy: { position: 'asc' } } } });
  }).then(async (updated) => {
    if (updated?.id) await notifyWebsiteContentChanged({ entityType: 'WEBSITE_PAGE', entityId: updated.id, action: updated.status === 'PUBLISHED' ? 'UPSERT' : 'UNPUBLISH', tenantId: updated.tenant_id ?? null });
    return updated;
  });}

export async function publishPage(pageId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('pageBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.page.update({ where: { id: pageId }, data: { status: 'PUBLISHED' } });
  }).then(async (published) => {
    if (published?.id) await notifyWebsiteContentChanged({ entityType: 'WEBSITE_PAGE', entityId: published.id, action: 'UPSERT', tenantId: published.tenant_id ?? null });
    return published;
  });}
