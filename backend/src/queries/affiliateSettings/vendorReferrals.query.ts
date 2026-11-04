import type { AffiliateReferral, Prisma } from '@prisma/client';

export type VendorAffiliateReferralSummary = Pick<
  AffiliateReferral,
  'status' | 'commission_amount' | 'order_id'
>;

/** Narrow referral projection used to build vendor-facing affiliate totals. */
export async function findVendorAffiliateReferralSummaries(
  dbtx: Prisma.TransactionClient,
  vendorId: number,
): Promise<VendorAffiliateReferralSummary[]> {
  return dbtx.affiliateReferral.findMany({
    where: { vendor_id: vendorId },
    select: { status: true, commission_amount: true, order_id: true },
  });
}
