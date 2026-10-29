/**
 * Delivery estimates for the current candidate set (§4 of the AI 2.0 brief).
 *
 * The brief's worked example ends with:
 *
 *   Customer: "Which delivers fastest to Abuja?"
 *   AI: Uses the same candidate products and checks eligible delivery estimates.
 *
 * Before this module the assistant answered that with generic shipping guidance
 * ("delivery in Abuja usually takes 1-3 working days") — true for the platform,
 * useless for choosing between three specific listings.
 *
 * Two rules:
 *
 *  1. **Estimates come from real shipping rules.** Every number here is a
 *     `ProductShippingLocation.delivery_days_min/max` row. There is no fallback
 *     that guesses a window: a product with no rule covering the destination is
 *     reported as *unknown*, never as "3-5 days".
 *  2. **A missing rule is not "won't ship".** The checkout seam treats no
 *     configured rules as worldwide (`shipment.service`). The assistant must
 *     match that, or it would tell a shopper a product cannot be delivered when
 *     checkout would happily accept the order.
 *
 * The ranking and the wording live here as pure functions so they can be tested
 * without a database; the query lives in `assistantDeliveryQuery.ts`.
 */

export interface DeliveryRule {
  productId: number;
  /** Covering rule, when one applies to the destination. */
  minDays?: number | null;
  maxDays?: number | null;
  shippingRate?: number | null;
  currency?: string | null;
  /** True when a rule matched city/state/country for this destination. */
  covered: boolean;
  /** True when the product has no shipping configuration at all (permissive). */
  unconfigured?: boolean;
}

export interface DeliveryCandidate {
  id: number;
  title: string;
  vendor?: string | null;
}

export interface DeliveryEstimateRow {
  id: number;
  title: string;
  vendor?: string | null;
  minDays: number | null;
  maxDays: number | null;
  shippingRate: number | null;
  currency: string;
  status: 'RANKED' | 'NO_RULE' | 'UNCONFIGURED';
}

/**
 * Order candidates by delivery speed for the destination.
 *
 * Products with a known window rank first (fastest max-day, then fastest
 * min-day); products with no covering rule follow alphabetically by title. The
 * sort is stable so repeated identical data produces identical answers.
 */
export function rankByDelivery(
  candidates: DeliveryCandidate[],
  rules: DeliveryRule[],
): DeliveryEstimateRow[] {
  const byProduct = new Map<number, DeliveryRule>();
  for (const rule of rules) byProduct.set(rule.productId, rule);

  const rows: DeliveryEstimateRow[] = candidates.map(candidate => {
    const rule = byProduct.get(candidate.id);
    const covered = Boolean(rule?.covered);
    const minDays = covered && typeof rule?.minDays === 'number' ? rule.minDays : null;
    const maxDays = covered && typeof rule?.maxDays === 'number' ? rule.maxDays : null;
    return {
      id: candidate.id,
      title: candidate.title,
      vendor: candidate.vendor ?? null,
      minDays,
      maxDays,
      shippingRate: covered && rule?.shippingRate != null ? Number(rule.shippingRate) : null,
      currency: rule?.currency ?? 'NGN',
      status: covered ? 'RANKED' : rule?.unconfigured ? 'UNCONFIGURED' : 'NO_RULE',
    };
  });

  return rows.sort((a, b) => {
    const aKnown = a.maxDays != null;
    const bKnown = b.maxDays != null;
    if (aKnown !== bKnown) return aKnown ? -1 : 1;
    if (aKnown && bKnown) {
      if (a.maxDays !== b.maxDays) return (a.maxDays as number) - (b.maxDays as number);
      if ((a.minDays ?? 0) !== (b.minDays ?? 0)) return (a.minDays ?? 0) - (b.minDays ?? 0);
    }
    return a.title.localeCompare(b.title);
  });
}

function window(row: DeliveryEstimateRow): string {
  if (row.minDays == null && row.maxDays == null) return '';
  if (row.minDays != null && row.maxDays != null) {
    return row.minDays === row.maxDays ? `${row.minDays} day(s)` : `${row.minDays}–${row.maxDays} days`;
  }
  return `${row.minDays ?? row.maxDays} day(s)`;
}

function rate(row: DeliveryEstimateRow): string {
  if (row.shippingRate == null) return '';
  if (row.shippingRate === 0) return ' · free delivery';
  return ` · delivery ${row.currency === 'NGN' ? '₦' : `${row.currency} `}${row.shippingRate.toLocaleString('en-NG')}`;
}

/**
 * Compose the answer. Every figure is passed in; nothing is inferred here.
 *
 * `destination` is echoed back so the shopper can see which place the estimate
 * was computed for — a mis-parsed city must be visible, not silent.
 */
export function composeDeliveryAnswer(rows: DeliveryEstimateRow[], destination: string): { answer: string; ranked: number; unknown: number } {
  const place = destination.trim();
  const known = rows.filter(row => row.status === 'RANKED');
  const unconfigured = rows.filter(row => row.status === 'UNCONFIGURED');
  const noRule = rows.filter(row => row.status === 'NO_RULE');

  if (!rows.length) {
    return { answer: 'I don’t have a product in context to check delivery for. Tell me what you’re looking for and where it should be delivered, and I’ll compare the delivery options.', ranked: 0, unknown: 0 };
  }

  const lines: string[] = [];
  if (known.length) {
    lines.push(`Delivery to ${place}, fastest first — these are the vendor’s own shipping rules:`);
    known.forEach((row, index) => {
      lines.push(`${index + 1}. ${row.title}${row.vendor ? ` (${row.vendor})` : ''} — ${window(row)}${rate(row)}`);
    });
    const fastest = known[0];
    const tied = known.filter(row => row.maxDays === fastest.maxDays);
    lines.push(tied.length > 1
      ? `Fastest is a tie at ${window(fastest)}: ${tied.map(row => row.title).join(', ')}.`
      : `Fastest is ${fastest.title} at ${window(fastest)}.`);
  }

  if (noRule.length) {
    lines.push(known.length
      ? `No delivery window is recorded for ${noRule.map(row => row.title).join(', ')} to ${place}, so I can’t rank them — not that they won’t arrive.`
      : `No delivery window is recorded for ${noRule.map(row => row.title).join(', ')} to ${place}. I won’t guess a timeframe — the vendor’s shipping rules decide this at checkout.`);
  }
  if (unconfigured.length) {
    lines.push(`No shipping restrictions are configured for ${unconfigured.map(row => row.title).join(', ')}, which normally means they ship anywhere — but with no stated window I can’t promise a date.`);
  }

  lines.push('Delivery dates are confirmed at checkout, and a delayed shipment can still change the ETA.');
  return { answer: lines.join('\n'), ranked: known.length, unknown: noRule.length + unconfigured.length };
}
