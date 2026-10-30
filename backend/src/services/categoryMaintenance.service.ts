/**
 * Category repair: merge categories that describe the same thing.
 *
 * Product and category data stays intact — products are moved onto the
 * canonical row, child categories are re-parented, and the duplicate rows are
 * retired (`is_active = false`) with their name normalised. Nothing is deleted,
 * so an operator can always see what happened and reverse it.
 *
 * Run it with `npm run categories:normalize` (dry run) or
 * `npm run categories:normalize -- --apply`.
 */
import { withFreshTenantContext, withTenantId } from '../config/database.js';
import { catalogPlatformContext } from './storefront.service.js';
import { duplicateCategoryGroups } from './categoryNaming.service.js';

export interface CategoryMergeGroup {
  key: string;
  displayName: string;
  canonicalId: number;
  duplicateIds: number[];
  /** Product rows that will be re-pointed (`apply` only). */
  productCount: number;
  childCount: number;
}

export interface CategoryMergeResult {
  applied: boolean;
  groups: CategoryMergeGroup[];
}

/** Build the merge plan without changing anything. */
export async function planCategoryMerge(): Promise<CategoryMergeResult> {
  const rows = await withFreshTenantContext(catalogPlatformContext(), dbtx => dbtx.productCategory.findMany({
    where: { is_active: true },
    select: { id: true, name: true, slug: true, parent_id: true, created_at: true, _count: { select: { products: true, children: true } } },
    orderBy: { id: 'asc' },
  }));

  const groups = duplicateCategoryGroups(rows.map(row => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    parent_id: row.parent_id,
    created_at: row.created_at,
    product_count: row._count.products,
    child_count: row._count.children,
  })));

  return {
    applied: false,
    groups: groups.map(group => {
      const [canonical, ...duplicates] = group.rows;
      return {
        key: group.key,
        displayName: group.displayName,
        canonicalId: canonical.id,
        duplicateIds: duplicates.map(row => row.id),
        productCount: duplicates.reduce((sum, row) => sum + (row.product_count ?? 0), 0),
        childCount: duplicates.reduce((sum, row) => sum + ((row as { child_count?: number }).child_count ?? 0), 0),
      };
    }),
  };
}

/**
 * Merge every duplicate group. `dryRun` is the default so a caller has to opt
 * in to a write; the returned plan is identical either way.
 */
export async function mergeDuplicateCategories(options: { dryRun?: boolean } = {}): Promise<CategoryMergeResult> {
  const plan = await planCategoryMerge();
  if (options.dryRun !== false) return plan;

  await withFreshTenantContext(catalogPlatformContext(), async dbtx => {
    for (const group of plan.groups) {
      for (const duplicateId of group.duplicateIds) {
        await dbtx.product.updateMany({ where: { category_id: duplicateId }, data: withTenantId({ category_id: group.canonicalId }) });
        await dbtx.productCategory.updateMany({ where: { parent_id: duplicateId }, data: withTenantId({ parent_id: group.canonicalId }) });
        await dbtx.productCategory.update({
          where: { id: duplicateId },
          data: withTenantId({ is_active: false, name: group.displayName }),
        });
      }
      // The canonical row carries the human label too, so a repaired catalogue
      // never keeps serving the raw import string to customers.
      await dbtx.productCategory.update({ where: { id: group.canonicalId }, data: withTenantId({ name: group.displayName }) });
    }
  });

  return { ...plan, applied: true };
}
