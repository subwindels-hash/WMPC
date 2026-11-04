import type { AffiliateProgram, Prisma } from '@prisma/client';

/** Query boundary kept separate to bound strict TypeScript inference for the
 * large generated Prisma delegate types. This preserves the service's query and
 * returns the same complete program record. */
export async function findVendorAffiliateProgram(
  dbtx: Prisma.TransactionClient,
  vendorId: number,
): Promise<AffiliateProgram | null> {
  return dbtx.affiliateProgram.findUnique({ where: { vendor_id: vendorId } });
}
