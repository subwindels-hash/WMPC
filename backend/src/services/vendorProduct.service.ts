/**
 * Product Management Engine — vendor product posting & management.
 *
 * This service ORCHESTRATES the existing WMPC product stack; it does not
 * duplicate it:
 *  - base product create/update → product.service (slug, FX audit, realtime, search index)
 *  - typed-product extensions  → productTypeEngine.service (digital files, bundles…)
 *  - tiered pricing            → product_pricing_rules (productPricing.service model)
 *  - inventory ledger          → product_inventory(_transactions)
 *  - shipping                  → product_shipping_profiles/rules + Delivery Service
 *  - SEO                       → product_seo (+ productSeo.service auto-SEO)
 *  - workflow                  → productApproval.service state machine + status history
 * Everything runs in the vendor's own tenant context with ownership checks,
 * exactly like product.service.
 */
import { Prisma } from '@prisma/client';
import { withTenantContext, withFreshTenantContext, withTenantId } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import {
  resolveProductVendor, productVendorContext, createProduct, updateProduct, invalidateCatalogCaches,
} from './product.service.js';
import { catalogPlatformContext } from './storefront.service.js';
import { canTransitionStatus } from './productApproval.service.js';
import { computeListingQuality } from './productQuality.service.js';
import { sanitizeProductHtml } from '../utils/productHtml.js';
import { notify } from './notification.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';
import { dispatchProductAlerts } from './wishlist.service.js';
import { scheduleVisualIndex } from './imageSearch.service.js';

type Tx = Parameters<Parameters<typeof withTenantContext>[1]>[0];

async function vendorCtx(vendorId: number) {
  const vendor = await resolveProductVendor(vendorId);
  return productVendorContext(vendor.tenant_id, vendorId);
}

async function ownedProduct(tx: Tx, productId: number, vendorId: number) {
  const product = await tx.product.findUnique({ where: { id: productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own products');
  return product;
}

// ---------------------------------------------------------------------------
// Posting limits / marketplace rules (PlatformSetting — Super Admin editable)
// ---------------------------------------------------------------------------
export interface PostingLimits {
  maxImages: number;
  maxVideos: number;
  maxDocuments: number;
  maxImageMb: number;
  maxVideoMb: number;
  maxDocumentMb: number;
  maxProductsPerVendor: number | null;
  requireApproval: boolean;
  allowedProductTypes: string[] | null;
}

export const DEFAULT_POSTING_LIMITS: PostingLimits = {
  maxImages: 20, maxVideos: 5, maxDocuments: 10,
  maxImageMb: 10, maxVideoMb: 50, maxDocumentMb: 20,
  maxProductsPerVendor: null, requireApproval: false, allowedProductTypes: null,
};

export async function getPostingLimits(): Promise<PostingLimits> {
  const row = await withFreshTenantContext(catalogPlatformContext(), (tx) =>
    tx.platformSetting.findUnique({ where: { key: 'product_posting_limits' } }));
  const value = (row?.value ?? {}) as Partial<PostingLimits>;
  return { ...DEFAULT_POSTING_LIMITS, ...value };
}

// ---------------------------------------------------------------------------
// Categories (31-department catalogue) — cascading tree + attribute definitions
// ---------------------------------------------------------------------------
export interface CategoryNode {
  id: number; name: string; slug: string; icon: string | null; parentId: number | null;
  children: CategoryNode[];
}

export async function getCategoryTree(): Promise<CategoryNode[]> {
  const rows = await withFreshTenantContext(catalogPlatformContext(), (tx) =>
    tx.productCategory.findMany({
      where: { is_active: true },
      select: { id: true, name: true, slug: true, icon: true, parent_id: true },
      orderBy: { name: 'asc' },
    }));
  const byId = new Map<number, CategoryNode>();
  for (const r of rows) byId.set(r.id, { id: r.id, name: r.name, slug: r.slug, icon: r.icon, parentId: r.parent_id, children: [] });
  const roots: CategoryNode[] = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) byId.get(node.parentId)!.children.push(node);
    else roots.push(node);
  }
  return roots;
}

/** Attribute definitions for a category, including inherited parent definitions. */
export async function getCategoryAttributes(categoryId: number) {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const chain: number[] = [];
    let current: number | null = categoryId;
    while (current) {
      chain.push(current);
      const cat: { parent_id: number | null } | null = await tx.productCategory.findUnique({ where: { id: current }, select: { parent_id: true } });
      current = cat?.parent_id ?? null;
    }
    const defs = await tx.categoryAttributeDefinition.findMany({
      where: { category_id: { in: chain } },
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
    });
    // Child definitions shadow same-named parent definitions.
    const seen = new Set<string>();
    return defs.filter((d) => (seen.has(d.name) ? false : (seen.add(d.name), true)));
  });
}

// ---------------------------------------------------------------------------
// Owner list + dashboard statistics (the missing owner-list API)
// ---------------------------------------------------------------------------
export interface VendorListQuery {
  page?: number; limit?: number; search?: string;
  status?: string; categoryId?: number; productType?: string;
  sort?: string;
}

const PUBLISHED_STATUSES = ['ACTIVE', 'PUBLISHED', 'FEATURED'] as const;

export async function listVendorProducts(vendorId: number, query: VendorListQuery) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const where: Record<string, unknown> = { vendor_id: vendorId };
    const status = (query.status ?? 'ALL').toUpperCase();
    if (status === 'PUBLISHED') where.status = { in: [...PUBLISHED_STATUSES] };
    else if (status === 'LOW_STOCK' || status === 'OUT_OF_STOCK') {
      // Derived from the inventory ledger / catalogue stock, below.
    } else if (status !== 'ALL') where.status = status;
    if (query.categoryId) where.category_id = query.categoryId;
    if (query.productType) where.product_type = query.productType.toUpperCase();
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
        { tags: { has: query.search } },
      ];
    }
    const orderBy: Record<string, string> =
      query.sort === 'price_asc' ? { price: 'asc' }
      : query.sort === 'price_desc' ? { price: 'desc' }
      : query.sort === 'sales' ? { sales_count: 'desc' }
      : query.sort === 'name' ? { name: 'asc' }
      : { updated_at: 'desc' };

    let idsFilter: number[] | null = null;
    if (status === 'LOW_STOCK' || status === 'OUT_OF_STOCK') {
      const mine = await tx.product.findMany({ where: { vendor_id: vendorId }, select: { id: true, stock: true } });
      const inv = await tx.productInventory.findMany({ where: { product_id: { in: mine.map((p) => p.id) } } });
      const byProduct = new Map(inv.map((i) => [i.product_id, i]));
      idsFilter = mine.filter((p) => {
        const i = byProduct.get(p.id);
        const available = i ? i.available : p.stock;
        const threshold = i ? i.low_stock_threshold : 5;
        return status === 'OUT_OF_STOCK' ? available <= 0 : available > 0 && available <= threshold;
      }).map((p) => p.id);
      where.id = { in: idsFilter };
    }

    const [items, total] = await Promise.all([
      tx.product.findMany({
        where, orderBy, skip: (page - 1) * limit, take: limit,
        include: {
          category: { select: { id: true, name: true } },
          inventory: true,
          analytics: true,
          media: { where: { type: 'image' }, orderBy: [{ is_primary: 'desc' }, { position: 'asc' }], take: 1 },
        },
      }),
      tx.product.count({ where }),
    ]);

    return {
      items: items.map((p) => {
        const images = (p.images as { images?: string[] } | null)?.images ?? [];
        return {
          id: p.id, name: p.name, slug: p.slug, sku: p.sku,
          image: p.media[0]?.url ?? images[0] ?? null,
          category: p.category ? { id: p.category.id, name: p.category.name } : null,
          productType: p.product_type, saleMode: p.sale_mode,
          price: p.price, salePrice: p.sale_price, currency: p.currency,
          stock: p.inventory ? p.inventory.available : p.stock,
          reserved: p.inventory?.reserved ?? 0,
          lowStock: p.inventory ? p.inventory.available > 0 && p.inventory.available <= p.inventory.low_stock_threshold : p.stock > 0 && p.stock <= 5,
          status: p.status, isFeatured: p.is_featured, qualityScore: p.quality_score,
          views: p.analytics?.views ?? 0, sales: p.sales_count,
          rating: p.average_rating, ratingCount: p.rating_count,
          scheduledAt: p.scheduled_at, updatedAt: p.updated_at, createdAt: p.created_at,
        };
      }),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });
}

