// ============================================================
// Session 4 Deep Batch 2 — checkout idempotency key derivation
// One stable key per checkout attempt (signature-keyed, persisted in
// sessionStorage until success): retries after a partial multi-vendor
// failure replay already-placed vendor groups via orders.idempotency_key
// instead of creating (and paying for) duplicates.
// ============================================================

export interface CheckoutGroupLike {
  vendorId: number;
  items: { productId: number; licenseRevisionId?: number; quantity: number; options?: { color?: string; size?: string; weight?: string } }[];
}

/** Deterministic signature of "what is being checked out right now". */
export function checkoutSignature(
  groups: CheckoutGroupLike[],
  couponCode: string,
  paymentMethod: string
): string {
  const groupSig = groups
    .map((g) => {
      const items = g.items
        .map((i) => `${i.productId}${i.licenseRevisionId ? `@${i.licenseRevisionId}` : ''}${i.options ? `[${[i.options.color, i.options.size, i.options.weight].join('|')}]` : ''}x${i.quantity}`)
        .sort()
        .join('+');
      return `${g.vendorId}[${items}]`;
    })
    .sort()
    .join('|');
  return `${paymentMethod}::${couponCode.trim().toUpperCase()}::${groupSig}`;
}

/** Per-vendor-group order idempotency key derived from the checkout key. */
export function groupOrderKey(checkoutKey: string, vendorId: number): string {
  return `${checkoutKey}-v${vendorId}`;
}

const STORAGE_KEY = 'wmpc:checkoutKey';

function newCheckoutKey(): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `CO-${rand}`;
}

/**
 * Resolve the idempotency key for the current checkout. Same signature →
 * same key (retry-replays); changed cart/coupon/method → fresh key (a
 * materially different checkout must never replay old orders).
 */
export function resolveCheckoutKey(signature: string): string {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const stored = JSON.parse(raw) as { signature?: string; key?: string };
      if (stored.signature === signature && typeof stored.key === 'string' && stored.key.length >= 8) {
        return stored.key;
      }
    }
    const key = newCheckoutKey();
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ signature, key }));
    return key;
  } catch {
    // sessionStorage unavailable (private mode etc.) — fall back to a
    // per-render key; the server-side idempotency column still protects
    // against double submits while the page is alive.
    return resolveCheckoutKeyEphemeral(signature);
  }
}

let ephemeral: { signature: string; key: string } | null = null;
function resolveCheckoutKeyEphemeral(signature: string): string {
  if (!ephemeral || ephemeral.signature !== signature) {
    ephemeral = { signature, key: newCheckoutKey() };
  }
  return ephemeral.key;
}

/** Call after a fully successful checkout so the next cart gets a fresh key. */
export function clearCheckoutKey(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignored */
  }
  ephemeral = null;
}
