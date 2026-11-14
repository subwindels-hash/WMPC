'use client';

import SmartImage from '@/components/ui/SmartImage';
import { formatPrice } from '@/lib/money';
import { variationStockLabel, variationUnitPrice } from '@/lib/productDetail';
import type { ProductVariation } from '@/types/product.types';

// ============================================================
// Variant chooser for a listing's own variations (each with its own SKU,
// stock, price and optional photo). Choosing one drives the whole page: the
// gallery shows its photo, the price, stock, SKU and the purchase buttons all
// follow it. Out-of-stock variations stay visible but cannot be chosen.
// ============================================================

export interface VariationSelectorProps {
  variations: ProductVariation[];
  selectedId: number | null;
  onSelect: (variationId: number) => void;
  /** Fallback price for a variation with no price of its own. */
  basePrice: number;
  currency: string;
  /** Visible heading; defaults to "Choose an option". */
  label?: string;
}

export default function VariationSelector({
  variations,
  selectedId,
  onSelect,
  basePrice,
  currency,
  label = 'Choose an option',
}: VariationSelectorProps) {
  const selected = variations.find((variation) => variation.id === selectedId) ?? null;
  const groupId = 'variation-selector';
  return (
    <div className="my-4" data-testid="variation-selector">
      <p id={`${groupId}-label`} className="mb-2 text-sm font-semibold text-[#0F1111]">
        {label}
        {selected ? <span className="ml-2 font-normal text-slate-700">{selected.name}</span> : null}
      </p>
      <div role="radiogroup" aria-labelledby={`${groupId}-label`} className="flex flex-wrap gap-2">
        {variations.map((variation) => {
          const active = variation.id === selectedId;
          const outOfStock = Number(variation.stock) <= 0;
          const price = variationUnitPrice(variation, basePrice);
          return (
            <button
              key={variation.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${variation.name}, ${formatPrice(price, currency)}, ${variationStockLabel(Number(variation.stock))}`}
              disabled={outOfStock}
              onClick={() => onSelect(variation.id)}
              className={`flex min-w-[88px] items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007185] disabled:cursor-not-allowed disabled:opacity-50 ${
                active ? 'border-[#C7511F] bg-[#FEF8F3] ring-1 ring-[#C7511F]' : 'border-[#D5D9D9] bg-white hover:border-[#007185]'
              }`}
            >
              {variation.image_url ? (
                <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-white">
                  <SmartImage src={variation.image_url} alt="" fill sizes="40px" className="object-contain p-0.5" />
                </span>
              ) : null}
              <span className="min-w-0">
                <span className="block truncate font-semibold text-[#0F1111]">{variation.name}</span>
                <span className="block text-slate-700">{formatPrice(price, currency)}</span>
                <span className={`block ${outOfStock ? 'text-[#B12704]' : 'text-[#007600]'}`}>{variationStockLabel(Number(variation.stock))}</span>
              </span>
            </button>
          );
        })}
      </div>
      {selected ? (
        <p className="mt-2 text-xs text-slate-600" data-testid="selected-variation-facts">
          {selected.sku ? <>SKU <span className="font-mono text-[#0F1111]">{selected.sku}</span></> : 'No SKU recorded'}
          {' · '}
          {Number(selected.stock) > 0 ? `${selected.stock} available` : 'Currently unavailable'}
        </p>
      ) : (
        <p className="mt-2 text-xs text-[#B12704]">Choose an option to see its price and availability.</p>
      )}
    </div>
  );
}
