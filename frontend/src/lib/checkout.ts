// ============================================================
// Session 4 Deep Batch 2 — checkout idempotency key derivation
// One key per browser-tab attempt, persisted until full success. A changed
// signature requires recovery, never silently replacing an in-flight key.
// This is only a local guard; the server remains responsible for cross-client
// and concurrent multi-vendor idempotency.
// ============================================================

export interface CheckoutGroupLike {
  vendorId: number;
  items: { productId: number; licenseRevisionId?: number; quantity: number; options?: { variationId?: number; color?: string; size?: string; weight?: string } }[];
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
        .map((i) => `${i.productId}${i.licenseRevisionId ? `@${i.licenseRevisionId}` : ''}${i.options ? `[${[i.options.variationId ?? '', i.options.color, i.options.size, i.options.weight].join('|')}]` : ''}x${i.quantity}`)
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

/** The existing attempt cannot safely be replaced until its orders are reviewed. */
export class CheckoutRecoveryRequired extends Error {
  constructor() {
    super('This checkout may already have created orders. Review your order history before trying again.');
    this.name = 'CheckoutRecoveryRequired';
  }
}

/** Reuse the original attempt, or stop before posting any changed vendor group. */
export function resolveCheckoutKey(signature: string): string {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(STORAGE_KEY);
  } catch {
    throw new CheckoutRecoveryRequired();
  }
  if (raw !== null) {
    let stored: { signature?: unknown; key?: unknown };
    try { stored = JSON.parse(raw); } catch { throw new CheckoutRecoveryRequired(); }
    if (!stored || typeof stored.key !== 'string' || stored.key.length < 8 || stored.signature !== signature) {
      throw new CheckoutRecoveryRequired();
    }
    return stored.key;
  }
  const key = newCheckoutKey();
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ signature, key }));
  } catch {
    // A key which cannot survive a reload is unsafe after an ambiguous request.
    throw new CheckoutRecoveryRequired();
  }
  return key;
}

/** Call after a fully successful checkout so the next cart gets a fresh key. */
export function clearCheckoutKey(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignored */
  }
}