export async function vendorProductStats(vendorId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const products = await tx.product.findMany({
      where: { vendor_id: vendorId },
      select: { id: true, status: true, stock: true, sales_count: true },
    });
    const ids = products.map((p) => p.id);
    const [inventories, analytics] = await Promise.all([
      ids.length ? tx.productInventory.findMany({ where: { product_id: { in: ids } } }) : [],
      ids.length ? tx.productAnalytics.findMany({ where: { product_id: { in: ids } } }) : [],
    ]);
    const invBy = new Map(inventories.map((i) => [i.product_id, i]));
    const availableOf = (p: { id: number; stock: number }) => invBy.get(p.id)?.available ?? p.stock;
    const thresholdOf = (p: { id: number }) => invBy.get(p.id)?.low_stock_threshold ?? 5;
    const count = (s: string) => products.filter((p) => p.status === s).length;
    return {
      total: products.length,
      published: products.filter((p) => (PUBLISHED_STATUSES as readonly string[]).includes(p.status)).length,
      pendingApproval: count('PENDING_REVIEW'),
      drafts: count('DRAFT'),
      rejected: count('REJECTED'),
      scheduled: count('SCHEDULED'),
      archived: count('ARCHIVED'),
      suspended: count('SUSPENDED'),
      outOfStock: products.filter((p) => p.status === 'OUT_OF_STOCK' || availableOf(p) <= 0).length,
      lowStock: products.filter((p) => availableOf(p) > 0 && availableOf(p) <= thresholdOf(p)).length,
      totalViews: analytics.reduce((s, a) => s + a.views, 0),
      totalUnitsSold: products.reduce((s, p) => s + p.sales_count, 0),
    };
  });
}

// ---------------------------------------------------------------------------
// Full detail for the editor
// ---------------------------------------------------------------------------
export async function getVendorProductDetail(vendorId: number, productId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: productId },
      include: {
        category: true, brand: true,
        media: { orderBy: [{ position: 'asc' }, { id: 'asc' }] },
        videos: true, documents: true, images_360: true,
        variations: { include: { options: true }, orderBy: { id: 'asc' } },
        attributes: true,
        pricing_rules: { orderBy: { min_qty: 'asc' } },
        discount_rules: true,
        inventory: true,
        shipping_profile: true, shipping_rules: true,
        seo: true, barcodes: true,
        digital_product: true,
        analytics: true,
        status_history: { orderBy: { created_at: 'desc' }, take: 30 },
      },
    });
    if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
    if (product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage your own products');
    const quality = await computeQualityFor(tx, product);
    return { product, quality };
  });
}

async function computeQualityFor(tx: Tx, product: any) {
  const defs = product.category_id ? await getCategoryAttributes(product.category_id) : [];
  const required = defs.filter((d) => d.is_required);
  const filledRequired = required.filter((d) =>
    (product.attributes ?? []).some((a: { name: string; value: string }) =>
      a.name.toLowerCase() === d.name.toLowerCase() && a.value?.trim()));
  const imageMedia = (product.media ?? []).filter((m: { type: string }) => m.type === 'image');
  const legacyImages = ((product.images as { images?: string[] } | null)?.images ?? []).length;
  return computeListingQuality({
    name: product.name, subtitle: product.subtitle, shortDescription: product.short_description,
    description: product.description, categoryId: product.category_id, brandId: product.brand_id,
    manufacturer: product.manufacturer, sku: product.sku,
    price: product.price?.toString(), salePrice: product.sale_price?.toString(), compareAtPrice: product.compare_at_price?.toString(),
    imageCount: Math.max(imageMedia.length, legacyImages),
    imagesWithAlt: imageMedia.filter((m: { alt?: string | null }) => m.alt?.trim()).length,
    videoCount: (product.media ?? []).filter((m: { type: string }) => m.type === 'video').length + (product.videos ?? []).length,
    attributeCount: (product.attributes ?? []).length,
    requiredAttributeCount: required.length, filledRequiredAttributeCount: filledRequired.length,
    variationCount: (product.variations ?? []).length,
    hasWeightOrDigitalFile: Boolean(product.shipping_profile?.weight_grams || product.digital_product?.file_url),
    seoTitle: product.seo?.seo_title, seoDescription: product.seo?.seo_description,
    keywordCount: product.seo?.meta_keywords?.length ?? 0,
    tagCount: (product.tags ?? []).length,
    barcodeCount: (product.barcodes ?? []).length,
  });
}

// ---------------------------------------------------------------------------
// Save (create/update) the complete wizard payload
// ---------------------------------------------------------------------------
export interface WizardVariation {
  sku?: string; barcode?: string; name: string; attributes: Record<string, string>;
  regularPrice?: number; salePrice?: number; priceAdjustment?: number;
  stock?: number; weightGrams?: number; lengthCm?: number; widthCm?: number; heightCm?: number;
  imageUrl?: string; isActive?: boolean;
}

export interface WizardInput {
  productId?: number;
  name: string; subtitle?: string; shortDescription?: string; description?: string;
  categoryId?: number; brandId?: number; brandName?: string; manufacturer?: string;
  modelNumber?: string; sku?: string; barcode?: string; barcodeFormat?: string;
  productType?: string; condition?: string; countryOfOrigin?: string; warrantyInfo?: string;
  price: number; salePrice?: number; compareAtPrice?: number; costPrice?: number;
  wholesalePrice?: number; currency?: string;
  promotionStartsAt?: string; promotionEndsAt?: string;
  minOrderQty?: number; maxOrderQty?: number; taxClass?: string; taxInclusive?: boolean; negotiable?: boolean;
  pricingTiers?: Array<{ minQty: number; maxQty?: number; price: number }>;
  stock?: number; lowStockThreshold?: number; allowBackorder?: boolean; allowPreorder?: boolean; preorderReleaseAt?: string;
  tags?: string[];
  media?: Array<{ url: string; type?: string; alt?: string; isPrimary?: boolean; variants?: unknown; contentHash?: string; width?: number; height?: number; sizeBytes?: number }>;
  documents?: Array<{ url: string; name: string; docType?: string }>;
  videoUrls?: string[];
  images360?: Array<{ url: string; position: number }>;
  variations?: WizardVariation[];
  attributes?: Array<{ name: string; value: string; isFilterable?: boolean }>;
  shipping?: {
    weightGrams?: number; lengthCm?: number; widthCm?: number; heightCm?: number;
    shipClass?: string; packageType?: string; hazmat?: boolean; temperatureSensitive?: boolean;
    rules?: Array<{ zone: string; baseRate: number; perKgRate?: number; freeThreshold?: number; deliveryMin?: number; deliveryMax?: number }>;
  };
  seo?: { seoTitle?: string; seoDescription?: string; slug?: string; canonicalUrl?: string; metaKeywords?: string[]; ogTitle?: string; ogDescription?: string; ogImage?: string; noIndex?: boolean };
  digital?: { fileUrl: string; fileSizeBytes?: number; contentType?: string; licenseEnabled?: boolean; maxDownloads?: number; expiryDays?: number };
  draftId?: number;
}

const CONDITIONS = ['NEW', 'FOREIGN_USED', 'NIGERIAN_USED', 'USED', 'REFURBISHED', 'USED_LIKE_NEW', 'USED_GOOD', 'USED_ACCEPTABLE', 'FOR_PARTS'];

export function validateWizardPricing(input: WizardInput): string[] {
  const errors: string[] = [];
  if (!(input.price > 0)) errors.push('Regular price must be greater than zero.');
  if (input.salePrice != null && input.salePrice >= input.price) errors.push('Sale price must be lower than the regular price.');
  if (input.salePrice != null && input.salePrice <= 0) errors.push('Sale price must be greater than zero.');
  if (input.compareAtPrice != null && input.compareAtPrice < input.price) errors.push('Compare-at price should not be lower than the regular price.');
  if (input.costPrice != null && input.costPrice < 0) errors.push('Cost price cannot be negative.');
  if (input.wholesalePrice != null && input.wholesalePrice <= 0) errors.push('Wholesale price must be greater than zero.');
  if (input.minOrderQty != null && input.minOrderQty < 1) errors.push('Minimum order quantity must be at least 1.');
  if (input.maxOrderQty != null && input.minOrderQty != null && input.maxOrderQty < input.minOrderQty) errors.push('Maximum order quantity must be at least the minimum.');
  if (input.promotionStartsAt && input.promotionEndsAt && new Date(input.promotionEndsAt) <= new Date(input.promotionStartsAt)) {
    errors.push('Promotion end date must be after the start date.');
  }
  const tiers = [...(input.pricingTiers ?? [])].sort((a, b) => a.minQty - b.minQty);
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    if (t.minQty < 1) errors.push(`Pricing tier ${i + 1}: minimum quantity must be at least 1.`);
    if (t.maxQty != null && t.maxQty < t.minQty) errors.push(`Pricing tier ${i + 1}: maximum quantity is below its minimum.`);
    if (!(t.price > 0)) errors.push(`Pricing tier ${i + 1}: price must be greater than zero.`);
    const prev = tiers[i - 1];
    if (prev && prev.maxQty != null && t.minQty <= prev.maxQty) errors.push(`Pricing tiers ${i} and ${i + 1} overlap.`);
    if (prev && prev.maxQty == null) errors.push('Only the last pricing tier may be open-ended.');
  }
  return errors;
}

