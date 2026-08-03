import { describe, it, expect } from 'vitest';
import { shouldSendReminder } from '../src/services/cartRecovery.service.js';
import { resolveRefundSource } from '../src/services/refund.service.js';

describe('cart recovery: reminder decision (pure)', () => {
  const HOUR = 60 * 60 * 1000;

  it('fires when age >= threshold and not previously sent', () => {
    expect(shouldSendReminder(2 * HOUR, 1 * HOUR, null)).toBe(true);
    expect(shouldSendReminder(1 * HOUR, 1 * HOUR, null)).toBe(true); // boundary inclusive
  });

  it('does not fire before the threshold', () => {
    expect(shouldSendReminder(30 * 60 * 1000, 1 * HOUR, null)).toBe(false);
  });

  it('does not fire again if already sent', () => {
    expect(shouldSendReminder(5 * HOUR, 1 * HOUR, new Date())).toBe(false);
  });

  it('escalates across 1h/24h/72h independently', () => {
    // 25h old, 1h sent but 24h not
    expect(shouldSendReminder(25 * HOUR, 24 * HOUR, null)).toBe(true);
    expect(shouldSendReminder(25 * HOUR, 1 * HOUR, new Date())).toBe(false);
  });
});

describe('refund: source resolution (pure)', () => {
  it('prefers escrow while funds are held', () => {
    expect(resolveRefundSource('PAID', 'HELD')).toBe('escrow');
    expect(resolveRefundSource('PROCESSING', 'PARTIALLY_RELEASED')).toBe('escrow');
  });

  it('falls back to vendor wallet after delivery/completion', () => {
    expect(resolveRefundSource('DELIVERED', 'RELEASED')).toBe('vendor_wallet');
    expect(resolveRefundSource('COMPLETED', 'RELEASED')).toBe('vendor_wallet');
  });

  it('routes to gateway when escrow is not holding and order not delivered', () => {
    // Escrow not HELD/PARTIAL and order not DELIVERED/COMPLETED → gateway/chargeback.
    expect(resolveRefundSource('SHIPPED', 'RELEASED')).toBe('gateway');
    expect(resolveRefundSource('CANCELLED', 'RELEASED')).toBe('gateway');
    // Funds held in escrow refund from escrow even for a pending order.
    expect(resolveRefundSource('PENDING', 'HELD')).toBe('escrow');
  });
});
