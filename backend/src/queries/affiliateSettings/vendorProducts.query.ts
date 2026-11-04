import type { Prisma, Product } from '@prisma/client';

export type VendorAffiliateProductSettings = Pick<
  Product,
  | 'id'
  | 'name'
  | 'price'
  | 'currency'
  | 'status'
  | 'images'
  | 'affiliate_enabled'
  | 'affiliate_approved'
  | 'affiliate_commission_rate'
  | 'affiliate_calculation_method'
  | 'affiliate_terms'
  | 'product_type'
>;

/** Query boundary kept separate to bound strict TypeScript inference for the
 * generated Product delegate. The selected fields are the existing vendor
 * settings payload; no data is added or omitted. */
export async function findVendorAffiliateProducts(
  dbtx: Prisma.TransactionClient,
  vendorId: number,
): Promise<VendorAffiliateProductSettings[]> {
  return dbtx.product.findMany({
    where: { vendor_id: vendorId },
    select: {
      id: true,
      name: true,
      price: true,
      currency: true,
      status: true,
      images: true,
      affiliate_enabled: true,
      affiliate_approved: true,
      affiliate_commission_rate: true,
      affiliate_calculation_method: true,
      affiliate_terms: true,
      product_type: true,
    },
    orderBy: { created_at: 'desc' },
    take: 500,
  });
}
