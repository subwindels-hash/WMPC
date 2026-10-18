'use client';

import type { VariantOptionsDef } from '@/lib/variantOptions';

// ============================================================
// Vendor-side editor for a product's colour, size and weight (kg) options.
// Colours and sizes are comma-separated. Each weight can carry an extra
// amount on top of the base price. Leaving everything empty = no options.
// ============================================================

export interface WeightDraft {
  label: string;
  kg: string;
  extra: string;
}

export interface VariantDraft {
  colors: string;
  sizes: string;
  weights: WeightDraft[];
}

export const emptyVariantDraft: VariantDraft = { colors: '', sizes: '', weights: [] };

function splitList(text: string): string[] {
  return text
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
    .filter((x, i, all) => all.indexOf(x) === i);
}

/**
 * Converts the draft into the stored shape. Returns `options: null` when the
 * vendor offers nothing, or an `error` message the form can show.
 */
export function draftToOptions(draft: VariantDraft): { options: VariantOptionsDef | null; error?: string } {
  const colors = splitList(draft.colors);
  const sizes = splitList(draft.sizes);
  const weights: VariantOptionsDef['weights'] = [];
  for (const w of draft.weights) {
    const label = w.label.trim();
    const kgText = w.kg.trim();
    const extraText = w.extra.trim();
    if (!label && !kgText && !extraText) continue; // empty row
    if (!label) return { options: null, error: 'Each weight needs a label, e.g. "5 kg"' };
    const kg = Number(kgText);
    if (!kgText || !Number.isFinite(kg) || kg <= 0) return { options: null, error: `Weight "${label}" needs a kg value above 0` };
    const extra = extraText === '' ? 0 : Number(extraText);
    if (!Number.isFinite(extra) || extra < 0) return { options: null, error: `Extra price for "${label}" must be 0 or more` };
    weights.push({ label, kg, priceAdjustment: extra });
  }
  if (colors.length + sizes.length + weights.length === 0) return { options: null };
  return { options: { colors, sizes, weights } };
}

interface Props {
  value: VariantDraft;
  onChange: (next: VariantDraft) => void;
  disabled?: boolean;
}

const inputCls =
  'w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500';

export default function VariantOptionsEditor({ value, onChange, disabled }: Props) {
  const setWeight = (index: number, patch: Partial<WeightDraft>) =>
    onChange({ ...value, weights: value.weights.map((w, i) => (i === index ? { ...w, ...patch } : w)) });

  return (
    <div className="border-t pt-4" data-testid="variant-options-editor">
      <div className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-1">Options buyers can choose</div>
      <p className="mb-3 text-xs text-gray-500">
        Colour, size and weight are chosen separately. Stock is shared across the product, and the buyer picks how many.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="variant-colors" className="mb-1 block text-xs font-semibold text-gray-600">
            Colours (comma-separated)
          </label>
          <input
            id="variant-colors"
            className={inputCls}
            placeholder="Red, Blue, Black"
            value={value.colors}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, colors: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="variant-sizes" className="mb-1 block text-xs font-semibold text-gray-600">
            Sizes (comma-separated)
          </label>
          <input
            id="variant-sizes"
            className={inputCls}
            placeholder="S, M, L, XL"
            value={value.sizes}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, sizes: e.target.value })}
          />
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1 text-xs font-semibold text-gray-600">Weights (kg)</div>
        {value.weights.length === 0 && <p className="text-xs text-gray-400">No weight options.</p>}
        <div className="flex flex-col gap-2">
          {value.weights.map((w, i) => (
            <div key={i} className="grid grid-cols-[1fr_6rem_8rem_auto] items-center gap-2">
              <input
                aria-label={`Weight ${i + 1} label`}
                className={inputCls}
                placeholder="e.g. 5 kg bag"
                value={w.label}
                disabled={disabled}
                onChange={(e) => setWeight(i, { label: e.target.value })}
              />
              <input
                aria-label={`Weight ${i + 1} kg`}
                className={inputCls}
                type="number"
                min="0"
                step="0.01"
                placeholder="kg"
                value={w.kg}
                disabled={disabled}
                onChange={(e) => setWeight(i, { kg: e.target.value })}
              />
              <input
                aria-label={`Weight ${i + 1} extra price`}
                className={inputCls}
                type="number"
                min="0"
                step="0.01"
                placeholder="Extra ₦ (0)"
                value={w.extra}
                disabled={disabled}
                onChange={(e) => setWeight(i, { extra: e.target.value })}
              />
              <button
                type="button"
                disabled={disabled}
                className="text-xs text-red-600 hover:underline"
                onClick={() => onChange({ ...value, weights: value.weights.filter((_, j) => j !== i) })}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          disabled={disabled}
          className="mt-2 text-xs font-semibold text-orange-700 hover:underline"
          onClick={() => onChange({ ...value, weights: [...value.weights, { label: '', kg: '', extra: '' }] })}
        >
          + Add weight
        </button>
      </div>
    </div>
  );
}
