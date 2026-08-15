import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 Step 129 — Product SEO (auto-generated)
// SEO title/description/slug/canonical, OG/Twitter cards, Product/Review/FAQ schema, rich snippets, AI keyword suggestions
// Pure helper autoSeoFromProduct is unit-tested.
// ============================================================

export interface SeoInput {
  name: string;
  description?: string;
  categoryName?: string;
  brandName?: string;
  tags?: string[];
}

export function autoSeoFromProduct(input: SeoInput): {
  seo_title: string;
  seo_description: string;
  slug: string;
  meta_keywords: string[];
  og_title: string;
  og_description: string;
  structured_data: Record<string, unknown>;
} {
  const title = `${input.name} | ${input.brandName ? `${input.brandName} | ` : ''}WMPC Marketplace`.slice(0, 60);
  const description = (input.description || `Buy ${input.name} on the WMPC Marketplace${input.categoryName ? ` in ${input.categoryName}` : ''}.`).slice(0, 160);
  const slug = input.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
  const keywords = [
    ...(input.tags ?? []),
    input.name,
    input.brandName ?? '',
    input.categoryName ?? '',
    'WMPC', 'marketplace', 'Nigeria',
  ].filter(Boolean).map(s => s.toLowerCase()).slice(0, 10);

  const structured_data = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: input.name,
    description,
    brand: input.brandName ? { '@type': 'Brand', name: input.brandName } : undefined,
    category: input.categoryName,
  };

  return {
    seo_title: title,
    seo_description: description,
    slug,
    meta_keywords: keywords,
    og_title: title,
    og_description: description,
    structured_data,
  };
}

export function computeSeoScore(input: { title?: string; description?: string; keywords?: string[]; images?: number }): number {
  let score = 0;
  if (input.title && input.title.length >= 30) score += 25;
  if (input.title && input.title.length >= 50) score += 10;
  if (input.description && input.description.length >= 100) score += 25;
  if (input.keywords && input.keywords.length >= 3) score += 20;
  if (input.images && input.images > 0) score += 20;
  return Math.min(100, score);
}

export async function getOrCreateSeo(productId: number, vendorId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productSeo.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId }, include: { category: true, brand: true } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  let seo = await prisma.productSeo.findUnique({ where: { product_id: productId } });
  if (!seo) {
    const auto = autoSeoFromProduct({
      name: product.name,
      description: product.description ?? undefined,
      categoryName: product.category?.name,
      brandName: product.brand?.name,
      tags: product.tags as string[],
    });
    seo = await prisma.productSeo.create({
    data: withTenantId({
        product_id: productId,
        seo_title: auto.seo_title,
        seo_description: auto.seo_description,
        slug: auto.slug,
        meta_keywords: auto.meta_keywords,
        og_title: auto.og_title,
        og_description: auto.og_description,
        structured_data: auto.structured_data as any,
        seo_score: computeSeoScore({ title: auto.seo_title, description: auto.seo_description, keywords: auto.meta_keywords, images: 1 }),
      }),
    });
  }
  return seo;
  });}

export async function updateSeo(vendorId: number, productId: number, input: { seoTitle?: string; seoDescription?: string; metaKeywords?: string[]; canonicalUrl?: string; ogImage?: string }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productSeo.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const existing = await prisma.productSeo.findUnique({ where: { product_id: productId } });
  if (!existing) return getOrCreateSeo(productId, vendorId);
  const score = computeSeoScore({ title: input.seoTitle ?? existing.seo_title ?? undefined, description: input.seoDescription ?? existing.seo_description ?? undefined, keywords: input.metaKeywords ?? existing.meta_keywords, images: 1 });
  return prisma.productSeo.update({
    where: { product_id: productId },
    data: {
      seo_title: input.seoTitle ?? existing.seo_title,
      seo_description: input.seoDescription ?? existing.seo_description,
      meta_keywords: input.metaKeywords ?? existing.meta_keywords,
      canonical_url: input.canonicalUrl ?? existing.canonical_url,
      og_image: input.ogImage ?? existing.og_image,
      seo_score: score,
    },
  });
  });}