export function generateVariationCombinations(axes: Array<{ name: string; values: string[] }>): Array<{ name: string; attributes: Record<string, string> }> {
  const clean = axes
    .map((a) => ({ name: a.name.trim(), values: [...new Set(a.values.map((v) => v.trim()).filter(Boolean))] }))
    .filter((a) => a.name && a.values.length);
  if (!clean.length) return [];
  let combos: Array<Record<string, string>> = [{}];
  for (const axis of clean) {
    combos = combos.flatMap((c) => axis.values.map((v) => ({ ...c, [axis.name]: v })));
    if (combos.length > 250) throw createError(400, 'TOO_MANY_VARIATIONS', 'Variation combinations exceed the 250 limit. Reduce option values.');
  }
  return combos.map((attributes) => ({ name: Object.values(attributes).join(' / '), attributes }));
}

function validateVariations(variations: WizardVariation[]): string[] {
  const errors: string[] = [];
  const seenCombos = new Set<string>();
  const seenSkus = new Set<string>();
  for (const [i, v] of variations.entries()) {
    const key = JSON.stringify(Object.entries(v.attributes ?? {}).sort());
    if (seenCombos.has(key)) errors.push(`Variation ${i + 1} duplicates an existing combination.`);
    seenCombos.add(key);
    if (v.sku) {
      if (seenSkus.has(v.sku)) errors.push(`Variation SKU "${v.sku}" is used more than once.`);
      seenSkus.add(v.sku);
    }
    if (v.stock != null && (!Number.isInteger(v.stock) || v.stock < 0)) errors.push(`Variation ${i + 1}: stock must be a whole number of 0 or more.`);
    if (v.regularPrice != null && v.regularPrice <= 0) errors.push(`Variation ${i + 1}: price must be greater than zero.`);
    if (v.salePrice != null && v.regularPrice != null && v.salePrice >= v.regularPrice) errors.push(`Variation ${i + 1}: sale price must be below its regular price.`);
  }
  return errors;
}

