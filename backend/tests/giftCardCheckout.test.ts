import { describe, it, expect } from 'vitest';
import { redemptionBalance } from '../src/services/giftCardPlatform.service.js';

describe('Gift card checkout math', () => {
  it('calculates remaining redemption balance from completed and partial redemptions', () => {
    const result = redemptionBalance({
      amount: 10000,
      status: 'ACTIVE',
      redemptions: [
        { amount: 2000, status: 'COMPLETED' },
        { amount: 1000, status: 'PARTIAL' },
        { amount: 500, status: 'FAILED' },
      ],
    });
    expect(result.balance).toBe(7000);
    expect(result.canRedeem).toBe(true);
  });

  it('cannot redeem inactive or zero-balance cards', () => {
    expect(redemptionBalance({ amount: 1000, status: 'SUSPENDED', redemptions: [] }).canRedeem).toBe(false);
    expect(redemptionBalance({ amount: 1000, status: 'ACTIVE', redemptions: [{ amount: 1000, status: 'COMPLETED' }] }).canRedeem).toBe(false);
  });
});
