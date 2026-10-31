import { describe, it, expect } from 'vitest';
import {
  locationAvailable,
  canDeductAvailable,
  allocateAcrossBranches,
  isReservationExpired,
  offlineIdempotencyKey,
  onlineIdempotencyKey,
  isRetailMovementType,
  RETAIL_MOVEMENT_TYPES,
} from '../src/services/retail/retailTypes.js';

describe('location availability (authoritative per-branch math)', () => {
  it('computes available = on_hand - reserved - damaged, never negative', () => {
    expect(locationAvailable(100, 0)).toBe(100);
    expect(locationAvailable(100, 40)).toBe(60);
    expect(locationAvailable(100, 40, 10)).toBe(50);
    expect(locationAvailable(5, 10)).toBe(0);
    expect(locationAvailable(-3, 0)).toBe(0);
  });

  it('guards deductions: only available stock can be sold', () => {
    // 100 in stock, 99 reserved by online orders -> POS may sell 1.
    expect(canDeductAvailable(100, 99, 1)).toBe(true);
    expect(canDeductAvailable(100, 99, 2)).toBe(false);
    // Reserved stock is never POS-sellable.
    expect(canDeductAvailable(1, 1, 1)).toBe(false);
    // Damaged units are not sellable.
    expect(canDeductAvailable(10, 0, 9, 2)).toBe(false);
    expect(canDeductAvailable(10, 0, 8, 2)).toBe(true);
    // Non-positive quantities are invalid.
    expect(canDeductAvailable(10, 0, 0)).toBe(false);
    expect(canDeductAvailable(10, 0, -1)).toBe(false);
  });
});

describe('simulate the Phase-4 example table', () => {
  it('stays consistent across POS + online + receiving', () => {
    let onHand = 100;
    let reserved = 0;
    // POS sells 5
    expect(canDeductAvailable(onHand, reserved, 5)).toBe(true);
    onHand -= 5;
    expect(onHand).toBe(95);
    expect(locationAvailable(onHand, reserved)).toBe(95);
    // Online customer buys 3 -> reserve then commit
    expect(canDeductAvailable(onHand, reserved, 3)).toBe(true);
    reserved += 3;
    expect(locationAvailable(onHand, reserved)).toBe(92);
    onHand -= 3;
    reserved -= 3;
    expect(locationAvailable(onHand, reserved)).toBe(92);
    // Supermarket receives 20
    onHand += 20;
    expect(onHand).toBe(112);
    expect(locationAvailable(onHand, reserved)).toBe(112);
  });
});

describe('allocation across branches (online fulfilment)', () => {
  const branches = [
    { branchId: 1, availableByProduct: new Map([[1, 50], [2, 0]]) },
    { branchId: 2, availableByProduct: new Map([[1, 25], [2, 15]]) },
  ];

  it('allocates single-branch when possible', () => {
    const takes = allocateAcrossBranches([{ productId: 1, quantity: 30 }], branches);
    expect(takes).toEqual([{ branchId: 1, productId: 1, quantity: 30 }]);
  });

  it('splits across branches when one branch is short', () => {
    const takes = allocateAcrossBranches([{ productId: 1, quantity: 70 }], branches);
    expect(takes).toEqual([
      { branchId: 1, productId: 1, quantity: 50 },
      { branchId: 2, productId: 1, quantity: 20 },
    ]);
  });

  it('returns null when the lines cannot be covered (no oversell)', () => {
    expect(allocateAcrossBranches([{ productId: 1, quantity: 76 }], branches)).toBeNull();
    expect(allocateAcrossBranches([{ productId: 2, quantity: 16 }], branches)).toBeNull();
  });

  it('does not mutate the input availability maps', () => {
    allocateAcrossBranches([{ productId: 1, quantity: 10 }], branches);
    expect(branches[0].availableByProduct.get(1)).toBe(50);
  });
});

describe('reservation expiry', () => {
  it('flags only reservations whose deadline passed', () => {
    const now = new Date('2026-10-31T12:00:00Z');
    expect(isReservationExpired(new Date('2026-10-31T11:59:00Z'), now)).toBe(true);
    expect(isReservationExpired(new Date('2026-10-31T12:01:00Z'), now)).toBe(false);
    expect(isReservationExpired(null, now)).toBe(false);
  });
});

describe('idempotency keys (offline + online de-dup)', () => {
  it('same client transaction id -> same key per terminal', () => {
    const a = offlineIdempotencyKey(7, 'uuid-abc-123');
    const b = offlineIdempotencyKey(7, 'uuid-abc-123');
    expect(a).toBe(b);
  });
  it('different terminals never collide (no cross-device dedupe)', () => {
    const a = offlineIdempotencyKey(7, 'uuid-abc-123');
    const b = offlineIdempotencyKey(8, 'uuid-abc-123');
    expect(a).not.toBe(b);
  });
  it('offline and online namespaces differ for the same device+txn', () => {
    expect(offlineIdempotencyKey(1, 'x')).not.toBe(onlineIdempotencyKey(1, 'x'));
  });
});

describe('movement type registry', () => {
  it('covers every Phase-6 movement kind', () => {
    for (const t of [
      'INITIAL_STOCK', 'PURCHASE_RECEIVED', 'POS_SALE', 'ONLINE_SALE',
      'RESERVATION', 'RESERVATION_RELEASE', 'CUSTOMER_RETURN', 'SUPPLIER_RETURN',
      'DAMAGED', 'ADJUSTMENT', 'TRANSFER_OUT', 'TRANSFER_IN', 'EXPIRED', 'CORRECTION',
    ]) {
      expect(isRetailMovementType(t)).toBe(true);
    }
    expect(isRetailMovementType('MADE_UP')).toBe(false);
    expect(RETAIL_MOVEMENT_TYPES.length).toBe(14);
  });
});