export async function saveVendorProduct(vendorId: number, input: WizardInput) {
  const pricingErrors = validateWizardPricing(input);
  if (pricingErrors.length) throw createError(400, 'PRICING_INVALID', pricingErrors.join(' '));
  const variationErrors = validateVariations(input.variations ?? []);
  if (variationErrors.length) throw createError(400, 'VARIATIONS_INVALID', variationErrors.join(' '));
  if (input.condition && !CONDITIONS.includes(input.condition)) throw createError(400, 'INVALID_CONDITION', `Condition must be one of ${CONDITIONS.join(', ')}`);

  const limits = await getPostingLimits();
  const productType = (input.productType ?? 'PHYSICAL').toUpperCase();
  if (limits.allowedProductTypes && !limits.allowedProductTypes.includes(productType)) {
    throw createError(403, 'TYPE_NOT_ALLOWED', `The ${productType} product type is not currently allowed by the marketplace.`);
  }
  const description = input.description !== undefined ? sanitizeProductHtml(input.description) : undefined;

  let productId: number;
  if (input.productId) {
    await updateProduct(input.productId, vendorId, {
      name: input.name, description, price: input.price, currency: input.currency,
      categoryId: input.categoryId, stock: input.stock, tags: input.tags,
    });
    productId = input.productId;
  } else {
    if (limits.maxProductsPerVendor != null) {
      const ctx0 = await vendorCtx(vendorId);
      const count = await withTenantContext(ctx0, (tx) => tx.product.count({ where: { vendor_id: vendorId } }));
      if (count >= limits.maxProductsPerVendor) {
        throw createError(403, 'PRODUCT_LIMIT_REACHED', `Your account is limited to ${limits.maxProductsPerVendor} products. Contact support to raise the limit.`);
      }
    }
    const created = await createProduct({
      vendorId, name: input.name, description, price: input.price, currency: input.currency,
      categoryId: input.categoryId, stock: input.stock ?? 0, tags: input.tags ?? [],
      status: 'DRAFT',
      productType: productType as never,
    });
    productId = created.id;
  }

  const ctx = await vendorCtx(vendorId);
  await withTenantContext(ctx, async (tx) => {
    const product = await ownedProduct(tx, productId, vendorId);

    // Brand: reuse product_brands; free-text brand names are upserted by name.
    let brandId = input.brandId ?? product.brand_id;
    if (!input.brandId && input.brandName?.trim()) {
      const name = input.brandName.trim();
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'brand';
      const existing = await tx.productBrand.findFirst({ where: { OR: [{ slug }, { name: { equals: name, mode: 'insensitive' } }] } });
      brandId = existing?.id ?? (await tx.productBrand.create({ data: withTenantId({ name, slug }) })).id;
    }

    if (input.sku) {
      const clash = await tx.product.findFirst({ where: { vendor_id: vendorId, sku: input.sku, id: { not: productId } } });
      if (clash) throw createError(409, 'SKU_IN_USE', `SKU "${input.sku}" is already used by "${clash.name}".`);
    }

    await tx.product.update({
      where: { id: productId },
      data: {
        subtitle: input.subtitle ?? null, short_description: input.shortDescription ?? null,
        sku: input.sku ?? null, manufacturer: input.manufacturer ?? null,
        model_number: input.modelNumber ?? null, condition: input.condition ?? 'NEW',
        country_of_origin: input.countryOfOrigin ?? null, warranty_info: input.warrantyInfo ?? null,
        brand_id: brandId,
        sale_price: input.salePrice ?? null, compare_at_price: input.compareAtPrice ?? null,
        cost_price: input.costPrice ?? null, wholesale_price: input.wholesalePrice ?? null,
        promotion_starts_at: input.promotionStartsAt ? new Date(input.promotionStartsAt) : null,
        promotion_ends_at: input.promotionEndsAt ? new Date(input.promotionEndsAt) : null,
        min_order_qty: input.minOrderQty ?? 1, max_order_qty: input.maxOrderQty ?? null,
        tax_class: input.taxClass ?? 'STANDARD', tax_inclusive: input.taxInclusive ?? false,
        negotiable: input.negotiable ?? false,
        allow_backorder: input.allowBackorder ?? false, allow_preorder: input.allowPreorder ?? false,
        preorder_release_at: input.preorderReleaseAt ? new Date(input.preorderReleaseAt) : null,
      },
    });

    if (input.barcode) {
      await tx.productBarcode.upsert({
        where: { product_id_code: { product_id: productId, code: input.barcode } },
        update: { format: input.barcodeFormat ?? 'OTHER', is_primary: true },
        create: withTenantId({ product_id: productId, code: input.barcode, format: input.barcodeFormat ?? 'OTHER', is_primary: true, created_by: vendorId }),
      });
    }

    // Media (replace set; positions define storefront order, primary first).
    if (input.media !== undefined) {
      await tx.productMedia.deleteMany({ where: { product_id: productId } });
      const rows = input.media.slice(0, limits.maxImages + limits.maxVideos);
      for (const [index, m] of rows.entries()) {
        await tx.productMedia.create({
          data: withTenantId({
            product_id: productId, url: m.url, type: m.type ?? 'image', alt: m.alt ?? null,
            position: index, is_primary: Boolean(m.isPrimary), size_bytes: m.sizeBytes ?? null,
            variants: (m.variants ?? null) as Prisma.InputJsonValue,
            content_hash: m.contentHash ?? null, width: m.width ?? null, height: m.height ?? null,
          }),
        });
      }
      await syncProductImagesJson(tx, productId);
    }
    if (input.documents !== undefined) {
      await tx.productDocument.deleteMany({ where: { product_id: productId } });
      for (const d of input.documents.slice(0, limits.maxDocuments)) {
        await tx.productDocument.create({ data: withTenantId({ product_id: productId, url: d.url, name: d.name, doc_type: d.docType ?? 'manual' }) });
      }
    }
    if (input.videoUrls !== undefined) {
      await tx.productVideo.deleteMany({ where: { product_id: productId } });
      for (const url of input.videoUrls.slice(0, limits.maxVideos)) {
        await tx.productVideo.create({ data: withTenantId({ product_id: productId, url }) });
      }
    }
    if (input.images360 !== undefined) {
      await tx.product360Image.deleteMany({ where: { product_id: productId } });
      for (const img of input.images360.slice(0, 72)) {
        await tx.product360Image.create({ data: withTenantId({ product_id: productId, url: img.url, position: img.position }) });
      }
    }

    // Variations (replace set; option rows cascade).
    if (input.variations !== undefined) {
      await tx.productVariation.deleteMany({ where: { product_id: productId } });
      for (const v of input.variations.slice(0, 250)) {
        const created = await tx.productVariation.create({
          data: withTenantId({
            product_id: productId, sku: v.sku ?? null, barcode: v.barcode ?? null, name: v.name,
            attributes: v.attributes as Prisma.InputJsonValue,
            price_adjustment: v.priceAdjustment ?? (v.regularPrice != null ? v.regularPrice - input.price : 0),
            regular_price: v.regularPrice ?? null, sale_price: v.salePrice ?? null,
            stock: v.stock ?? 0, weight_grams: v.weightGrams ?? null,
            length_cm: v.lengthCm ?? null, width_cm: v.widthCm ?? null, height_cm: v.heightCm ?? null,
            image_url: v.imageUrl ?? null, is_active: v.isActive ?? true,
            media: v.imageUrl ? ({ images: [v.imageUrl] } as Prisma.InputJsonValue) : undefined,
          }),
        });
        for (const [name, value] of Object.entries(v.attributes ?? {})) {
          await tx.productVariationOption.create({ data: withTenantId({ variation_id: created.id, name, value }) });
        }
      }
      // Catalogue stock mirrors total variation stock for variable products.
      if (input.variations.length) {
        const totalVarStock = input.variations.reduce((s, v) => s + (v.stock ?? 0), 0);
        await tx.product.update({ where: { id: productId }, data: { stock: totalVarStock } });
      }
    }

    // Specifications / attributes (also mirrored into the value dictionary).
    if (input.attributes !== undefined) {
      await tx.productAttribute.deleteMany({ where: { product_id: productId } });
      for (const a of input.attributes.slice(0, 100)) {
        if (!a.name.trim() || !a.value.trim()) continue;
        await tx.productAttribute.create({ data: withTenantId({ product_id: productId, name: a.name.trim(), value: a.value.trim(), is_filterable: a.isFilterable ?? true }) });
        await tx.productAttributeValue.upsert({
          where: { attribute_name_value: { attribute_name: a.name.trim(), value: a.value.trim() } },
          update: {}, create: withTenantId({ attribute_name: a.name.trim(), value: a.value.trim() }),
        }).catch(() => undefined);
      }
    }

    // Tiered / wholesale pricing → existing pricing-rules engine.
    if (input.pricingTiers !== undefined) {
      await tx.productPricingRule.deleteMany({ where: { product_id: productId, rule_type: { in: ['tier', 'quantity', 'wholesale'] } } });
      for (const t of input.pricingTiers) {
        await tx.productPricingRule.create({
          data: withTenantId({
            product_id: productId, rule_type: 'tier', min_qty: t.minQty, max_qty: t.maxQty ?? null,
            price: t.price, currency: (input.currency ?? 'NGN').toUpperCase(),
          }),
        });
      }
    }

    // Inventory ledger (single source alongside products.stock mirror).
    // Variable products: the ledger quantity is the SUM of variation stock,
    // so an explicit product-level stock field can never wipe it out.
    const variationStock = input.variations?.length
      ? input.variations.reduce((sum, v) => sum + (v.stock ?? 0), 0)
      : undefined;
    if (input.stock !== undefined || input.lowStockThreshold !== undefined || variationStock !== undefined) {
      const existing = await tx.productInventory.findUnique({ where: { product_id: productId } });
      const quantity = variationStock ?? input.stock ?? existing?.quantity ?? product.stock ?? 0;
      const reserved = existing?.reserved ?? 0;
      const damaged = existing?.damaged ?? 0;
      const available = Math.max(0, quantity - reserved - damaged);
      if (existing) {
        if (quantity !== existing.quantity) {
          await tx.productInventoryTransaction.create({
            data: withTenantId({
              product_id: productId, type: 'ADJUSTMENT', quantity,
              balance_before: existing.quantity, balance_after: quantity, note: 'Set from product editor',
            }),
          });
        }
        await tx.productInventory.update({
          where: { product_id: productId },
          data: { quantity, available, ...(input.lowStockThreshold !== undefined ? { low_stock_threshold: input.lowStockThreshold } : {}) },
        });
      } else {
        await tx.productInventory.create({
          data: withTenantId({
            product_id: productId, quantity, reserved: 0, available,
            low_stock_threshold: input.lowStockThreshold ?? 5,
          }),
        });
      }
      await tx.product.update({ where: { id: productId }, data: { stock: available } });
    }

    // Shipping profile + zone rules (consumed by the Delivery Service).
    if (input.shipping !== undefined) {
      const s = input.shipping;
      await tx.productShippingProfile.upsert({
        where: { product_id: productId },
        update: {
          weight_grams: s.weightGrams ?? null, length_cm: s.lengthCm ?? null, width_cm: s.widthCm ?? null,
          height_cm: s.heightCm ?? null, ship_class: s.shipClass ?? null, package_type: s.packageType ?? null,
          hazmat: s.hazmat ?? false, temperature_sensitive: s.temperatureSensitive ?? false,
        },
        create: withTenantId({
          product_id: productId, weight_grams: s.weightGrams ?? null, length_cm: s.lengthCm ?? null,
          width_cm: s.widthCm ?? null, height_cm: s.heightCm ?? null, ship_class: s.shipClass ?? null,
          package_type: s.packageType ?? null, hazmat: s.hazmat ?? false, temperature_sensitive: s.temperatureSensitive ?? false,
        }),
      });
      if (s.rules !== undefined) {
        await tx.productShippingRule.deleteMany({ where: { product_id: productId } });
        for (const r of s.rules) {
          await tx.productShippingRule.create({
            data: withTenantId({
              product_id: productId, zone: r.zone, base_rate: r.baseRate, per_kg_rate: r.perKgRate ?? 0,
              free_threshold: r.freeThreshold ?? null, delivery_min: r.deliveryMin ?? null, delivery_max: r.deliveryMax ?? null,
            }),
          });
        }
      }
    }

    // SEO (+ Schema.org Product structured data; noIndex stored in the JSON).
    if (input.seo !== undefined) {
      const seo = input.seo;
      const structured = {
        '@context': 'https://schema.org', '@type': 'Product',
        name: input.name, description: seo.seoDescription ?? input.shortDescription ?? undefined,
        sku: input.sku ?? undefined,
        offers: { '@type': 'Offer', price: input.price, priceCurrency: (input.currency ?? 'NGN').toUpperCase() },
        ...(seo.noIndex ? { wmpcNoIndex: true } : {}),
      };
      await tx.productSeo.upsert({
        where: { product_id: productId },
        update: {
          seo_title: seo.seoTitle ?? null, seo_description: seo.seoDescription ?? null,
          slug: seo.slug ?? null, canonical_url: seo.canonicalUrl ?? null,
          meta_keywords: seo.metaKeywords ?? [], og_title: seo.ogTitle ?? null,
          og_description: seo.ogDescription ?? null, og_image: seo.ogImage ?? null,
          structured_data: structured as Prisma.InputJsonValue,
        },
        create: withTenantId({
          product_id: productId, seo_title: seo.seoTitle ?? null, seo_description: seo.seoDescription ?? null,
          slug: seo.slug ?? null, canonical_url: seo.canonicalUrl ?? null,
          meta_keywords: seo.metaKeywords ?? [], og_title: seo.ogTitle ?? null,
          og_description: seo.ogDescription ?? null, og_image: seo.ogImage ?? null,
          structured_data: structured as Prisma.InputJsonValue,
        }),
      });
    }

    // Digital deliverable → existing digital-product/download system.
    if (input.digital !== undefined) {
      await tx.digitalProduct.upsert({
        where: { product_id: productId },
        update: {
          file_url: input.digital.fileUrl, file_size_bytes: input.digital.fileSizeBytes ?? null,
          content_type: input.digital.contentType ?? null, license_enabled: input.digital.licenseEnabled ?? false,
          max_downloads: input.digital.maxDownloads ?? null, expiry_days: input.digital.expiryDays ?? null,
        },
        create: withTenantId({
          product_id: productId, file_url: input.digital.fileUrl, file_size_bytes: input.digital.fileSizeBytes ?? null,
          content_type: input.digital.contentType ?? null, license_enabled: input.digital.licenseEnabled ?? false,
          max_downloads: input.digital.maxDownloads ?? null, expiry_days: input.digital.expiryDays ?? null,
        }),
      });
    }

    if (input.draftId) {
      await tx.productDraft.deleteMany({ where: { id: input.draftId, vendor_id: vendorId } });
    }
  });

  const detail = await getVendorProductDetail(vendorId, productId);
  const ctx2 = await vendorCtx(vendorId);
  await withTenantContext(ctx2, (tx) =>
    tx.product.update({ where: { id: productId }, data: { quality_score: detail.quality.score } }));
  invalidateCatalogCaches(productId);
  return detail;
}

