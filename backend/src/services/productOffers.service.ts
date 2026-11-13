import { withTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { catalogPlatformContext, enrichWithFlashSales } from './storefront.service.js';

// ============================================================
// "Other sellers" — competing offers for the same product.
//
// Two listings are offers for the same product only when they share a
// verified identity signal:
//   • GTIN — the same GS1 barcode (EAN/UPC/GTIN) on both listings, or
//   • BRAND_MODEL — the same brand AND the same model number (normalised).
// Titles, categories and tags are never used: they match unrelated products.
// Vendor-owned duplicates, demo listings and inactive listings are excluded,
// and each offer carries its own vendor, stock, condition and price. Offer
// rows are never merged: every vendor keeps its own product id.
//
// Price is the amount checkout charges for the listing (flash-sale aware),
// not a sale price that checkout would ignore.
// ============================================================

/** Barcode formats that are globally unique GS1 identifiers. */
export const GS1_BARCODE_FORMATS = new Set(['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'GTIN_14']);

export type OfferMatchBasis = 'GTIN' | 'BRAND_MODEL';

export interface OfferIdentity {
  vendor_id: number;
  brand_id: number | null;
  model_number: string | null;
  /** Digits-only GS1 codes attached to the listing. */
  gtins: string[];
}

/** Normalise a manufacturer model number for comparison. Too-short values are not identifiers. */
export function normalizeModelNumber(value: string | null | undefined): string | null {
  const normalised = (value ?? '').replace(/[\s-]+/g, '').toUpperCase();
  return normalised.length >= 3 ? normalised : null;
}

/** Keep only GS1 codes, digits only. */
export function gtinsFromBarcodes(barcodes: Array<{ code: string; format: string }>): string[] {
  return [...new Set(
    barcodes
      .filter((barcode) => GS1_BARCODE_FORMATS.has(barcode.format))
      .map((barcode) => barcode.code.replace(/\D/g, ''))
      .filter((code) => code.length >= 8),
  )];
}

/**
 * Why a candidate listing is an offer for the anchor product, or null when it
 * is not. Same-vendor listings are never offers (they are the vendor's own
 * product, not a competing seller).
 */
export function offerMatchBasis(anchor: OfferIdentity, candidate: OfferIdentity): OfferMatchBasis | null {
  if (anchor.vendor_id === candidate.vendor_id) return null;
  if (anchor.gtins.some((code) => candidate.gtins.includes(code))) return 'GTIN';
  const anchorModel = normalizeModelNumber(anchor.model_number);
  const candidateModel = normalizeModelNumber(candidate.model_number);
  if (anchorModel && candidateModel && anchorModel === candidateModel
    && anchor.brand_id != null && anchor.brand_id === candidate.brand_id) {
    return 'BRAND_MODEL';
  }
  return null;
}

export interface ProductOfferRow {
  id: number;
  name: string;
  slug: string | null;
  vendor_id: number;
  vendor?: { vendor_profile?: { business_name?: string | null; is_verified?: boolean } | null } | null;
  price: unknown;
  display_price?: number | null;
  currency: string | null;
  condition: string | null;
  stock: number;
  images?: unknown;
  average_rating: unknown;
  rating_count: number;
  brand_id: number | null;
  model_number: string | null;
  barcodes: Array<{ code: string; format: string }>;
  variations: Array<{ id: number }>;
  media: Array<{ url: string }>;
  shipping_rules: Array<{ zone: string; base_rate: unknown; per_kg_rate: unknown; free_threshold: unknown; delivery_min: number | null; delivery_max: number | null }>;
}

/** Shape one matched candidate for the storefront. Pure: no I/O. */
export function presentOffer(row: ProductOfferRow, match: OfferMatchBasis) {
  const listPrice = Number(row.price);
  const displayPrice = row.display_price != null ? Number(row.display_price) : listPrice;
  const stock = Number(row.stock) || 0;
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    match,
    vendor: {
      id: row.vendor_id,
      business_name: row.vendor?.vendor_profile?.business_name ?? 'WMPC Vendor',
      is_verified: Boolean(row.vendor?.vendor_profile?.is_verified),
    },
    condition: row.condition ?? 'NEW',
    currency: (row.currency ?? 'NGN').toUpperCase(),
    price: displayPrice,
    list_price: listPrice,
    stock,
    in_stock: stock > 0,
    has_variations: row.variations.length > 0,
    image: row.media[0]?.url ?? (Array.isArray((row.images as { images?: unknown[] } | null)?.images)
      ? ((row.images as { images: unknown[] }).images[0] as string) ?? null
      : null),
    average_rating: Number(row.average_rating) || 0,
    rating_count: Number(row.rating_count) || 0,
    shipping_options: row.shipping_rules.map((rule) => ({
      zone: rule.zone,
      base_rate: Number(rule.base_rate),
      per_kg_rate: Number(rule.per_kg_rate),
      free_threshold: rule.free_threshold == null ? null : Number(rule.free_threshold),
      delivery_min: rule.delivery_min,
      delivery_max: rule.delivery_max,
    })),
  };
}

/** Order offers: verified GTIN matches first, then cheapest current price. */
export function sortOffers<T extends { match: OfferMatchBasis; price: number; id: number }>(offers: T[]): T[] {
  const rank = (match: OfferMatchBasis) => (match === 'GTIN' ? 0 : 1);
  return [...offers].sort((a, b) => rank(a.match) - rank(b.match) || a.price - b.price || a.id - b.id);
}

export const MAX_PRODUCT_OFFERS = 20;

/**
 * Other vendors' active listings for the same product. Returns [] when the
 * product has no verified identity signal (no GS1 code, no brand + model), so
 * an unidentifiable listing never shows unrelated offers.
 */
export async function listProductOffers(productId: number) {
  return withTenantContext(catalogPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const anchor = await prisma.product.findFirst({
      where: { id: productId, status: 'ACTIVE' },
      select: {
        id: true,
        vendor_id: true,
        brand_id: true,
        model_number: true,
        barcodes: { select: { code: true, format: true } },
      },
    });
    if (!anchor) throw createError(404, 'NOT_FOUND', 'Product not found');

    const anchorIdentity: OfferIdentity = {
      vendor_id: anchor.vendor_id,
      brand_id: anchor.brand_id ?? null,
      model_number: anchor.model_number ?? null,
      gtins: gtinsFromBarcodes(anchor.barcodes),
    };
    const brandModel = anchorIdentity.brand_id != null && normalizeModelNumber(anchorIdentity.model_number) != null;
    if (anchorIdentity.gtins.length === 0 && !brandModel) return [];

    // Candidates are fetched broadly (same GTIN or same brand with a model
    // number) and matched exactly in code, so normalisation of model numbers
    // is applied consistently to both sides.
    const or: Array<Record<string, unknown>> = [];
    if (anchorIdentity.gtins.length) or.push({ barcodes: { some: { code: { in: anchorIdentity.gtins } } } });
    if (brandModel) or.push({ brand_id: anchorIdentity.brand_id, model_number: { not: null } });

    const candidates = await prisma.product.findMany({
      where: {
        id: { not: productId },
        status: 'ACTIVE',
        is_demo: false,
        vendor_id: { not: anchor.vendor_id },
        OR: or,
      },
      select: {
        id: true,
        name: true,
        slug: true,
        vendor_id: true,
        price: true,
        currency: true,
        condition: true,
        stock: true,
        images: true,
        average_rating: true,
        rating_count: true,
        brand_id: true,
        model_number: true,
        vendor: { select: { vendor_profile: { select: { business_name: true, is_verified: true } } } },
        barcodes: { select: { code: true, format: true } },
        variations: { where: { is_active: true }, select: { id: true }, take: 1 },
        media: { where: { type: 'image' }, orderBy: { position: 'asc' }, take: 1, select: { url: true } },
        shipping_rules: {
          where: { is_active: true },
          orderBy: { zone: 'asc' },
          select: { zone: true, base_rate: true, per_kg_rate: true, free_threshold: true, delivery_min: true, delivery_max: true },
        },
      },
      take: 200,
    });

    const matched: Array<{ row: ProductOfferRow; match: OfferMatchBasis }> = [];
    for (const candidate of candidates as unknown as ProductOfferRow[]) {
      const match = offerMatchBasis(anchorIdentity, {
        vendor_id: candidate.vendor_id,
        brand_id: candidate.brand_id,
        model_number: candidate.model_number,
        gtins: gtinsFromBarcodes(candidate.barcodes),
      });
      if (match) matched.push({ row: candidate, match });
    }
    if (matched.length === 0) return [];

    const priced = await enrichWithFlashSales(matched.map(({ row }) => ({ ...row } as unknown as Record<string, unknown>)));
    const offers = priced.map((row, index) => presentOffer(row as unknown as ProductOfferRow, matched[index].match));
    return sortOffers(offers).slice(0, MAX_PRODUCT_OFFERS);
  });
}
