import type { SelectedOptions } from '@/types/store.types';

// ============================================================
// Product colour / size / weight options (shared by vendor posting,
// the product page, the cart and checkout). The backend re-checks every
// selection and computes the weight premium; these helpers keep the UI
// consistent with it.
// ============================================================

export interface WeightOption {
  label: string;
  kg: number;
  priceAdjustment: number;
}

/** What the vendor offers on a product. */
export interface VariantOptionsDef {
  colors: string[];
  sizes: string[];
  weights: WeightOption[];
}

export type { SelectedOptions };

export function hasVariantOptions(def: VariantOptionsDef | null | undefined): def is VariantOptionsDef {
  return !!def && (def.colors.length + def.sizes.length + def.weights.length) > 0;
}

/** True when the buyer has picked every option the product offers. */
export function optionsComplete(def: VariantOptionsDef | null | undefined, sel: SelectedOptions | undefined): boolean {
  if (!hasVariantOptions(def)) return true;
  if (def.colors.length > 0 && !sel?.color) return false;
  if (def.sizes.length > 0 && !sel?.size) return false;
  if (def.weights.length > 0 && !sel?.weight) return false;
  return true;
}

/** Extra per-unit amount from the chosen weight. */
export function weightPremium(def: VariantOptionsDef | null | undefined, sel: SelectedOptions | undefined): number {
  if (!hasVariantOptions(def) || !sel?.weight) return 0;
  return def.weights.find((w) => w.label === sel.weight)?.priceAdjustment ?? 0;
}

/** Stable key for a selection; two cart lines of one product differ only by this. */
export function optionsKey(sel: SelectedOptions | undefined): string {
  if (!sel) return '';
  return [sel.variationId ?? '', sel.color ?? '', sel.size ?? '', sel.weight ?? ''].join('|');
}

/** Human label, e.g. "Red · M · 5 kg". Empty when nothing is chosen. */
export function formatOptions(sel: SelectedOptions | undefined): string {
  if (!sel) return '';
  return [sel.color, sel.size, sel.weight].filter(Boolean).join(' · ') || (sel.variationId ? `Variation #${sel.variationId}` : '');
}
