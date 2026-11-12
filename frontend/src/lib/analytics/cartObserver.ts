// ============================================================
// WMPC — Google Analytics: noticing changes to the cart.
//
// The store knows nothing about analytics. This middleware works out which
// cart lines gained or lost units when a cart action ran, and passes that to
// a listener — if one has been registered. Without a listener (the default,
// and always the case while Google Analytics is off) it does nothing.
//
// It never changes, delays or blocks an action, and nothing in it can throw
// into the store. This file imports nothing, so adding it to the store adds
// no other code to it.
// ============================================================

/** A change to one cart line: `units` were added (positive) or taken out (negative). */
export interface CartLineChange {
  /** The cart line as the cart holds it (after the change; before it, for a removed line). */
  line: unknown;
  units: number;
}

export type CartChangeListener = (change: CartLineChange) => void;

/**
 * The cart actions that are a person adding or taking out units.
 *
 * Not here on purpose: `cart/hydrateCart` (restoring the cart from storage, or
 * picking up a change made in another tab) and `cart/clearCart` (emptying it
 * after an order was placed). Neither is somebody adding or removing a product.
 */
export const OBSERVED_CART_ACTIONS: ReadonlySet<string> = new Set([
  'cart/addToCart',
  'cart/setQuantity',
  'cart/incrementItem',
  'cart/decrementItem',
  'cart/removeItem',
]);

/** Dispatched when the cart is restored from storage. */
export const CART_RESTORED_ACTION = 'cart/hydrateCart';

let changeListener: CartChangeListener | null = null;
let restoredListener: (() => void) | null = null;

/** Register (or, with null, remove) the listeners. Only one of each at a time. */
export function setCartObserver(listeners: { onChange: CartChangeListener; onRestored: () => void } | null): void {
  changeListener = listeners?.onChange ?? null;
  restoredListener = listeners?.onRestored ?? null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A product plus the options chosen for it: two lines of one product differ only by the options. */
function lineKey(line: Record<string, unknown>): string | null {
  if (typeof line.productId !== 'number') return null;
  const options = isRecord(line.options) ? line.options : {};
  return [line.productId, options.variationId ?? '', options.color ?? '', options.size ?? '', options.weight ?? ''].join('|');
}

function snapshot(state: unknown): Map<string, { line: unknown; quantity: number }> {
  const lines = new Map<string, { line: unknown; quantity: number }>();
  const cart = isRecord(state) ? state.cart : null;
  const items = isRecord(cart) ? cart.items : null;
  if (!Array.isArray(items)) return lines;
  for (const item of items) {
    if (!isRecord(item)) continue;
    const key = lineKey(item);
    const quantity = typeof item.quantity === 'number' && Number.isFinite(item.quantity) ? item.quantity : 0;
    if (key !== null) lines.set(key, { line: item, quantity });
  }
  return lines;
}

/** What changed between two states of the cart. Exported for tests. */
export function cartLineChanges(before: unknown, after: unknown): CartLineChange[] {
  const earlier = snapshot(before);
  const later = snapshot(after);
  const changes: CartLineChange[] = [];
  for (const [key, now] of later) {
    const units = now.quantity - (earlier.get(key)?.quantity ?? 0);
    if (units !== 0) changes.push({ line: now.line, units });
  }
  for (const [key, was] of earlier) {
    if (!later.has(key) && was.quantity > 0) changes.push({ line: was.line, units: -was.quantity });
  }
  return changes;
}

interface ObservedStore {
  getState: () => unknown;
}

/** Redux middleware. See the note at the top of this file. */
export const cartObserverMiddleware = (store: ObservedStore) => (next: (action: unknown) => unknown) => (action: unknown): unknown => {
  let type = '';
  let before: unknown = null;
  try {
    if (changeListener || restoredListener) {
      type = isRecord(action) && typeof action.type === 'string' ? action.type : '';
      if (changeListener && OBSERVED_CART_ACTIONS.has(type)) before = store.getState();
    }
  } catch { type = ''; }

  const result = next(action);

  try {
    if (type === CART_RESTORED_ACTION) {
      restoredListener?.();
    } else if (changeListener && OBSERVED_CART_ACTIONS.has(type)) {
      for (const change of cartLineChanges(before, store.getState())) {
        try { changeListener(change); } catch { /* one listener failure must not hide the next change */ }
      }
    }
  } catch { /* observation only */ }
  return result;
};
