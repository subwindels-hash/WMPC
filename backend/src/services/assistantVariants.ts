/**
 * Variant options for the products in context (§6 of the AI 2.0 brief).
 *
 * The brief lists "select variants" as an AI-assisted shopping capability. What
 * that can honestly mean is constrained by the platform, and the constraints
 * are real:
 *
 *  • `Product.variant_options` is a JSON definition (`colors`, `sizes`,
 *    `weights[{label, kg, priceAdjustment}]`), validated by
 *    `utils/variantOptions.ts` — the same schema the order flow uses.
 *  • **Stock is shared across the product**, explicitly: "stock is shared
 *    across the product, and the buyer's quantity is how many they want". A
 *    specific size is not separately stocked, so claiming "size 42 is in stock"
 *    would be a fabrication.
 *  • Options are chosen at **order** time (`order.service` →
 *    `resolveSelectedOptions`), not in the cart: `addCartItem(userId,
 *    productId, quantity)` has no variant parameter and cart lines key on
 *    `productId`.
 *
 * So the assistant reads the real options, validates the shopper's request
 * against them, and reports the real weight price adjustment. It never invents
 * an option, never claims per-variant stock, and never implies the cart
 * remembers a choice.
 */
import { variantOptionsSchema, type VariantOptions } from '../utils/variantOptions.js';

export interface VariantProduct {
  id: number;
  title: string;
  vendor?: string | null;
  /** Raw `Product.variant_options` value. */
  raw: unknown;
}

export interface VariantRow {
  id: number;
  title: string;
  vendor: string | null;
  options: VariantOptions | null;
  /** False when the listing is no longer ACTIVE. Defaults to true. */
  found?: boolean;
}

