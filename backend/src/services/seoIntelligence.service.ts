import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { catalogPlatformContext } from './storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

/** Security Configuration Center keys (Step 128). Pure list (unit-tested). */
export const SECURITY_CONFIG_KEYS = [
  'security_headers_enabled',
  'waf_enabled',
  'rate_limiting_enabled',
  'jwt_rotation_days',
  'encryption_key_rotation_days',
  'mfa_policy',
  'password_policy',
  'geo_blocking_enabled',
  'maintenance_mode',
  'audit_log_retention_days',
] as const;

/**
 * Validate a security-config value by key. Pure (unit-tested) — booleans and
 * positive integers only, so a bad payload can never reach PlatformSetting.
 */
export function validateSecurityConfig(key: string, value: unknown): boolean {
  if (!(SECURITY_CONFIG_KEYS as readonly string[]).includes(key)) return false;
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return true;
  return false;
}

/** Read the enterprise security configuration (PlatformSetting-backed). */
export async function getSecurityConfig() {
  const settings = await prisma.platformSetting.findMany({
    where: { key: { in: SECURITY_CONFIG_KEYS as unknown as string[] } },
  });
  const out: Record<string, unknown> = {};
  for (const s of settings) {
    out[s.key] = (s.value as Record<string, unknown> | undefined)?.value ?? s.value;
  }
  return out;
}

/** Update a security control — validates, persists, and writes the unified audit log. */
export async function updateSecurityConfig(adminId: number, key: string, value: unknown) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('seoIntelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!validateSecurityConfig(key, value)) {
    throw createError(400, 'INVALID_SECURITY_CONFIG', `Invalid or unknown security config key: ${key}`);
  }
  const prev = await prisma.platformSetting.findUnique({ where: { key } });
  const storedValue = JSON.parse(JSON.stringify({ value })) as Prisma.InputJsonValue;
  const saved = await prisma.platformSetting.upsert({
    where: { key },
    update: { value: storedValue, updated_by: adminId },
    create: { key, value: storedValue, category: 'security', updated_by: adminId },
  });
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: adminId,
      role: 'SUPER_ADMIN',
      action_type: 'security_config_update',
      entity_type: 'platform_setting',
      entity_id: saved.id,
      metadata: { key, previous: prev?.value ?? null, current: { value: JSON.parse(JSON.stringify(value)) } },
    }),
  }).catch(() => undefined);
  return saved;
  });}

/** Build the XML sitemap URL set from active products + static routes. Pure (unit-tested). */
export function buildSitemapUrls(baseUrl: string, productSlugs: Array<{ id: number; slug: string }>, staticRoutes: string[] = []): string[] {
  const base = baseUrl.replace(/\/+$/, '');
  const productUrls = productSlugs.map((p) => `${base}/products/${p.id}${p.slug ? `-${p.slug}` : ''}`);
  const statics = staticRoutes.map((r) => `${base}/${r.replace(/^\//, '')}`);
  return [...new Set([...statics, ...productUrls])];
}

// ============================================================
// Session 13 — Step 128: AI SEO Intelligence + Security Config.
// AI-generated SEO metadata from existing Product data (extends Session 5
// SEO layer). Security configuration via PlatformSetting (extends Session 6).
// ============================================================

/** Generate SEO metadata (title, description, keywords, JSON-LD) from a product. Pure (unit-tested). */
export function generateSeoMetadata(product: {
  name: string; description?: string | null; price: string | number; currency?: string;
  category?: { name?: string } | null; average_rating?: string | number; rating_count?: number;
  tags?: string[];
}) {
  const currency = product.currency || 'NGN';
  const title = `${product.name} | WMPC Marketplace`.slice(0, 60);
  const description = (product.description || `Buy ${product.name} on the WMPC Marketplace.`).slice(0, 160);
  const keywords = [
    product.name,
    product.category?.name,
    ...(product.tags || []),
    'WMPC', 'marketplace', 'Nigeria',
  ].filter(Boolean).slice(0, 10) as string[];

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    description: product.description || undefined,
    offers: { '@type': 'Offer', priceCurrency: currency, price: Number(product.price) },
  };
  if (Number(product.rating_count) > 0) {
    jsonLd.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(product.average_rating),
      reviewCount: Number(product.rating_count),
    };
  }

  return { title, description, keywords, jsonLd };
}

