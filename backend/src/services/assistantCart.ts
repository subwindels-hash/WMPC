/**
 * Cart intent detection and target resolution for the WMPC assistant.
 *
 * Two rules govern this module, both from the AI 2.0 brief (§6):
 *
 *  1. **No AI-owned cart.** Every write goes through the authoritative
 *     `windels.gateway.service` cart functions, which already own the
 *     `CartSession` row, stock checks and totals. Nothing here stores state.
 *  2. **No invented targets.** A cart action is only prepared when a real
 *     catalogue row matched. If "add the Samsung to my cart" is ambiguous, the
 *     assistant asks which one — it never guesses and never fabricates a
 *     product to make the action feel complete.
 *
 * The module is deliberately pure (no database, no network) so the routing and
 * resolution rules are testable without infrastructure.
 */

export type CartIntent = 'cart_review' | 'cart_add' | 'cart_remove' | 'cart_clear' | 'cart_checkout' | 'cart_quantity';

export interface CartDecision {
  intent: CartIntent;
  /** Quantity to add/set when the user named one. */
  quantity?: number;
  /** True when the action changes the cart and needs explicit confirmation. */
  consequential: boolean;
}

export interface CartCandidate { id: number; title: string; price?: number }

export type CartTarget =
  | { kind: 'resolved'; product: CartCandidate }
  | { kind: 'ambiguous'; options: CartCandidate[] }
  | { kind: 'none' };

const CART_NOUN = /\b(cart|basket|bag)\b/;
const ADD_VERB = /\b(add|put|place|drop)\b/;
const REMOVE_VERB = /\b(remove|delete|take out|drop)\b/;
const CLEAR_VERB = /\b(empty|clear|wipe)\b/;

/**
 * Classify a message as a cart operation, or undefined when it is something
 * else. Detection is narrow on purpose: "add" and "remove" only count when the
 * message actually mentions a cart/basket/bag, so "add a case for my phone"
 * stays a product search.
 */
export function detectCartIntent(message: string): CartDecision | undefined {
  const text = String(message ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!text) return undefined;

  // Checkout is recognised so it can be redirected to the real checkout flow —
  // the assistant never completes payment itself.
  if (/\b(check ?out|complete (my |the )?order|place (my |the )?order)\b/.test(text) && !/\bhow (do|can) i\b/.test(text)) {
    return { intent: 'cart_checkout', consequential: true };
  }
  if (CART_NOUN.test(text) && CLEAR_VERB.test(text)) return { intent: 'cart_clear', consequential: true };
  if (CART_NOUN.test(text) && REMOVE_VERB.test(text)) return { intent: 'cart_remove', consequential: true };

  // "add X to my cart" / "put it in the basket" / "add to cart"
  const addToCart = new RegExp(`${ADD_VERB.source}[^.?!]{0,80}\\b(to|in|into)\\b[^.?!]{0,20}\\b(cart|basket|bag)\\b`, 'i').test(text)
    || new RegExp(`${ADD_VERB.source} (it|this|that|them) to (my |the )?(cart|basket|bag)\\b`, 'i').test(text)
    || /\badd to (cart|basket|bag)\b/.test(text);
  if (addToCart) {
    // A quantity in the same sentence ("add 2 … to my cart") is honoured;
    // otherwise the gateway adds one.
    const quantity = /(?:^|\s)(?:add|put|get)\s+(\d{1,3})\b/.exec(text)?.[1]
      ?? /\b(\d{1,3})\s*(?:of (?:them|these|those)|units?|pieces?|pcs)\b/.exec(text)?.[1];
    return { intent: 'cart_add', consequential: true, ...(quantity ? { quantity: Number(quantity) } : {}) };
  }

  // "make it 3", "change the quantity to 2" — only meaningful with a cart noun
  // or when the sentence says "quantity".
  if (/\b(change|set|update|make)\b/.test(text) && /\b(quantity|qty)\b/.test(text)) {
    const quantity = /\b(\d{1,3})\b/.exec(text)?.[1];
    return { intent: 'cart_quantity', consequential: true, ...(quantity ? { quantity: Number(quantity) } : {}) };
  }

  if (CART_NOUN.test(text) && /\b(what|show|view|see|list|how much|total|check|open|my)\b/.test(text)) {
    return { intent: 'cart_review', consequential: false };
  }
  // A bare "my cart" / "cart" is a review request too.
  if (/^(my |the )?(cart|basket|bag)$/.test(text)) return { intent: 'cart_review', consequential: false };
  return undefined;
}

const STOPWORDS = new Set([
  'add', 'put', 'place', 'remove', 'delete', 'take', 'out', 'from', 'to', 'in', 'into', 'the', 'my', 'a', 'an',
  'cart', 'basket', 'bag', 'it', 'this', 'that', 'these', 'those', 'one', 'ones', 'of', 'them', 'please', 'can',
  'you', 'for', 'me', 'and', 'with', 'buy', 'get', 'order', 'first', 'second', 'also', 'too', 'now', 'just',
]);

/** Meaningful tokens of the user's message, used to match a named product. */
export function targetTokens(message: string): string[] {
  return String(message ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9₦\s-]/g, ' ')
    .split(/\s+/)
    .filter(token => token.length > 1 && !STOPWORDS.has(token) && !/^\d+$/.test(token));
}

/**
 * Resolve WHICH real listing the user means.
 *
 * Only rows supplied by the caller are considered — the caller passes the
 * actual results of the current search. If the user named a product ("the
 * Samsung"), the candidates are filtered by title tokens. Exactly one survivor
 * is a safe action target; anything else is ambiguous and the caller must ask.
 */
export function resolveCartTarget(message: string, candidates: CartCandidate[]): CartTarget {
  const rows = (candidates ?? []).filter(row => Number.isSafeInteger(row.id) && row.id > 0);
  if (!rows.length) return { kind: 'none' };

  const tokens = targetTokens(message);
  if (!tokens.length) {
    // No product named: only a single-candidate result set is unambiguous.
    return rows.length === 1 ? { kind: 'resolved', product: rows[0] } : { kind: 'ambiguous', options: rows };
  }

  const scored = rows
    .map(row => {
      const title = String(row.title ?? '').toLowerCase();
      const hits = tokens.filter(token => title.includes(token)).length;
      return { row, hits };
    })
    .filter(entry => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  if (!scored.length) return rows.length === 1 ? { kind: 'resolved', product: rows[0] } : { kind: 'none' };
  const best = scored[0].hits;
  const winners = scored.filter(entry => entry.hits === best).map(entry => entry.row);
  if (winners.length === 1) return { kind: 'resolved', product: winners[0] };
  // A tie is a real ambiguity: ask, do not pick.
  return { kind: 'ambiguous', options: winners };
}

/** Words that make a message a cart request even before intent classification. */
export function mentionsCart(message: string): boolean {
  return CART_NOUN.test(String(message ?? '').toLowerCase());
}
