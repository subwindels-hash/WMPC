import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';

/**
 * Options a vendor offers on a physical product: colours, sizes and weights (kg).
 * Each option is chosen separately by the buyer; stock is shared across the product,
 * and the buyer's quantity is how many they want.
 */
const optionText = z.string().trim().min(1).max(40);

export const variantOptionsSchema = z
  .object({
    colors: z.array(optionText).max(20).default([]),
    sizes: z.array(optionText).max(20).default([]),
    weights: z
      .array(
        z.object({
          label: optionText,
          kg: z.number().positive().max(10000),
          // Extra amount charged for this weight on top of the base price (0 = no change).
          priceAdjustment: z.number().min(0).max(1_000_000_000).default(0),
        }),
      )
      .max(20)
      .default([]),
  })
  .refine(
    (value) => value.colors.length + value.sizes.length + value.weights.length > 0,
    'Add at least one colour, size or weight option',
  );

export type VariantOptions = z.infer<typeof variantOptionsSchema>;

/** What the buyer picked. Only the options the product offers may be set. */
export const selectedOptionsSchema = z
  .object({
    variationId: z.number().int().positive().optional(),
    color: z.string().trim().min(1).max(40).optional(),
    size: z.string().trim().min(1).max(40).optional(),
    weight: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

export type SelectedOptions = z.infer<typeof selectedOptionsSchema>;

export interface ResolvedOptions {
  selected: SelectedOptions;
  /** Extra per-unit amount from the chosen weight. */
  priceAdjustment: number;
}

/**
 * Checks a buyer's selection against the product's options.
 * Every option the product offers must be chosen, and nothing else may be sent.
 */
export function resolveSelectedOptions(
  definition: unknown,
  selection: unknown,
): ResolvedOptions {
  const offered = variantOptionsSchema.safeParse(definition);
  const offer = offered.success ? offered.data : null;
  const parsed = selectedOptionsSchema.safeParse(selection ?? {});
  if (!parsed.success) {
    throw createError(400, 'INVALID_OPTIONS', 'Choose valid options for this product');
  }
  const picked = parsed.data;

  if (!offer) {
    if (Object.keys(picked).some(k => k !== 'variationId')) {
      throw createError(400, 'INVALID_OPTIONS', 'This product has no options to choose');
    }
    return { selected: picked.variationId ? { variationId: picked.variationId } : {}, priceAdjustment: 0 };
  }

  if (offer.colors.length > 0 && !offer.colors.includes(picked.color ?? '')) {
    throw createError(400, 'OPTION_REQUIRED', 'Choose a colour');
  }
  if (offer.sizes.length > 0 && !offer.sizes.includes(picked.size ?? '')) {
    throw createError(400, 'OPTION_REQUIRED', 'Choose a size');
  }
  if (offer.weights.length > 0 && !offer.weights.some((w) => w.label === picked.weight)) {
    throw createError(400, 'OPTION_REQUIRED', 'Choose a weight');
  }
  if (offer.colors.length === 0 && picked.color !== undefined) {
    throw createError(400, 'INVALID_OPTIONS', 'This product has no colour options');
  }
  if (offer.sizes.length === 0 && picked.size !== undefined) {
    throw createError(400, 'INVALID_OPTIONS', 'This product has no size options');
  }
  if (offer.weights.length === 0 && picked.weight !== undefined) {
    throw createError(400, 'INVALID_OPTIONS', 'This product has no weight options');
  }

  const weight = offer.weights.find((w) => w.label === picked.weight);
  const selected: SelectedOptions = {
    ...(picked.variationId !== undefined && { variationId: picked.variationId }),
    ...(picked.color !== undefined && { color: picked.color }),
    ...(picked.size !== undefined && { size: picked.size }),
    ...(picked.weight !== undefined && { weight: picked.weight }),
  };
  return { selected, priceAdjustment: weight ? weight.priceAdjustment : 0 };
}