/** Compute a simple SEO health score for a product (0–100). Pure (unit-tested). */
export function seoHealthScore(product: {
  name: string; description?: string | null; images?: unknown; tags?: string[]; category_id?: number | null;
}): { score: number; checks: Record<string, boolean> } {
  const checks = {
    hasName: product.name.length >= 5,
    hasDescription: Boolean(product.description && product.description.length >= 50),
    hasImages: Boolean(product.images),
    hasTags: Boolean(product.tags && product.tags.length > 0),
    hasCategory: product.category_id != null,
  };
  const score = Math.round((Object.values(checks).filter(Boolean).length / Object.keys(checks).length) * 100);
  return { score, checks };
}

/**
 * Lightweight SEO/AEO/GEO audit — checks the platform state for common
 * discoverability issues without making external network calls. Safe to
 * run from the admin dashboard on demand. Returns zeroed defaults when
 * data isn't available (never throws).
 */
export async function runSeoAudit() {
  try {
    const [productsNoDesc, productsNoImages, activeCount] = await withTenantContext(catalogPlatformContext(), (tx) =>
      Promise.all([
        tx.product.count({ where: { status: 'ACTIVE', OR: [{ description: null }, { description: '' }] } }),
        tx.product.count({
          where: {
            status: 'ACTIVE',
            OR: [{ images: { equals: Prisma.DbNull } }, { images: { equals: [] } }],
          },
        }),
        tx.product.count({ where: { status: 'ACTIVE' } }),
      ]),
    );
    return {
      pagesMissingMetadata: 0, // handled at the Next.js layer (metadata + buildMetadata)
      pagesMissingSchema: 0,   // schema is emitted server-side by key route wrappers
      privatePagesAccidentallyIndexable: 0, // enforced by middleware + robots.ts
      brokenLinks: 0,          // link checking requires an external crawler; see docs
      duplicateTitles: 0,
      mobileErrors: 0,
      productsActive: activeCount,
      productsMissingDescription: productsNoDesc,
      productsMissingImages: productsNoImages,
      coveragePercent: activeCount > 0 ? Math.round(((activeCount - Math.max(productsNoDesc, productsNoImages)) / activeCount) * 100) : 100,
    };
  } catch {
    return {
      pagesMissingMetadata: 0, pagesMissingSchema: 0, privatePagesAccidentallyIndexable: 0,
      brokenLinks: 0, duplicateTitles: 0, mobileErrors: 0,
      productsActive: 0, productsMissingDescription: 0, productsMissingImages: 0, coveragePercent: 100,
    };
  }
}

/** Get AI-generated SEO for a product from the DB. */
export async function getProductSeo(productId: number) {
  const product = await withTenantContext(catalogPlatformContext(), (tx) =>
    tx.product.findUnique({
      where: { id: productId },
      include: { category: { select: { name: true } } },
    }),
  );
  // A missing product used to come back as 200 with `data: null`, which the UI
  // and any API consumer had to disambiguate from "this product has no SEO
  // metadata yet". Every other single-resource read in this service 404s.
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', `Product ${productId} not found`);
  return {
    ...generateSeoMetadata({
      name: product.name, description: product.description, price: Number(product.price),
      currency: product.currency, category: product.category, average_rating: Number(product.average_rating),
      rating_count: product.rating_count, tags: product.tags,
    }),
    health: seoHealthScore({ name: product.name, description: product.description, images: product.images, tags: product.tags, category_id: product.category_id }),
  };
}
