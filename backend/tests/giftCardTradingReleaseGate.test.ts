import { describe, expect, it } from 'vitest';
import { getGiftCardTradingReleaseGate } from '../src/services/giftCardTrading/releaseGate.js';

describe('gift-card trading release kill switch', () => {
  it('fails closed when the toggle or either independent approval is absent', () => {
    expect(getGiftCardTradingReleaseGate({}).enabled).toBe(false);
    expect(getGiftCardTradingReleaseGate({
      WMPC_GIFT_CARD_TRADING_ENABLED: 'true',
      WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: 'authorization-approval-1',
    }).blockers).toEqual(['WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID is missing or invalid']);
    expect(getGiftCardTradingReleaseGate({
      WMPC_GIFT_CARD_TRADING_ENABLED: 'true',
      WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: 'settlement-approval-1',
    }).blockers).toEqual(['WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID is missing or invalid']);
  });

  it('opens only when explicitly enabled with both independent approval references', () => {
    expect(getGiftCardTradingReleaseGate({
      WMPC_GIFT_CARD_TRADING_ENABLED: 'true',
      WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: ' authorization-approval-1 ',
      WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: 'settlement-approval-1',
    })).toEqual({ enabled: true, blockers: [] });
  });

  it('rejects too-short approval references instead of treating placeholders as approval', () => {
    expect(getGiftCardTradingReleaseGate({
      WMPC_GIFT_CARD_TRADING_ENABLED: 'true',
      WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: 'approved',
      WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: 'ok',
    }).enabled).toBe(false);
  });

  it('does not enable for truthy-looking but non-canonical toggle values', () => {
    expect(getGiftCardTradingReleaseGate({
      WMPC_GIFT_CARD_TRADING_ENABLED: '1',
      WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: 'authorization-approval-1',
      WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: 'settlement-approval-1',
    }).enabled).toBe(false);
  });
});