/** Keep the legacy storefront JSON (products.images) in sync with product_media. */
export async function syncProductImagesJson(tx: Tx, productId: number) {
  const media = await tx.productMedia.findMany({
    where: { product_id: productId }, orderBy: [{ is_primary: 'desc' }, { position: 'asc' }, { id: 'asc' }],
  });
  const images = media.filter((m) => m.type === 'image').map((m) => m.url);
  const videos = media.filter((m) => m.type === 'video').map((m) => m.url);
  await tx.product.update({
    where: { id: productId },
    data: { images: { images, videos } as Prisma.InputJsonValue },
  });
  // The product image JSON drives storefront order and the visual-search cover;
  // re-index (or remove the old hash) after this media mutation commits.
  scheduleVisualIndex(productId, images);
  return { images, videos };
}

// ---------------------------------------------------------------------------
// Publishing workflow
// ---------------------------------------------------------------------------
export async function validateForPublish(vendorId: number, productId: number): Promise<{ ok: boolean; missing: string[] }> {
  const { product } = await getVendorProductDetail(vendorId, productId);
  const missing: string[] = [];
  if (!product.name || product.name.trim().length < 2) missing.push('Product name is required.');
  if (!(Number(product.price) > 0)) missing.push('A price greater than zero is required.');
  if (!product.category_id) missing.push('Select a category.');
  const imageCount = Math.max(
    product.media.filter((m) => m.type === 'image').length,
    ((product.images as { images?: string[] } | null)?.images ?? []).length,
  );
  if (product.product_type !== 'SERVICE' && imageCount < 1) missing.push('Add at least one product image.');
  if (product.product_type === 'DIGITAL' && !product.digital_product?.file_url) missing.push('Upload the downloadable file for this digital product.');
  if (product.category_id) {
    const defs = await getCategoryAttributes(product.category_id);
    for (const d of defs.filter((x) => x.is_required)) {
      const filled = product.attributes.some((a) => a.name.toLowerCase() === d.name.toLowerCase() && a.value.trim());
      if (!filled) missing.push(`Specification "${d.name}" is required for this category.`);
    }
  }
  return { ok: missing.length === 0, missing };
}

export type PublishAction = 'save_draft' | 'submit_review' | 'publish_now' | 'schedule' | 'unpublish' | 'archive';

export async function publishAction(vendorId: number, productId: number, action: PublishAction, opts: { scheduledAt?: string; note?: string } = {}) {
  const ctx = await vendorCtx(vendorId);
  const limits = await getPostingLimits();
  return withTenantContext(ctx, async (tx) => {
    const product = await ownedProduct(tx, productId, vendorId);
    const from = product.status;
    let to: string;
    let scheduledAt: Date | null = product.scheduled_at;
    switch (action) {
      case 'save_draft': to = 'DRAFT'; break;
      case 'submit_review': {
        const check = await validateForPublish(vendorId, productId);
        if (!check.ok) throw createError(400, 'NOT_READY', check.missing.join(' '));
        to = 'PENDING_REVIEW'; break;
      }
      case 'publish_now': {
        const check = await validateForPublish(vendorId, productId);
        if (!check.ok) throw createError(400, 'NOT_READY', check.missing.join(' '));
        if (limits.requireApproval && from !== 'APPROVED' && from !== 'ACTIVE' && from !== 'PUBLISHED') {
          to = 'PENDING_REVIEW';
        } else to = 'ACTIVE';
        break;
      }
      case 'schedule': {
        const check = await validateForPublish(vendorId, productId);
        if (!check.ok) throw createError(400, 'NOT_READY', check.missing.join(' '));
        if (!opts.scheduledAt || new Date(opts.scheduledAt) <= new Date()) throw createError(400, 'INVALID_SCHEDULE', 'Choose a future date and time for publication.');
        scheduledAt = new Date(opts.scheduledAt);
        to = 'SCHEDULED'; break;
      }
      case 'unpublish': to = 'INACTIVE'; break;
      case 'archive': to = 'ARCHIVED'; break;
      default: throw createError(400, 'INVALID_ACTION', `Unknown action ${action}`);
    }
    const { needsReview } = await import('./mobility.service.js');
    if (await needsReview(tx, productId, from, to)) to = 'PENDING_REVIEW';
    if (from !== to && !canTransitionStatus(from, to)) {
      throw createError(400, 'INVALID_TRANSITION', `A product in state ${from} cannot move to ${to}.`);
    }
    const updated = await tx.product.update({
      where: { id: productId },
      data: {
        status: to as never, scheduled_at: to === 'SCHEDULED' ? scheduledAt : null,
        ...(to === 'ACTIVE' ? { published_at: new Date() } : {}),
      },
    });
    await tx.productStatusHistory.create({
      data: withTenantId({ product_id: productId, from_status: from as never, to_status: to as never, changed_by: vendorId, note: opts.note ?? `Vendor action: ${action}` }),
    });
    await appendRealtimeEvent(tx, {
      eventType: 'product.updated', entityType: 'product', entityId: productId,
      userIds: [vendorId], roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      publicAudience: to === 'ACTIVE' || from === 'ACTIVE',
      payload: { version: updated.updated_at.toISOString(), status: to },
    });
    invalidateCatalogCaches(productId);
    return { product: updated, routedToReview: action === 'publish_now' && to === 'PENDING_REVIEW' };
  });
}

/** Scheduled-publication sweep (called by the job runner; idempotent). */
export async function publishDueScheduledProducts(now = new Date()): Promise<{ published: number }> {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const due = await tx.product.findMany({
      where: { status: 'SCHEDULED', scheduled_at: { lte: now } },
      select: { id: true, vendor_id: true, name: true }, take: 200,
    });
    let published = 0;
    const { supplierNeedsReview } = await import('./supplier.service.js');
    for (const p of due) {
      // A supplier who lost verification since scheduling goes back to review.
      if (await supplierNeedsReview(tx, p.vendor_id, 'SCHEDULED', 'ACTIVE')) {
        const held = await tx.product.updateMany({ where: { id: p.id, status: 'SCHEDULED' }, data: { status: 'PENDING_REVIEW', scheduled_at: null } });
        if (held.count === 1) {
          await tx.productStatusHistory.create({
            data: withTenantId({ product_id: p.id, from_status: 'SCHEDULED' as never, to_status: 'PENDING_REVIEW' as never, note: 'Held for supplier review' }),
          });
        }
        continue;
      }
      const claimed = await tx.product.updateMany({
        where: { id: p.id, status: 'SCHEDULED' },
        data: { status: 'ACTIVE', published_at: now, scheduled_at: null },
      });
      if (claimed.count === 1) {
        published++;
        await tx.productStatusHistory.create({
          data: withTenantId({ product_id: p.id, from_status: 'SCHEDULED' as never, to_status: 'ACTIVE' as never, note: 'Scheduled publication' }),
        });
        void notify(p.vendor_id, {
          type: 'SYSTEM' as never, title: 'Your product is live',
          body: `"${p.name}" was published at its scheduled time.`,
          data: { productId: p.id, eventKey: `product-scheduled-live:${p.id}` },
        }).catch(() => undefined);
      }
    }
    return { published };
  });
}

