import type { Product, ProductShippingRule, ProductVariation } from '@/types/product.types';

// ============================================================
// Pure helpers for the product detail page. No React, no I/O: every value
// shown to a customer is derived from a vendor-supplied field or returned as
// null, so nothing on the page is invented (no discounts, no reference
// prices, no delivery dates the marketplace did not record).
// ============================================================

/**
 * Unit price of one variation. Mirrors the server's checkout rule for variant
 * lines: variation sale price, else its regular price, else the base price plus
 * the variation's adjustment.
 */
export function variationUnitPrice(variation: ProductVariation, basePrice: number): number {
  const sale = variation.sale_price == null ? NaN : Number(variation.sale_price);
  if (Number.isFinite(sale) && sale > 0) return sale;
  const regular = variation.regular_price == null ? NaN : Number(variation.regular_price);
  if (Number.isFinite(regular) && regular > 0) return regular;
  return basePrice + (Number(variation.price_adjustment) || 0);
}

/**
 * Stock available for the current choice. With variations, nothing counts as
 * available until one is chosen: the catalogue total is not any one variant's stock.
 */
export function availableStockFor(
  product: Pick<Product, 'stock' | 'variations'>,
  selected: ProductVariation | null | undefined,
): { stock: number; needsSelection: boolean } {
  const hasVariations = Boolean(product.variations?.length);
  if (hasVariations && !selected) return { stock: 0, needsSelection: true };
  if (selected) return { stock: Math.max(0, Number(selected.stock) || 0), needsSelection: false };
  return { stock: Math.max(0, Number(product.stock) || 0), needsSelection: false };
}

/** Customer-facing stock line for one variation chip. */
export function variationStockLabel(stock: number): string {
  if (stock <= 0) return 'Out of stock';
  if (stock <= 5) return `Only ${stock} left`;
  return 'In stock';
}

const CONDITION_LABELS: Record<string, string> = {
  NEW: 'New',
  USED: 'Used',
  REFURBISHED: 'Refurbished',
  OPEN_BOX: 'Open box',
  RECONDITIONED: 'Reconditioned',
};

/** Human label for a stored condition code, or null when unknown. */
export function conditionLabel(condition: string | null | undefined): string | null {
  if (!condition) return null;
  const key = condition.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (!key) return null;
  return CONDITION_LABELS[key] ?? key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, ' ');
}

const ZONE_LABELS: Record<string, string> = {
  local: 'Local',
  regional: 'Regional',
  national: 'Nationwide',
  international: 'International',
};

export function shippingZoneLabel(zone: string): string {
  return ZONE_LABELS[zone] ?? zone.charAt(0).toUpperCase() + zone.slice(1).replace(/_/g, ' ');
}

/** Delivery window text, e.g. "2–5 days", or null when the vendor set none. */
export function deliveryWindowLabel(min: number | null | undefined, max: number | null | undefined): string | null {
  const lo = Number.isFinite(Number(min)) && min != null ? Number(min) : null;
  const hi = Number.isFinite(Number(max)) && max != null ? Number(max) : null;
  if (lo == null && hi == null) return null;
  if (lo != null && hi != null && hi !== lo) return `${lo}–${hi} days`;
  const single = (hi ?? lo) as number;
  return single === 1 ? '1 day' : `${single} days`;
}

/**
 * The shipping facts a vendor recorded for one zone, as plain strings for the
 * buy box. Amounts are returned numerically so the caller formats currency.
 */
export function shippingRuleFacts(rule: ProductShippingRule): {
  zone: string;
  baseRate: number;
  perKgRate: number;
  freeThreshold: number | null;
  delivery: string | null;
} {
  const freeThreshold = rule.free_threshold == null ? null : Number(rule.free_threshold);
  return {
    zone: shippingZoneLabel(rule.zone),
    baseRate: Number(rule.base_rate) || 0,
    perKgRate: Number(rule.per_kg_rate) || 0,
    freeThreshold: freeThreshold != null && Number.isFinite(freeThreshold) && freeThreshold > 0 ? freeThreshold : null,
    delivery: deliveryWindowLabel(rule.delivery_min, rule.delivery_max),
  };
}

/** Days a listing has been on sale, used for a "New arrival" badge only. */
export function isNewArrival(createdAt: string | null | undefined, now: Date, windowDays = 30): boolean {
  if (!createdAt) return false;
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return false;
  const ageMs = now.getTime() - created;
  return ageMs >= 0 && ageMs <= windowDays * 24 * 60 * 60 * 1000;
}

/** The primary GS1 barcode (EAN/UPC/GTIN) a vendor recorded, if any. */
export function primaryGtin(barcodes: Product['barcodes']): string | null {
  const gs1 = new Set(['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'GTIN_14']);
  const list = (barcodes ?? []).filter((b) => gs1.has(b.format));
  return (list.find((b) => b.is_primary) ?? list[0])?.code ?? null;
}

/**
 * Gallery input: product photos, then each variation's own photo (so choosing
 * a colour can show it), de-duplicated. Videos stay separate.
 */
export function galleryMediaInput(product: Pick<Product, 'media' | 'images' | 'variations' | 'videos'>): {
  images: string[];
  videos: string[];
} {
  const primary = product.media?.length
    ? product.media.map((m) => m.url)
    : (product.images?.images ?? []);
  const variationPhotos = (product.variations ?? []).map((v) => v.image_url ?? '');
  const images = [...new Set([...primary, ...variationPhotos].map((url) => (url ?? '').trim()).filter(Boolean))];
  const videos = [...new Set((product.videos ?? []).map((v) => v.url).filter(Boolean))];
  return { images, videos };
}

/** Index of a variation's photo within the gallery, or -1. */
export function galleryIndexOf(images: string[], src: string | null | undefined): number {
  if (!src) return -1;
  return images.indexOf(src.trim());
}
