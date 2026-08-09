import { describe, it, expect } from 'vitest';
import { loveReference } from '../src/services/showLove.service.js';
import { canClaimRefund, resolveRefundSource } from '../src/services/refund.service.js';
import { canRefundServiceOrder, serviceRefundReference } from '../src/services/nigerianService.service.js';
import { restockEligible } from '../src/services/productInventory.service.js';

// ============================================================
// Session 8 — Deep Batch 2 repair tests (Steps 90–99)
// Pure helpers only, no DB. Covers the money-safety decision tables
// introduced by the repairs: Show Love reference idempotency, refund
// claimability + source routing, Nigerian service refund claimability,
// and the order-lifecycle stock restock gate.
// ============================================================

describe('show love: reference idempotency (Deep Batch 2)', () => {
  it('is deterministic when an idempotency key is supplied', () => {
    expect(loveReference(1, 2, 'gift-abc')).toBe('LOVE-1-gift-abc');
    expect(loveReference(1, 2, 'gift-abc', 12345)).toBe('LOVE-1-gift-abc');
  });

  it('is unique per send without a key (epoch component)', () => {
    const a = loveReference(1, 2, undefined, 1000);
    const b = loveReference(1, 2, undefined, 2000);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^LOVE-1-2-\d+$/);
  });

  it('distinguishes senders and recipients', () => {
    expect(loveReference(1, 2, 'k')).not.toBe(loveReference(2, 1, 'k'));
  });
});

describe('refund: claimability + source routing (Deep Batch 2)', () => {
  it('only PENDING refunds can be claimed for approval', () => {
    expect(canClaimRefund('PENDING')).toBe(true);
    expect(canClaimRefund('PROCESSING')).toBe(false);
    expect(canClaimRefund('APPROVED')).toBe(false);
    expect(canClaimRefund('COMPLETED')).toBe(false);
    expect(canClaimRefund('REJECTED')).toBe(false);
  });

  it('routes escrow-held orders to escrow refund', () => {
    expect(resolveRefundSource('PAID', 'HELD')).toBe('escrow');
    expect(resolveRefundSource('DELIVERED', 'PARTIALLY_RELEASED')).toBe('escrow');
  });

  it('routes completed/delivered released orders to the vendor wallet', () => {
    expect(resolveRefundSource('COMPLETED', 'RELEASED')).toBe('vendor_wallet');
    expect(resolveRefundSource('DELIVERED', 'RELEASED')).toBe('vendor_wallet');
  });

  it('fails closed to gateway for released, non-delivered orders', () => {
    expect(resolveRefundSource('SHIPPED', 'RELEASED')).toBe('gateway');
    expect(resolveRefundSource('PROCESSING', 'RELEASED')).toBe('gateway');
  });
});

describe('nigerian services: refund claimability (Deep Batch 2)', () => {
  it('refunds while the order is initiated or processing', () => {
    expect(canRefundServiceOrder('INITIATED')).toBe(true);
    expect(canRefundServiceOrder('PROCESSING')).toBe(true);
  });

  it('never refunds terminal or unpaid states', () => {
    expect(canRefundServiceOrder('REFUNDED')).toBe(false);
    expect(canRefundServiceOrder('SUCCESS')).toBe(false);
    expect(canRefundServiceOrder('FAILED')).toBe(false);
    expect(canRefundServiceOrder('PENDING')).toBe(false);
  });

  it('uses a deterministic per-order refund reference', () => {
    expect(serviceRefundReference(42)).toBe('NGREFUND-42');
    expect(serviceRefundReference(42)).toBe(serviceRefundReference(42));
    expect(serviceRefundReference(42)).not.toBe(serviceRefundReference(43));
  });
});

describe('inventory: restock gate (Deep Batch 2, Step 91)', () => {
  it('restocks only orders that were previously paid', () => {
    expect(restockEligible('PAID')).toBe(true);
    expect(restockEligible('PROCESSING')).toBe(true);
    expect(restockEligible('SHIPPED')).toBe(true);
    expect(restockEligible('DELIVERED')).toBe(true);
    expect(restockEligible('COMPLETED')).toBe(true);
  });

  it('never restocks never-paid or already-terminal orders', () => {
    expect(restockEligible('PENDING')).toBe(false);
    expect(restockEligible('CANCELLED')).toBe(false);
    expect(restockEligible('REFUNDED')).toBe(false);
  });
});