// ---------------------------------------------------------------------------
// Duplicate + bulk actions
// ---------------------------------------------------------------------------
export async function duplicateProduct(vendorId: number, productId: number) {
  const { product } = await getVendorProductDetail(vendorId, productId);
  const copy = await createProduct({
    vendorId, name: `${product.name} (copy)`, description: product.description ?? undefined,
    price: Number(product.price), currency: product.currency, categoryId: product.category_id ?? undefined,
    stock: product.stock, tags: product.tags ?? [], status: 'DRAFT', productType: product.product_type as never,
  });
  const ctx = await vendorCtx(vendorId);
  await withTenantContext(ctx, async (tx) => {
    await tx.product.update({
      where: { id: copy.id },
      data: {
        subtitle: product.subtitle, short_description: product.short_description,
        manufacturer: product.manufacturer, model_number: product.model_number, condition: product.condition,
        country_of_origin: product.country_of_origin, warranty_info: product.warranty_info,
        brand_id: product.brand_id, sale_price: product.sale_price, compare_at_price: product.compare_at_price,
        cost_price: product.cost_price, wholesale_price: product.wholesale_price,
        min_order_qty: product.min_order_qty, max_order_qty: product.max_order_qty,
        tax_class: product.tax_class, tax_inclusive: product.tax_inclusive, negotiable: product.negotiable,
        images: (product.images ?? undefined) as Prisma.InputJsonValue,
        variant_options: (product.variant_options ?? undefined) as Prisma.InputJsonValue,
        // SKU/barcodes are NOT copied — they must stay unique per sellable item.
      },
    });
    for (const m of product.media) {
      await tx.productMedia.create({
        data: withTenantId({
          product_id: copy.id, url: m.url, type: m.type, alt: m.alt, position: m.position,
          is_primary: m.is_primary, size_bytes: m.size_bytes,
          variants: (m.variants ?? undefined) as Prisma.InputJsonValue,
          content_hash: m.content_hash, width: m.width, height: m.height,
        }),
      });
    }
    for (const a of product.attributes) {
      await tx.productAttribute.create({ data: withTenantId({ product_id: copy.id, name: a.name, value: a.value, is_filterable: a.is_filterable }) });
    }
    for (const v of product.variations) {
      await tx.productVariation.create({
        data: withTenantId({
          product_id: copy.id, name: v.name, attributes: v.attributes as Prisma.InputJsonValue,
          price_adjustment: v.price_adjustment, regular_price: v.regular_price, sale_price: v.sale_price,
          stock: v.stock, weight_grams: v.weight_grams, length_cm: v.length_cm, width_cm: v.width_cm,
          height_cm: v.height_cm, image_url: v.image_url, is_active: v.is_active, // variation SKU not copied (unique)
        }),
      });
    }
    for (const r of product.pricing_rules) {
      await tx.productPricingRule.create({
        data: withTenantId({ product_id: copy.id, rule_type: r.rule_type, min_qty: r.min_qty, max_qty: r.max_qty, price: r.price, currency: r.currency }),
      });
    }
    if (product.shipping_profile) {
      const s = product.shipping_profile;
      await tx.productShippingProfile.create({
        data: withTenantId({
          product_id: copy.id, weight_grams: s.weight_grams, length_cm: s.length_cm, width_cm: s.width_cm,
          height_cm: s.height_cm, ship_class: s.ship_class, package_type: s.package_type,
          hazmat: s.hazmat, temperature_sensitive: s.temperature_sensitive,
        }),
      });
    }
    if (product.seo) {
      const s = product.seo;
      await tx.productSeo.create({
        data: withTenantId({
          product_id: copy.id, seo_title: s.seo_title, seo_description: s.seo_description,
          canonical_url: s.canonical_url, meta_keywords: s.meta_keywords, og_title: s.og_title,
          og_description: s.og_description, og_image: s.og_image, // slug not copied (unique)
        }),
      });
    }
  });
  return getVendorProductDetail(vendorId, copy.id);
}

export type BulkAction =
  | { kind: 'archive' } | { kind: 'delete' } | { kind: 'activate' } | { kind: 'draft' }
  | { kind: 'price_percent'; percent: number }
  | { kind: 'stock_set'; quantity: number } | { kind: 'stock_adjust'; delta: number }
  | { kind: 'category'; categoryId: number };

export async function bulkAction(vendorId: number, productIds: number[], action: BulkAction) {
  const ids = [...new Set(productIds)].slice(0, 500);
  if (!ids.length) throw createError(400, 'NO_PRODUCTS', 'Select at least one product.');
  const ctx = await vendorCtx(vendorId);
  const alertQueue: Array<{ id: number; previousStock: number; newStock: number; previousPrice: number; newPrice: number }> = [];
  const summary = await withTenantContext(ctx, async (tx) => {
    const owned = await tx.product.findMany({ where: { id: { in: ids }, vendor_id: vendorId }, select: { id: true, price: true, stock: true, status: true } });
    const ownedIds = owned.map((p) => p.id);
    let affected = 0;
    switch (action.kind) {
      case 'archive':
        affected = (await tx.product.updateMany({ where: { id: { in: ownedIds } }, data: { status: 'ARCHIVED' } })).count; break;
      case 'delete':
        // Soft delete (matches product.service.deleteProduct) — orders/history stay intact.
        affected = (await tx.product.updateMany({ where: { id: { in: ownedIds } }, data: { status: 'INACTIVE' } })).count; break;
      case 'draft':
        affected = (await tx.product.updateMany({ where: { id: { in: ownedIds } }, data: { status: 'DRAFT' } })).count; break;
      case 'activate': {
        for (const p of owned) {
          const check = await validateForPublish(vendorId, p.id);
          if (!check.ok) continue;
          // Bulk activation must not skip marketplace review.
          const { needsReview } = await import('./mobility.service.js');
          if (await needsReview(tx, p.id, p.status, 'ACTIVE')) continue;
          await tx.product.update({ where: { id: p.id }, data: { status: 'ACTIVE', published_at: new Date() } });
          affected++;
        }
        break;
      }
      case 'category': {
        const cat = await withFreshTenantContext(catalogPlatformContext(), (ctxTx) =>
          ctxTx.productCategory.findUnique({ where: { id: action.categoryId } }));
        if (!cat) throw createError(400, 'INVALID_CATEGORY', 'Category does not exist');
        affected = (await tx.product.updateMany({ where: { id: { in: ownedIds } }, data: { category_id: action.categoryId } })).count; break;
      }
      case 'price_percent': {
        if (!(action.percent > -100 && action.percent <= 1000)) throw createError(400, 'INVALID_PERCENT', 'Percent must be between -100 and 1000.');
        for (const p of owned) {
          const prevPrice = Number(p.price);
          const next = Math.round(prevPrice * (1 + action.percent / 100) * 100) / 100;
          if (next <= 0) continue;
          await tx.product.update({ where: { id: p.id }, data: { price: next } });
          await tx.productPriceHistory.create({
            data: withTenantId({ product_id: p.id, old_price: p.price, new_price: next, reason: `Bulk ${action.percent}% adjustment`, changed_by: vendorId }),
          });
          if (next < prevPrice) {
            alertQueue.push({ id: p.id, previousStock: p.stock ?? 0, newStock: p.stock ?? 0, previousPrice: prevPrice, newPrice: next });
          }
          affected++;
        }
        break;
      }
      case 'stock_set':
      case 'stock_adjust': {
        for (const p of owned) {
          const inv = await tx.productInventory.findUnique({ where: { product_id: p.id } });
          const before = inv?.quantity ?? 0;
          const prevAvail = inv?.available ?? p.stock ?? 0;
          const next = action.kind === 'stock_set' ? action.quantity : Math.max(0, before + action.delta);
          const reserved = inv?.reserved ?? 0; const damaged = inv?.damaged ?? 0;
          const available = Math.max(0, next - reserved - damaged);
          if (inv) await tx.productInventory.update({ where: { product_id: p.id }, data: { quantity: next, available } });
          else await tx.productInventory.create({ data: withTenantId({ product_id: p.id, quantity: next, available }) });
          await tx.productInventoryTransaction.create({
            data: withTenantId({ product_id: p.id, type: 'ADJUSTMENT', quantity: next, balance_before: before, balance_after: next, note: 'Bulk stock update' }),
          });
          await tx.product.update({ where: { id: p.id }, data: { stock: available } });
          if (prevAvail <= 0 && available > 0) {
            alertQueue.push({ id: p.id, previousStock: prevAvail, newStock: available, previousPrice: Number(p.price), newPrice: Number(p.price) });
          }
          affected++;
        }
        break;
      }
    }
    for (const id of ownedIds) invalidateCatalogCaches(id);
    return { requested: ids.length, owned: ownedIds.length, affected };
  });
  for (const item of alertQueue) {
    void dispatchProductAlerts(item.id, item).catch(() => undefined);
  }
  return summary;
}

