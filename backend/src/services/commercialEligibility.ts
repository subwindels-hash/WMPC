export type CommercialActivity = 'BUY' | 'SELL' | 'EXCHANGE' | 'BULK';

/** Evidence references point to controlled records; they are not proof by themselves. */
export interface CommercialApprovalRecord {
  nigerianMerchantAccepted: boolean;
  apiAccessApproved: boolean;
  marketplaceResaleApproved: boolean;
  legalReviewApproved: boolean;
  paymentProcessingApproved: boolean;
  permittedActivities: CommercialActivity[];
  approvedCountries: string[];
  settlementCurrencies: string[];
  providerConfirmationReference: string;
  legalReviewReference: string;
  paymentApprovalReference: string;
  providerConfirmationDate: string;
  reviewExpiresAt?: string;
}

export function isCommercialActivityAllowed(
  record: unknown,
  activity: CommercialActivity,
  country?: string,
  now = new Date(),
  settlementCurrency?: string,
): boolean {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  const approval = record as Record<string, unknown>;
  const activities = Array.isArray(approval.permittedActivities) ? approval.permittedActivities : [];
  const countries = Array.isArray(approval.approvedCountries) ? approval.approvedCountries : [];
  const currencies = Array.isArray(approval.settlementCurrencies) ? approval.settlementCurrencies : [];
  const date = typeof approval.providerConfirmationDate === 'string' ? Date.parse(approval.providerConfirmationDate) : NaN;
  const expiration = typeof approval.reviewExpiresAt === 'string' ? Date.parse(approval.reviewExpiresAt) : NaN;
  const evidencePresent = [
    approval.providerConfirmationReference,
    approval.legalReviewReference,
    approval.paymentApprovalReference,
  ].every((value) => typeof value === 'string' && value.trim().length > 0);
  const approvalCurrent = Number.isFinite(date) && (
    approval.reviewExpiresAt === undefined ||
    (typeof approval.reviewExpiresAt === 'string' && Number.isFinite(expiration) && expiration > now.getTime())
  );
  if (
    approval.nigerianMerchantAccepted !== true ||
    approval.apiAccessApproved !== true ||
    approval.marketplaceResaleApproved !== true ||
    approval.legalReviewApproved !== true ||
    approval.paymentProcessingApproved !== true ||
    countries.length === 0 || currencies.length === 0 ||
    !evidencePresent || !approvalCurrent || !activities.includes(activity)
  ) return false;
  const countryAllowed = !country || countries.some((value) => typeof value === 'string' && value.toUpperCase() === country.toUpperCase());
  const currencyAllowed = !settlementCurrency || currencies.some((value) => typeof value === 'string' && value.toUpperCase() === settlementCurrency.toUpperCase());
  return countryAllowed && currencyAllowed;
}