/** Parse the stored definition with the SAME schema the order flow enforces. */
export function readVariantOptions(raw: unknown): VariantOptions | null {
  if (raw == null) return null;
  const parsed = variantOptionsSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function rowsFor(products: Array<VariantProduct & { found?: boolean }>): VariantRow[] {
  return products.map(product => ({
    id: product.id,
    title: product.title,
    vendor: product.vendor ?? null,
    options: readVariantOptions(product.raw),
    found: product.found ?? true,
  }));
}

export interface VariantRequest {
  color?: string;
  size?: string;
  weight?: string;
}

/**
 * What the shopper explicitly asked for.
 *
 * Deliberately keyword-led ("size 42", "colour black", "5 kg") rather than
 * "any word that happens to appear in the message": a product called
 * "Black Oxford Shoes" must not be read as a request for the colour black.
 */
export function parseVariantRequest(message: string): VariantRequest {
  const text = String(message ?? '');
  const size = text.match(/\bsizes?\s+(?:of\s+|in\s+)?([a-z0-9][a-z0-9.\-/]*)/i)?.[1];
  const color = text.match(/\bcolou?rs?\s+(?:of\s+|in\s+)?([a-z][a-z-]{1,20})/i)?.[1]
    ?? text.match(/\bin\s+(black|white|blue|red|green|brown|grey|gray|silver|gold|pink|purple|orange|yellow|beige|navy)\b/i)?.[1];
  const weight = text.match(/\b(?:weight|weighs?|kg|kilograms?)\s*(?:of\s+)?([0-9]+(?:\.[0-9]+)?)/i)?.[1]
    // "5kg" puts the number before the unit.
    ?? text.match(/([0-9]+(?:\.[0-9]+)?)\s*(?:kg|kgs|kilograms?)\b/i)?.[1];
  return {
    ...(size ? { size } : {}),
    ...(color ? { color } : {}),
    ...(weight ? { weight } : {}),
  };
}

const eq = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export interface VariantVerdict {
  /** Values the shopper asked for that the listing offers. */
  matched: string[];
  /** Values it does not offer, with the dimension they belong to. */
  missing: Array<{ dimension: 'colour' | 'size' | 'weight'; value: string }>;
  /** Per-unit surcharge for the chosen weight, when that weight is offered. */
  priceAdjustment: number | null;
  priceAdjustmentLabel: string | null;
}

/** Check the request against one listing's real options. */
export function judgeRequest(options: VariantOptions, request: VariantRequest): VariantVerdict {
  const matched: string[] = [];
  const missing: VariantVerdict['missing'] = [];
  let priceAdjustment: number | null = null;
  let priceAdjustmentLabel: string | null = null;

  if (request.color) {
    const hit = options.colors.find(value => eq(value, request.color as string));
    if (hit) matched.push(hit);
    else if (options.colors.length) missing.push({ dimension: 'colour', value: request.color });
  }
  if (request.size) {
    const hit = options.sizes.find(value => eq(value, request.size as string));
    if (hit) matched.push(hit);
    else if (options.sizes.length) missing.push({ dimension: 'size', value: request.size });
  }
  if (request.weight) {
    const hit = options.weights.find(option => eq(option.label, `${request.weight}`) || eq(option.label, `${request.weight}kg`) || eq(option.label, `${request.weight} kg`));
    if (hit) {
      matched.push(hit.label);
      priceAdjustment = hit.priceAdjustment;
      priceAdjustmentLabel = hit.label;
    } else if (options.weights.length) missing.push({ dimension: 'weight', value: `${request.weight}` });
  }
  return { matched, missing, priceAdjustment, priceAdjustmentLabel };
}

const money = (value: number) => `₦${value.toLocaleString('en-NG')}`;

function describeOptions(options: VariantOptions): string[] {
  const lines: string[] = [];
  if (options.colors.length) lines.push(`colours: ${options.colors.join(', ')}`);
  if (options.sizes.length) lines.push(`sizes: ${options.sizes.join(', ')}`);
  if (options.weights.length) {
    lines.push(`weights: ${options.weights.map(option => {
      if (!option.priceAdjustment) return option.label;
      return `${option.label} (+${money(option.priceAdjustment)} per unit)`;
    }).join(', ')}`);
  }
  return lines;
}

const DIMENSION_WORD: Record<'colour' | 'size' | 'weight', string> = { colour: 'colour', size: 'size', weight: 'weight' };

/**
 * Compose the answer. Every value comes from the listings passed in.
 *
 * `unreadable` lists products whose stored definition failed validation — said
 * out loud rather than silently treated as "no options".
 */
export function composeVariantAnswer(rows: VariantRow[], request: VariantRequest): { answer: string; matchedProducts: number[]; described: number } {
  const withdrawn = rows.filter(row => row.found === false);
  const readable = rows.filter(row => row.found !== false && row.options);
  const unreadable = rows.filter(row => row.found !== false && !row.options);
  const matchedProducts: number[] = [];

  if (!readable.length) {
    const lines = ['I couldn’t read any variant options for the products currently in your search, so I can’t confirm the colour, size or weight. The product page shows the options the vendor actually offers.'];
    if (unreadable.length) lines.push(`Checked: ${unreadable.map(row => row.title).join(', ')}.`);
    if (withdrawn.length) lines.push(`${withdrawn.map(row => row.title).join(', ')} ${withdrawn.length === 1 ? 'is' : 'are'} no longer listed, so there are no options to check.`);
    return { answer: lines.join('\n'), matchedProducts: [], described: 0 };
  }

  const lines: string[] = [];
  readable.forEach((row, index) => {
    const options = row.options as VariantOptions;
    const verdict = judgeRequest(options, request);
    const who = row.vendor ? ` (${row.vendor})` : '';
    const parts = describeOptions(options);

    if (!parts.length) {
      lines.push(`${index + 1}. ${row.title}${who} — no colour, size or weight options are recorded on this listing.`);
      return;
    }

    let line = `${index + 1}. ${row.title}${who} — ${parts.join(' · ')}`;
    if (verdict.matched.length) {
      matchedProducts.push(row.id);
      line += `\n   ✓ ${verdict.matched.join(', ')} ${verdict.matched.length === 1 ? 'is' : 'are'} offered.`;
      if (verdict.priceAdjustment != null && verdict.priceAdjustment > 0) {
        line += ` That weight adds ${money(verdict.priceAdjustment)} per unit on top of the listed price.`;
      }
    }
    for (const miss of verdict.missing) {
      line += `\n   ✗ ${miss.value} is not offered as a ${DIMENSION_WORD[miss.dimension]} on this listing — choose from the ${DIMENSION_WORD[miss.dimension]}s above.`;
    }
    lines.push(line);
  });

  if (unreadable.length) {
    lines.push(`No readable options for ${unreadable.map(row => row.title).join(', ')} — the product page is the reliable source.`);
  }
  if (withdrawn.length) {
    lines.push(`${withdrawn.map(row => row.title).join(', ')} ${withdrawn.length === 1 ? 'is' : 'are'} no longer listed, so options were not checked for ${withdrawn.length === 1 ? 'it' : 'them'}.`);
  }

  lines.push('Stock is held against the product, not against each colour or size, so I can’t promise a specific option is in stock. You pick the option on the product page and it is confirmed at checkout — your cart holds the product, not the choice.');
  return { answer: lines.join('\n'), matchedProducts, described: readable.length };
}