// ---------------------------------------------------------------------------
// Drafts (DB-backed autosave)
// ---------------------------------------------------------------------------
export async function saveDraft(vendorId: number, input: { draftId?: number; productId?: number; title?: string; step?: number; payload: Record<string, unknown> }) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    if (input.draftId) {
      const existing = await tx.productDraft.findFirst({ where: { id: input.draftId, vendor_id: vendorId } });
      if (!existing) throw createError(404, 'NOT_FOUND', 'Draft not found');
      return tx.productDraft.update({
        where: { id: input.draftId },
        data: {
          title: input.title ?? existing.title, step: input.step ?? existing.step,
          product_id: input.productId ?? existing.product_id,
          payload: input.payload as Prisma.InputJsonValue,
        },
      });
    }
    return tx.productDraft.create({
      data: withTenantId({
        vendor_id: vendorId, product_id: input.productId ?? null,
        title: input.title ?? 'Untitled product', step: input.step ?? 0,
        payload: input.payload as Prisma.InputJsonValue,
      }),
    });
  });
}

export async function listDrafts(vendorId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, (tx) =>
    tx.productDraft.findMany({ where: { vendor_id: vendorId }, orderBy: { updated_at: 'desc' }, take: 50 }));
}

export async function getDraft(vendorId: number, draftId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const draft = await tx.productDraft.findFirst({ where: { id: draftId, vendor_id: vendorId } });
    if (!draft) throw createError(404, 'NOT_FOUND', 'Draft not found');
    return draft;
  });
}

export async function deleteDraft(vendorId: number, draftId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const result = await tx.productDraft.deleteMany({ where: { id: draftId, vendor_id: vendorId } });
    if (!result.count) throw createError(404, 'NOT_FOUND', 'Draft not found');
    return { deleted: true };
  });
}

// ---------------------------------------------------------------------------
// Media library + per-product media operations
// ---------------------------------------------------------------------------
export async function mediaLibrary(vendorId: number, query: { page?: number; limit?: number; search?: string; type?: string }) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 30));
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const mine = await tx.product.findMany({ where: { vendor_id: vendorId }, select: { id: true, name: true } });
    const nameBy = new Map(mine.map((p) => [p.id, p.name]));
    const where: Record<string, unknown> = { product_id: { in: mine.map((p) => p.id) } };
    if (query.type) where.type = query.type;
    if (query.search) where.OR = [{ alt: { contains: query.search, mode: 'insensitive' } }, { url: { contains: query.search } }];
    const [items, total] = await Promise.all([
      tx.productMedia.findMany({ where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit }),
      tx.productMedia.count({ where }),
    ]);
    return {
      items: items.map((m) => ({ ...m, productName: nameBy.get(m.product_id) ?? null })),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });
}

export async function reorderMedia(vendorId: number, productId: number, orderedMediaIds: number[], primaryMediaId?: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    await ownedProduct(tx, productId, vendorId);
    for (const [index, id] of orderedMediaIds.entries()) {
      await tx.productMedia.updateMany({
        where: { id, product_id: productId },
        data: { position: index, ...(primaryMediaId !== undefined ? { is_primary: id === primaryMediaId } : {}) },
      });
    }
    await syncProductImagesJson(tx, productId);
    invalidateCatalogCaches(productId);
    return tx.productMedia.findMany({ where: { product_id: productId }, orderBy: [{ position: 'asc' }, { id: 'asc' }] });
  });
}

export async function updateMedia(vendorId: number, mediaId: number, input: { alt?: string; isPrimary?: boolean; url?: string }) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const media = await tx.productMedia.findUnique({ where: { id: mediaId } });
    if (!media) throw createError(404, 'NOT_FOUND', 'Media not found');
    await ownedProduct(tx, media.product_id, vendorId);
    if (input.isPrimary) {
      await tx.productMedia.updateMany({ where: { product_id: media.product_id }, data: { is_primary: false } });
    }
    const updated = await tx.productMedia.update({
      where: { id: mediaId },
      data: {
        ...(input.alt !== undefined ? { alt: input.alt } : {}),
        ...(input.url !== undefined ? { url: input.url } : {}),
        ...(input.isPrimary !== undefined ? { is_primary: input.isPrimary } : {}),
      },
    });
    await syncProductImagesJson(tx, media.product_id);
    invalidateCatalogCaches(media.product_id);
    return updated;
  });
}

export async function deleteMedia(vendorId: number, mediaId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const media = await tx.productMedia.findUnique({ where: { id: mediaId } });
    if (!media) throw createError(404, 'NOT_FOUND', 'Media not found');
    await ownedProduct(tx, media.product_id, vendorId);
    await tx.productMedia.delete({ where: { id: mediaId } });
    await syncProductImagesJson(tx, media.product_id);
    invalidateCatalogCaches(media.product_id);
    return { deleted: true };
  });
}

// ---------------------------------------------------------------------------
// Transaction-safe inventory adjustment (no overselling under concurrency)
// ---------------------------------------------------------------------------
export async function safeAdjustInventory(
  vendorId: number, productId: number,
  input: { type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'RETURN' | 'DAMAGED' | 'RESERVED' | 'UNRESERVED'; quantity: number; note?: string; reference?: string; lowStockThreshold?: number },
) {
  if (!Number.isInteger(input.quantity) || input.quantity < 0) throw createError(400, 'INVALID_QUANTITY', 'Quantity must be a whole number of 0 or more.');
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const product = await ownedProduct(tx, productId, vendorId);
    let inv = await tx.productInventory.findUnique({ where: { product_id: productId } });
    if (!inv) {
      inv = await tx.productInventory.create({
        data: withTenantId({ product_id: productId, quantity: product.stock ?? 0, available: product.stock ?? 0 }),
      });
    }
    const q = input.quantity;
    let claim: { count: number };
    // Conditional single-statement updates: two concurrent OUTs cannot both
    // succeed past the available balance (the WHERE guard is evaluated by
    // Postgres under the row lock taken by UPDATE).
    switch (input.type) {
      case 'IN':
      case 'RETURN':
        claim = await tx.productInventory.updateMany({
          where: { product_id: productId },
          data: { quantity: { increment: q }, available: { increment: q } },
        }); break;
      case 'OUT':
        claim = await tx.productInventory.updateMany({
          where: { product_id: productId, available: { gte: q } },
          data: { quantity: { decrement: q }, available: { decrement: q } },
        }); break;
      case 'DAMAGED':
        claim = await tx.productInventory.updateMany({
          where: { product_id: productId, available: { gte: q } },
          data: { quantity: { decrement: q }, available: { decrement: q }, damaged: { increment: q } },
        }); break;
      case 'RESERVED':
        claim = await tx.productInventory.updateMany({
          where: { product_id: productId, available: { gte: q } },
          data: { reserved: { increment: q }, available: { decrement: q } },
        }); break;
      case 'UNRESERVED':
        claim = await tx.productInventory.updateMany({
          where: { product_id: productId, reserved: { gte: q } },
          data: { reserved: { decrement: q }, available: { increment: q } },
        }); break;
      case 'ADJUSTMENT':
        claim = await tx.productInventory.updateMany({
          where: { product_id: productId },
          data: { quantity: q, available: Math.max(0, q - inv.reserved - inv.damaged) },
        }); break;
      default:
        throw createError(400, 'INVALID_TYPE', `Unknown inventory movement ${input.type}`);
    }
    if (claim.count !== 1) throw createError(409, 'INSUFFICIENT_STOCK', 'Not enough available stock for this movement (it may have just changed — refresh and retry).');
    const after = await tx.productInventory.findUnique({ where: { product_id: productId } });
    await tx.productInventoryTransaction.create({
      data: withTenantId({
        product_id: productId, type: input.type, quantity: q,
        balance_before: inv.quantity, balance_after: after!.quantity,
        reference: input.reference ?? null, note: input.note ?? null,
      }),
    });
    if (input.lowStockThreshold !== undefined) {
      await tx.productInventory.update({ where: { product_id: productId }, data: { low_stock_threshold: input.lowStockThreshold } });
    }
    await tx.product.update({ where: { id: productId }, data: { stock: after!.available } });
    invalidateCatalogCaches(productId);
    const updatedInv = await tx.productInventory.findUnique({ where: { product_id: productId } });
    return { updatedInv, previousStock: inv.available ?? product.stock ?? 0, price: Number(product.price) };
  }).then(({ updatedInv, previousStock, price }) => {
    if (previousStock <= 0 && (updatedInv?.available ?? 0) > 0) {
      void dispatchProductAlerts(productId, {
        previousStock,
        newStock: updatedInv!.available,
        previousPrice: price,
        newPrice: price,
      }).catch(() => undefined);
    }
    return updatedInv;
  });
}

