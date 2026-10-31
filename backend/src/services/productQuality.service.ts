/**
 * Product listing quality score (Product Management Engine §12).
 * Pure and deterministic: the same listing always scores the same, and every
 * lost point names the exact fix. Never inflated — a bare name+price listing
 * scores low by design.
 */
import { htmlToText } from '../utils/productHtml.js';

export interface QualityInput {
  name?: string | null;
  subtitle?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  categoryId?: number | null;
  brandId?: number | null;
  manufacturer?: string | null;
  sku?: string | null;
  price?: number | string | null;
  salePrice?: number | string | null;
  compareAtPrice?: number | string | null;
  imageCount: number;
  imagesWithAlt?: number;
  videoCount?: number;
  attributeCount?: number;
  requiredAttributeCount?: number;
  filledRequiredAttributeCount?: number;
  variationCount?: number;
  hasWeightOrDigitalFile?: boolean;
  seoTitle?: string | null;
  seoDescription?: string | null;
  keywordCount?: number;
  tagCount?: number;
  barcodeCount?: number;
}

export interface QualityCheck {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  passed: boolean;
  fix?: string;
}

function num(v: unknown): number {
  const n = typeof v === 'string' ? Number(v) : (v as number);
  return Number.isFinite(n) ? n : 0;
}

export function computeListingQuality(input: QualityInput): { score: number; checks: QualityCheck[] } {
  const checks: QualityCheck[] = [];
  const add = (key: string, label: string, points: number, maxPoints: number, fix?: string) =>
    checks.push({ key, label, points, maxPoints, passed: points >= maxPoints, ...(points < maxPoints && fix ? { fix } : {}) });

  const title = (input.name ?? '').trim();
  add('title', 'Product title', title.length >= 30 ? 10 : title.length >= 12 ? 7 : title.length >= 2 ? 3 : 0, 10,
    'Use a descriptive title of at least 30 characters (brand, key feature, size/model).');

  const descText = htmlToText(input.description);
  add('description', 'Full description', descText.length >= 600 ? 15 : descText.length >= 250 ? 11 : descText.length >= 80 ? 6 : descText.length > 0 ? 2 : 0, 15,
    'Write at least 250 characters covering features, benefits and what is in the box.');
  add('shortDescription', 'Short description', (input.shortDescription ?? '').trim().length >= 40 ? 5 : (input.shortDescription ?? '').trim() ? 2 : 0, 5,
    'Add a 1–2 sentence summary shown in search results and listings.');

  add('images', 'Product images', input.imageCount >= 5 ? 15 : input.imageCount >= 3 ? 11 : input.imageCount >= 1 ? 6 : 0, 15,
    'Upload at least 3 clear photos (5+ for full marks), including different angles.');
  add('imageAlt', 'Image alt text', input.imageCount > 0 && (input.imagesWithAlt ?? 0) >= input.imageCount ? 5 : (input.imagesWithAlt ?? 0) > 0 ? 2 : 0, 5,
    'Describe every image for accessibility and image search.');

  add('category', 'Category', input.categoryId ? 10 : 0, 10, 'Place the product in the most specific category available.');
  add('brand', 'Brand / manufacturer', input.brandId || (input.manufacturer ?? '').trim() ? 5 : 0, 5,
    'Set the brand or manufacturer so buyers can filter by it.');
  add('sku', 'SKU / barcode', (input.sku ?? '').trim() || (input.barcodeCount ?? 0) > 0 ? 5 : 0, 5,
    'Add your SKU (and barcode where you have one) for inventory and scanning.');

  const price = num(input.price);
  add('pricing', 'Pricing completeness', price > 0 ? (num(input.salePrice) > 0 || num(input.compareAtPrice) > 0 ? 10 : 7) : 0, 10,
    'Set a regular price; add a sale or compare-at price when discounted.');

  const required = input.requiredAttributeCount ?? 0;
  const filled = input.filledRequiredAttributeCount ?? 0;
  const specPoints = required > 0 ? Math.round((filled / required) * 10) : (input.attributeCount ?? 0) >= 3 ? 10 : (input.attributeCount ?? 0) > 0 ? 5 : 0;
  add('specifications', 'Specifications', specPoints, 10,
    required > filled ? `Fill in the ${required - filled} missing required specification(s) for this category.` : 'Add at least 3 specifications (material, size, capacity…).');

  add('seo', 'SEO title & description', (input.seoTitle ?? '').trim() && (input.seoDescription ?? '').trim() ? 5 : (input.seoTitle ?? '').trim() || (input.seoDescription ?? '').trim() ? 2 : 0, 5,
    'Add an SEO title (≤60 characters) and meta description (≤160 characters).');
  add('tags', 'Tags & keywords', (input.tagCount ?? 0) + (input.keywordCount ?? 0) >= 5 ? 3 : (input.tagCount ?? 0) + (input.keywordCount ?? 0) > 0 ? 1 : 0, 3,
    'Add at least 5 tags/keywords buyers would search for.');
  add('fulfilment', 'Weight / downloadable file', input.hasWeightOrDigitalFile ? 2 : 0, 2,
    'Set the packaged weight (physical) or upload the deliverable file (digital) so delivery can be quoted.');

  const score = checks.reduce((sum, c) => sum + c.points, 0);
  return { score, checks };
}
