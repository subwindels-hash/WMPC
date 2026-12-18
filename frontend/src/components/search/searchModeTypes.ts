import type { Product } from '@/types/product.types';

/**
 * Shared contracts for the unified search surface.
 *
 * Every mode (text, voice, image, barcode, AI) resolves through the same
 * backend catalogue pipeline, so every mode renders the SAME result schema.
 * These mirrors of the API types keep the five panels honest: a panel can only
 * render fields the backend actually returns.
 */

export interface UnifiedMetaPage {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface UnifiedSearchPayload {
  query: string;
  products: Product[];
  services: Product[];
  vendors?: Array<{ id: number; name: string; logo_url?: string | null; is_verified?: boolean; vendor_type?: string; what_are_you_selling?: string; store_url?: string; product_count?: number }>;
  meta: { products: UnifiedMetaPage; services: UnifiedMetaPage; total: number };
}

export interface VoiceSearchPayload {
  transcript: { text: string; provider: string; language?: string };
  /** True when this response only transcribed recorded audio for shopper review. */
  transcriptionOnly?: boolean;
  results?: UnifiedSearchPayload;
  /** Flat list kept for existing mobile builds. */
  items?: Product[];
}

export interface ImageMatch {
  product: Product;
  similarity: number;
  matchedOn: 'visual-hash' | 'ocr-text' | 'image-content';
}

export interface ImageSearchPayload {
  queryHash: string;
  matches: ImageMatch[];
  recognition: { query: string; model: string } | null;
  ocr: { text: string; terms: string[]; provider: string } | null;
  ocrAvailable: boolean;
  image: { type: string; width: number; height: number; metadataStripped: boolean; bytes: number };
  index: { indexedProducts: number; activeProducts: number };
  notice?: string;
  retention: string;
}

/** One listing as the barcode lookup returns it (a narrower product shape). */
export interface BarcodeProductMatch {
  id: number;
  name: string;
  slug?: string | null;
  price: number | string;
  currency: string;
  product_type?: string;
  stock?: number;
  status?: string;
  image?: string | null;
  average_rating?: number | string;
  rating_count?: number;
  vendor?: { id: number; name: string; is_verified?: boolean } | null;
  category?: { id: number; name: string } | null;
  url: string;
}

export interface BarcodeQrInfo {
  kind: string;
  /** Mirrors the server's read-only QR classification actions. */
  action: 'OPEN_LISTING' | 'SEARCH_CATALOG' | 'VIEW_MY_TICKETS' | 'VIEW_MY_GIFT_CARDS' | 'SHOW_CONTENT' | 'COPY' | 'NONE';
  warning?: string;
  note?: string;
  path?: string;
  label?: string;
  /** The classifier calls this `display`; `text` is kept for older clients. */
  display?: string;
  text?: string;
  entityId?: number;
  entityType?: 'product' | 'service' | 'store';
  searchTerms?: string[];
}

export interface BarcodeLookupPayload {
  code: string;
  scannedValue: string;
  format: string;
  matchedBy: 'barcode' | 'sku' | 'serial' | 'qr-listing' | 'qr-text' | null;
  found: boolean;
  product: BarcodeProductMatch | null;
  additionalMatches: BarcodeProductMatch[];
  alternatives: BarcodeProductMatch[];
  qr: BarcodeQrInfo | null;
  message: string;
  analyticsLabel: string;
}

export interface BarcodeDecodePayload {
  codes: Array<{ text: string; format: string; symbology?: string; valid?: boolean }>;
  decoded: boolean;
  message?: string;
  engine: string;
  lookup: BarcodeLookupPayload | null;
  retention: string;
}

/** Adapts the barcode match shape onto the shared Product card. */
export function barcodeMatchToProduct(match: BarcodeProductMatch): Product {
  return {
    id: match.id,
    name: match.name,
    slug: match.slug ?? '',
    description: match.category?.name ? `Listed in ${match.category.name}` : null,
    price: String(match.price),
    currency: match.currency,
    stock: match.stock ?? 0,
    status: match.status ?? 'ACTIVE',
    product_type: match.product_type ?? 'PHYSICAL',
    images: match.image ? { images: [match.image] } : null,
    average_rating: String(match.average_rating ?? '0'),
    rating_count: match.rating_count ?? 0,
    vendor_id: match.vendor?.id ?? 0,
    vendor: match.vendor
      ? { id: match.vendor.id, vendor_profile: { business_name: match.vendor.name, is_verified: match.vendor.is_verified } }
      : undefined,
  } as unknown as Product;
}

export function isServiceListing(product: { product_type?: string }): boolean {
  return ['SERVICE', 'BOOKING'].includes(String(product.product_type ?? '').toUpperCase());
}