// ---------------------------------------------------------------------------
// Analytics + reviews (vendor-private)
// ---------------------------------------------------------------------------
export async function vendorAnalytics(vendorId: number, opts: { from?: string; to?: string; productId?: number }) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const products = await tx.product.findMany({
      where: { vendor_id: vendorId, ...(opts.productId ? { id: opts.productId } : {}) },
      select: { id: true, name: true, sales_count: true, average_rating: true, rating_count: true, price: true },
    });
    const ids = products.map((p) => p.id);
    if (!ids.length) return { totals: { views: 0, addToCart: 0, purchases: 0, revenue: 0, unitsSold: 0, conversionRate: 0 }, products: [], dailyViews: [] };
    const from = opts.from ? new Date(opts.from) : new Date(Date.now() - 30 * 86400_000);
    const to = opts.to ? new Date(opts.to) : new Date();
    const [analytics, orderItems, views] = await Promise.all([
      tx.productAnalytics.findMany({ where: { product_id: { in: ids } } }),
      tx.orderItem.findMany({
        where: { product_id: { in: ids }, order: { created_at: { gte: from, lte: to } } },
        select: { product_id: true, quantity: true, total_price: true },
      }).catch(() => [] as Array<{ product_id: number; quantity: number; total_price: Prisma.Decimal }>),
      tx.productView.findMany({ where: { product_id: { in: ids }, created_at: { gte: from, lte: to } }, select: { created_at: true } }),
    ]);
    const anaBy = new Map(analytics.map((a) => [a.product_id, a]));
    const salesBy = new Map<number, { units: number; revenue: number }>();
    for (const item of orderItems) {
      const cur = salesBy.get(item.product_id) ?? { units: 0, revenue: 0 };
      cur.units += item.quantity; cur.revenue += Number(item.total_price);
      salesBy.set(item.product_id, cur);
    }
    const perProduct = products.map((p) => {
      const a = anaBy.get(p.id);
      const s = salesBy.get(p.id) ?? { units: p.sales_count, revenue: 0 };
      const viewsCount = a?.views ?? 0;
      return {
        productId: p.id, name: p.name, views: viewsCount, clicks: a?.clicks ?? 0,
        addToCart: a?.add_to_cart ?? 0, purchases: a?.purchases ?? 0,
        revenue: Number(a?.revenue ?? s.revenue), unitsSold: s.units,
        conversionRate: viewsCount > 0 ? Math.round(((a?.purchases ?? 0) / viewsCount) * 10000) / 100 : 0,
        rating: p.average_rating, ratingCount: p.rating_count,
      };
    }).sort((a, b) => b.views - a.views);
    const daily = new Map<string, number>();
    for (const v of views) {
      const day = v.created_at.toISOString().slice(0, 10);
      daily.set(day, (daily.get(day) ?? 0) + 1);
    }
    return {
      totals: {
        views: perProduct.reduce((s, p) => s + p.views, 0),
        addToCart: perProduct.reduce((s, p) => s + p.addToCart, 0),
        purchases: perProduct.reduce((s, p) => s + p.purchases, 0),
        revenue: perProduct.reduce((s, p) => s + p.revenue, 0),
        unitsSold: perProduct.reduce((s, p) => s + p.unitsSold, 0),
        conversionRate: 0,
      },
      products: perProduct,
      dailyViews: [...daily.entries()].sort().map(([date, count]) => ({ date, count })),
    };
  });
}

export async function vendorReviews(vendorId: number, query: { page?: number; limit?: number; productId?: number }) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(100, Math.max(1, query.limit ?? 20));
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const mine = await tx.product.findMany({ where: { vendor_id: vendorId }, select: { id: true, name: true } });
    const nameBy = new Map(mine.map((p) => [p.id, p.name]));
    const where = { product_id: { in: query.productId ? [query.productId] : mine.map((p) => p.id) } };
    const [items, total, rawQuestions] = await Promise.all([
      tx.review.findMany({
        where, orderBy: { created_at: 'desc' }, skip: (page - 1) * limit, take: limit,
        include: { user: { select: { id: true, first_name: true, last_name: true } } },
      }),
      tx.review.count({ where }),
      tx.productQuestion.findMany({
        where,
        orderBy: { created_at: 'desc' },
        take: 50,
        include: {
          answers: {
            orderBy: [{ is_vendor: 'desc' }, { created_at: 'asc' }],
          },
        },
      }),
    ]);
    const qaUserIds = Array.from(
      new Set([
        ...rawQuestions.map((q) => q.user_id),
        ...rawQuestions.flatMap((q) => q.answers.map((a) => a.user_id)),
      ]),
    );
    const qaUsers = qaUserIds.length
      ? await tx.user.findMany({
          where: { id: { in: qaUserIds } },
          select: { id: true, first_name: true, last_name: true },
        })
      : [];
    const qaUserById = new Map(qaUsers.map((u) => [u.id, u]));
    return {
      items: items.map((r) => ({ ...r, productName: nameBy.get(r.product_id) ?? null })),
      questions: rawQuestions.map((q) => ({
        id: q.id,
        product_id: q.product_id,
        productName: nameBy.get(q.product_id) ?? null,
        question: q.question,
        is_answered: q.is_answered,
        created_at: q.created_at,
        user: qaUserById.get(q.user_id) ?? null,
        answers: q.answers.map((a) => ({
          id: a.id,
          answer: a.answer,
          is_vendor: a.is_vendor,
          is_official: a.is_vendor,
          created_at: a.created_at,
          user: qaUserById.get(a.user_id) ?? null,
        })),
      })),
      meta: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  });
}

export async function replyToReview(vendorId: number, reviewId: number, reply: string) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    const review = await tx.review.findUnique({ where: { id: reviewId }, include: { product: { select: { vendor_id: true } } } });
    if (!review) throw createError(404, 'NOT_FOUND', 'Review not found');
    if (review.product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only reply to reviews of your own products');
    return tx.review.update({ where: { id: reviewId }, data: { vendor_reply: reply, vendor_replied_at: new Date() } });
  });
}

// ---------------------------------------------------------------------------
// Promotion requests (fulfilled through existing merchandising systems)
// ---------------------------------------------------------------------------
export async function createPromotionRequest(vendorId: number, input: { productId: number; kind: string; note?: string; startsAt?: string; endsAt?: string }) {
  if (!['FEATURED', 'FLASH_SALE', 'SPONSORED'].includes(input.kind)) throw createError(400, 'INVALID_KIND', 'Kind must be FEATURED, FLASH_SALE or SPONSORED.');
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, async (tx) => {
    await ownedProduct(tx, input.productId, vendorId);
    const open = await tx.productPromotionRequest.findFirst({ where: { product_id: input.productId, kind: input.kind, status: 'PENDING' } });
    if (open) throw createError(409, 'REQUEST_OPEN', 'A pending request of this type already exists for this product.');
    return tx.productPromotionRequest.create({
      data: withTenantId({
        product_id: input.productId, vendor_id: vendorId, kind: input.kind, note: input.note ?? null,
        starts_at: input.startsAt ? new Date(input.startsAt) : null, ends_at: input.endsAt ? new Date(input.endsAt) : null,
      }),
    });
  });
}

export async function listPromotionRequests(vendorId: number) {
  const ctx = await vendorCtx(vendorId);
  return withTenantContext(ctx, (tx) =>
    tx.productPromotionRequest.findMany({
      where: { vendor_id: vendorId }, orderBy: { created_at: 'desc' }, take: 100,
      include: { product: { select: { id: true, name: true } } },
    }));
}
