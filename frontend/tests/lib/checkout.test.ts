import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  checkoutSignature,
  groupOrderKey,
  resolveCheckoutKey,
  clearCheckoutKey,
  type CheckoutGroupLike,
} from '@/lib/checkout';

// ============================================================
// Checkout idempotency keys.
//
// These keys are what stop a customer being charged twice. On a partial
// multi-vendor failure the client retries, and the server replays
// already-placed vendor groups by orders.idempotency_key instead of creating
// new (payable) orders. Two properties therefore have to hold exactly:
//
//   - the SAME checkout must resolve to the SAME key, or a retry double-charges;
//   - a MATERIALLY DIFFERENT checkout must resolve to a DIFFERENT key, or a
//     real second purchase is silently swallowed as a replay.
// ============================================================

const group = (vendorId: number, items: [number, number][]): CheckoutGroupLike => ({
  vendorId,
  items: items.map(([productId, quantity]) => ({ productId, quantity })),
});

describe('checkoutSignature', () => {
  it('is stable across repeated calls with the same cart', () => {
    const groups = [group(1, [[10, 2]]), group(2, [[20, 1]])];
    expect(checkoutSignature(groups, 'SAVE10', 'CARD')).toBe(
      checkoutSignature(groups, 'SAVE10', 'CARD'),
    );
  });

  it('ignores the order groups and items arrive in', () => {
    // The cart is a set, not a sequence: re-ordering the rendered list must not
    // look like a different checkout and mint a fresh key.
    const a = [group(1, [[10, 2], [11, 1]]), group(2, [[20, 1]])];
    const b = [group(2, [[20, 1]]), group(1, [[11, 1], [10, 2]])];
    expect(checkoutSignature(a, '', 'CARD')).toBe(checkoutSignature(b, '', 'CARD'));
  });

  it('normalises coupon case and surrounding whitespace', () => {
    const groups = [group(1, [[10, 1]])];
    expect(checkoutSignature(groups, '  save10 ', 'CARD')).toBe(
      checkoutSignature(groups, 'SAVE10', 'CARD'),
    );
  });

  it.each([
    ['quantity', [group(1, [[10, 3]])], 'SAVE10', 'CARD'],
    ['product', [group(1, [[11, 2]])], 'SAVE10', 'CARD'],
    ['vendor', [group(3, [[10, 2]])], 'SAVE10', 'CARD'],
    ['coupon', [group(1, [[10, 2]])], 'SAVE20', 'CARD'],
    ['payment method', [group(1, [[10, 2]])], 'SAVE10', 'WALLET'],
    ['an added line', [group(1, [[10, 2], [99, 1]])], 'SAVE10', 'CARD'],
  ])('changes when the %s changes', (_label, groups, coupon, method) => {
    const baseline = checkoutSignature([group(1, [[10, 2]])], 'SAVE10', 'CARD');
    expect(checkoutSignature(groups as CheckoutGroupLike[], coupon as string, method as string))
      .not.toBe(baseline);
  });

  it('distinguishes the same quantities spread across different vendors', () => {
    const oneVendor = [group(1, [[10, 1], [20, 1]])];
    const twoVendors = [group(1, [[10, 1]]), group(2, [[20, 1]])];
    expect(checkoutSignature(oneVendor, '', 'CARD')).not.toBe(
      checkoutSignature(twoVendors, '', 'CARD'),
    );
  });
});

describe('resolveCheckoutKey', () => {
  beforeEach(() => {
    clearCheckoutKey();
  });

  it('returns the same key for a retry of the same checkout', () => {
    const sig = checkoutSignature([group(1, [[10, 2]])], 'SAVE10', 'CARD');
    expect(resolveCheckoutKey(sig)).toBe(resolveCheckoutKey(sig));
  });

  it('mints a new key once the checkout materially changes', () => {
    const first = resolveCheckoutKey(checkoutSignature([group(1, [[10, 2]])], '', 'CARD'));
    const second = resolveCheckoutKey(checkoutSignature([group(1, [[10, 3]])], '', 'CARD'));
    expect(second).not.toBe(first);
  });

  it('persists the key so it survives a page reload mid-checkout', () => {
    const sig = 'CARD::::1[10x2]';
    const key = resolveCheckoutKey(sig);
    const stored = JSON.parse(window.sessionStorage.getItem('wmpc:checkoutKey') as string);
    expect(stored).toEqual({ signature: sig, key });
  });

  it('reuses a key written by a previous page load', () => {
    window.sessionStorage.setItem(
      'wmpc:checkoutKey',
      JSON.stringify({ signature: 'sig-a', key: 'CO-persisted-key' }),
    );
    expect(resolveCheckoutKey('sig-a')).toBe('CO-persisted-key');
  });

  it('discards a stored entry whose key is too short to be genuine', () => {
    // Guards against a truncated or hand-edited sessionStorage value being
    // used as an idempotency key.
    window.sessionStorage.setItem(
      'wmpc:checkoutKey',
      JSON.stringify({ signature: 'sig-a', key: 'short' }),
    );
    const key = resolveCheckoutKey('sig-a');
    expect(key).not.toBe('short');
    expect(key.length).toBeGreaterThanOrEqual(8);
  });

  it('survives a corrupt sessionStorage entry', () => {
    window.sessionStorage.setItem('wmpc:checkoutKey', 'not json {{{');
    expect(resolveCheckoutKey('sig-a')).toMatch(/^CO-/);
  });

  it('still returns a stable per-checkout key when storage is unavailable', () => {
    // Private browsing: reads throw. The key must stay stable for the life of
    // the page so an in-flight retry is still recognised as a replay.
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError: storage disabled');
    });

    const key = resolveCheckoutKey('sig-a');
    expect(key).toMatch(/^CO-/);
    expect(resolveCheckoutKey('sig-a')).toBe(key);
    expect(resolveCheckoutKey('sig-b')).not.toBe(key);
  });
});

describe('clearCheckoutKey', () => {
  it('forces the next checkout to start a fresh key', () => {
    const sig = 'CARD::::1[10x2]';
    const first = resolveCheckoutKey(sig);
    clearCheckoutKey();
    expect(window.sessionStorage.getItem('wmpc:checkoutKey')).toBeNull();
    expect(resolveCheckoutKey(sig)).not.toBe(first);
  });
});

describe('groupOrderKey', () => {
  it('derives a distinct key per vendor group from one checkout key', () => {
    // Multi-vendor checkout splits into one order per vendor; each needs its
    // own idempotency key or the second vendor's order replays the first.
    //
    // The trailing annotation is for secret scanning: an identifier ending in
    // "key" assigned a mixed alphanumeric literal matches gitleaks'
    // generic-api-key heuristic. This is a synthetic fixture, not a credential.
    const checkoutKey = 'CO-abc123def'; // gitleaks:allow
    const keys = [1, 2, 3].map((v) => groupOrderKey(checkoutKey, v));
    expect(new Set(keys).size).toBe(3);
    expect(keys.every((k) => k.startsWith(checkoutKey))).toBe(true);
  });

  it('is deterministic for the same checkout key and vendor', () => {
    expect(groupOrderKey('CO-abc123def', 7)).toBe(groupOrderKey('CO-abc123def', 7));
  });
});
