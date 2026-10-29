/**
 * Reads the real variant definitions for the products in context.
 *
 * Kept apart from `assistantVariants.ts` so the parsing and wording stay
 * Prisma-free (and type-checkable under the backend memory ceiling).
 */
import { withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { VariantProduct } from './assistantVariants.js';

type VariantsDb = {
  product: { findMany: (args: unknown) => Promise<Array<{ id: number; name: string; variant_options: unknown }>> };
};

export interface VariantLookup extends VariantProduct {
  /** False when the listing is no longer ACTIVE (withdrawn or unpublished). */
  found: boolean;
}

/**
 * Only ACTIVE listings are read: a draft or archived product must never be
 * described as something a shopper can buy an option of. A listing that has
 * since been withdrawn is reported as such rather than as "no options".
 */
export async function variantOptionsFor(products: Array<{ id: number; title: string; vendor?: string | null }>): Promise<VariantLookup[]> {
  const ids = products.map(product => product.id).filter(id => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return [];
  return withFreshTenantContext(getServiceContext('assistantVariantsQuery') as never, async tx => {
    const db = tx as unknown as VariantsDb;
    const rows = await db.product.findMany({ where: { id: { in: ids }, status: 'ACTIVE' }, select: { id: true, name: true, variant_options: true } }).catch(() => []);
    const byId = new Map(rows.map(row => [row.id, row]));
    return products.map(product => {
      const row = byId.get(product.id);
      return {
        id: product.id,
        // The catalogue title wins when the listing is readable; the caller's
        // copy is only a fallback for a listing that has since been withdrawn.
        title: row?.name ?? product.title,
        vendor: product.vendor ?? null,
        raw: row?.variant_options ?? null,
        found: Boolean(row),
      };
    });
  });
}
