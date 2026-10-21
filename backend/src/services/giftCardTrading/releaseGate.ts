import { createError } from '../../middleware/errorHandler.js';

export interface GiftCardTradingReleaseGate {
  enabled: boolean;
  blockers: string[];
}

/**
 * Defense-in-depth release switch for customer-facing gift-card trading and
 * its dedicated wallet-payout flow. Provider and product database flags alone
 * must never be sufficient to expose a newly configured provider to customers.
 * The approval identifiers are deployment-controlled references to the
 * separately reviewed authorization and settlement evidence; they are not
 * provider credentials and must not contain secrets.
 */
export function getGiftCardTradingReleaseGate(
  environment: Record<string, string | undefined> = process.env,
): GiftCardTradingReleaseGate {
  const blockers: string[] = [];
  if (environment.WMPC_GIFT_CARD_TRADING_ENABLED !== 'true') {
    blockers.push('WMPC_GIFT_CARD_TRADING_ENABLED is not true');
  }
  const authorizationApprovalId = environment.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID?.trim();
  if (!authorizationApprovalId || authorizationApprovalId.length < 8 || authorizationApprovalId.length > 120) {
    blockers.push('WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID is missing or invalid');
  }
  const settlementApprovalId = environment.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID?.trim();
  if (!settlementApprovalId || settlementApprovalId.length < 8 || settlementApprovalId.length > 120) {
    blockers.push('WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID is missing or invalid');
  }
  return { enabled: blockers.length === 0, blockers };
}

export function assertGiftCardTradingReleaseEnabled(): void {
  if (!getGiftCardTradingReleaseGate().enabled) {
    throw createError(
      503,
      'GIFT_CARD_TRADING_DISABLED',
      'Gift-card trading and its dedicated payout capability are not enabled for this environment',
    );
  }
}
