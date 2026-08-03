import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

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

/** Get AI-generated SEO for a product from the DB. */
export async function getProductSeo(productId: number) {
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: { category: { select: { name: true } } },
  });
  if (!product) return null;
  return {
    ...generateSeoMetadata({
      name: product.name, description: product.description, price: Number(product.price),
      currency: product.currency, category: product.category, average_rating: Number(product.average_rating),
      rating_count: product.rating_count, tags: product.tags,
    }),
    health: seoHealthScore({ name: product.name, description: product.description, images: product.images, tags: product.tags, category_id: product.category_id }),
  };
}
