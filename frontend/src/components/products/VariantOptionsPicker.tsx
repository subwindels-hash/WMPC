'use client';

import { formatPrice } from '@/lib/money';
import { formatMoney } from '@/components/marketplace/formatMoney';
import type { SelectedOptions } from '@/types/store.types';
import { hasVariantOptions, type VariantOptionsDef } from '@/lib/variantOptions';

// ============================================================
// Buyer-side choice of a product's colour, size and weight (kg).
// Each group is chosen on its own. Weight chips show any extra charge.
// ============================================================

interface VariantOptionsPickerProps {
  definition: VariantOptionsDef | null | undefined;
  value: SelectedOptions;
  onChange: (next: SelectedOptions) => void;
  currency?: string;
}

function chipClass(active: boolean) {
  return `rounded-full border px-3 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
    active ? 'border-orange-600 bg-orange-600 text-white' : 'border-gray-300 bg-white text-gray-800 hover:border-gray-500'
  }`;
}

export default function VariantOptionsPicker({ definition, value, onChange, currency }: VariantOptionsPickerProps) {
  if (!hasVariantOptions(definition)) return null;

  const group = (
    label: string,
    key: keyof SelectedOptions,
    items: { value: string; extra?: number; hint?: string }[],
  ) => (
    <div className="w-full">
      <p className="mb-1.5 text-sm font-semibold text-gray-900">
        {label}
        {value[key] ? <span className="ml-2 font-normal text-gray-600">{value[key]}</span> : null}
      </p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {items.map((item) => {
          const active = value[key] === item.value;
          return (
            <button
              key={item.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange({ ...value, [key]: item.value })}
              className={chipClass(active)}
            >
              {item.value}
              {item.hint ? <span className="ml-1.5 text-xs opacity-80">{item.hint}</span> : null}
              {item.extra && item.extra > 0 ? (
                <span className="ml-1.5 text-xs opacity-80">+{formatPrice(item.extra, currency ?? 'NGN')}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="flex w-full flex-col gap-4" data-testid="variant-options-picker">
      {definition.colors.length > 0 &&
        group('Colour', 'color', definition.colors.map((c) => ({ value: c })))}
      {definition.sizes.length > 0 &&
        group('Size', 'size', definition.sizes.map((s) => ({ value: s })))}
      {definition.weights.length > 0 &&
        group(
          'Weight',
          'weight',
          definition.weights.map((w) => ({ value: w.label, hint: `${w.kg} kg`, extra: w.priceAdjustment })),
        )}
    </div>
  );
}
