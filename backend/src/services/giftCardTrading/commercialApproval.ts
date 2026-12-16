import { createError } from '../../middleware/errorHandler.js';
import { isCommercialActivityAllowed, type CommercialActivity } from '../commercialEligibility.js';

export function isGiftCardTradingProviderApproved(
  provider: { environment: string; capabilities?: unknown },
  activity: CommercialActivity,
  country?: string,
  now = new Date(),
  settlementCurrency?: string,
): boolean {
  if (provider.environment === 'SANDBOX') return true;
  if (provider.environment !== 'PRODUCTION' || !provider.capabilities || typeof provider.capabilities !== 'object' || Array.isArray(provider.capabilities)) return false;
  const capabilities = provider.capabilities as Record<string, unknown>;
  return isCommercialActivityAllowed(capabilities.commercialApproval, activity, country, now, settlementCurrency);
}

export function assertGiftCardTradingProviderApproved(
  provider: { environment: string; capabilities?: unknown },
  activity: CommercialActivity,
  country?: string,
  settlementCurrency?: string,
): void {
  if (!isGiftCardTradingProviderApproved(provider, activity, country, new Date(), settlementCurrency)) {
    throw createError(403, 'PROVIDER_COMMERCIAL_APPROVAL_REQUIRED', 'This production provider is blocked until Windels Nigerian-merchant eligibility, this activity, the destination country, payment approval, and legal review are documented.');
  }
}
