/**
 * WMPC listing departments (2026-10-31).
 *
 * The marketplace has three storefront departments, all backed by the SAME
 * `products` table (no duplicate records):
 *
 *   marketplace — general marketplace products (default homepage/catalog)
 *   food        — restaurants, prepared meals, bakeries, catering, grocery
 *                 and every product of a FOOD vendor
 *   services    — professional service listings (product_type SERVICE/BOOKING,
 *                 service extension rows, SERVICE vendors, and the
 *                 "Services & Professional Services" category tree)
 *
 * A product belongs to a department when ANY of these signals matches:
 *   - its category sits under a department root category (resolved by slug),
 *   - food: `food_attributes` is set OR the vendor's `vendor_type` is FOOD,
 *   - services: `product_type` is SERVICE/BOOKING OR it has a
 *     `service_extension` row OR the vendor's `vendor_type` is SERVICE.
 *
 * The where-builders below are used at the DATABASE level by the storefront
 * feed, top-selling, recommendations, catalog list, search and flash-sale
 * queries, so the separation is enforced by the API responses — never by
 * frontend hiding.
 */
import { Prisma } from '@prisma/client';

export const DEPARTMENTS = ['marketplace', 'food', 'services', 'all'] as const;
export type Department = (typeof DEPARTMENTS)[number];

/** Top-level category roots that own each department (slugs are unique). */
export const DEPARTMENT_ROOT_SLUGS: Record<Exclude<Department, 'all'>, string[]> = {
  food: ['food-drinks', 'food-restaurants-catering'],
  services: ['services-professional-services'],
  marketplace: [],
};

/** Vendor types that pin a vendor (and therefore all its listings) to a department. */
export const DEPARTMENT_VENDOR_TYPES: Record<Exclude<Department, 'all'>, string[]> = {
  food: ['FOOD'],
  services: ['SERVICE'],
  marketplace: [],
};

/** Product types that count as professional service listings. */
export const SERVICE_PRODUCT_TYPES = ['SERVICE', 'BOOKING'] as const;

export function normalizeDepartment(input: unknown, fallback: Department = 'marketplace'): Department {
  if (typeof input !== 'string') return fallback;
  const value = input.trim().toLowerCase();
  return (DEPARTMENTS as readonly string[]).includes(value) ? (value as Department) : fallback;
}

// ---- Category-tree resolution (cached; the category table is small) ----

interface CategoryRow { id: number; slug: string; parent_id: number | null }

interface DepartmentCategoryCache {
  at: number;
  rows: CategoryRow[];
  byDepartment: Map<Exclude<Department, 'all'>, number[]>;
}

const CATEGORY_TREE_TTL_MS = 5 * 60_000;
let categoryTreeCache: DepartmentCategoryCache | null = null;

type CategoryReader = Pick<Prisma.TransactionClient, 'productCategory'>;

/** Invalidate the cached category tree (category writes call this). */
export function invalidateDepartmentCategoryCache(): void {
  categoryTreeCache = null;
}

async function loadCategoryTree(db: CategoryReader): Promise<CategoryRow[]> {
  if (categoryTreeCache && Date.now() - categoryTreeCache.at < CATEGORY_TREE_TTL_MS) {
    return categoryTreeCache.rows;
  }
  const rows = await db.productCategory.findMany({ select: { id: true, slug: true, parent_id: true } });
  categoryTreeCache = { at: Date.now(), rows, byDepartment: new Map() };
  return rows;
}

/**
 * All category ids (the roots plus every descendant, any depth) that belong
 * to a department. Resolved by walking each row up its parent chain to a
 * department root — never by name matching, so e.g. "Food Storage Containers"
 * under Kitchen & Dining stays a general product.
 */
export async function departmentCategoryIds(
  db: CategoryReader,
  department: Exclude<Department, 'all'>,
): Promise<number[]> {
  const rows = await loadCategoryTree(db);
  const cached = categoryTreeCache!.byDepartment.get(department);
  if (cached) return cached;
  const roots = new Set(rows.filter((row) => DEPARTMENT_ROOT_SLUGS[department].includes(row.slug)).map((row) => row.id));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const ids = new Set<number>();
  for (const row of rows) {
    let current: CategoryRow | undefined = row;
    let guard = 0;
    while (current && guard++ < 32) {
      if (roots.has(current.id)) { ids.add(row.id); break; }
      current = current.parent_id ? byId.get(current.parent_id) : undefined;
    }
  }
  const list = [...ids];
  categoryTreeCache!.byDepartment.set(department, list);
  return list;
}

// ---- Pure where-builders (unit-testable without a DB) ----

export function foodDepartmentWhere(categoryIds: number[]): Prisma.ProductWhereInput {
  return {
    OR: [
      ...(categoryIds.length ? [{ category_id: { in: categoryIds } }] : []),
      { food_attributes: { not: Prisma.DbNull } },
      { vendor: { vendor_profile: { vendor_type: { in: DEPARTMENT_VENDOR_TYPES.food as never } } } },
    ],
  };
}

export function servicesDepartmentWhere(categoryIds: number[]): Prisma.ProductWhereInput {
  return {
    OR: [
      { product_type: { in: [...SERVICE_PRODUCT_TYPES] as never } },
      { service_extension: { isNot: null } },
      ...(categoryIds.length ? [{ category_id: { in: categoryIds } }] : []),
      { vendor: { vendor_profile: { vendor_type: { in: DEPARTMENT_VENDOR_TYPES.services as never } } } },
    ],
  };
}

/**
 * General-marketplace filter: everything EXCEPT food and service listings.
 * Used as the default for the homepage feed, catalog and search so those
 * surfaces stay dedicated to general marketplace shopping.
 */
export function marketplaceDepartmentWhere(foodCategoryIds: number[], serviceCategoryIds: number[]): Prisma.ProductWhereInput {
  return {
    AND: [
      { product_type: { notIn: [...SERVICE_PRODUCT_TYPES] as never } },
      { service_extension: { is: null } },
      { food_attributes: { equals: Prisma.DbNull } },
      {
        vendor: {
          OR: [
            { vendor_profile: { is: null } },
            { vendor_profile: { vendor_type: { notIn: [...DEPARTMENT_VENDOR_TYPES.food, ...DEPARTMENT_VENDOR_TYPES.services] as never } } },
          ],
        },
      },
      ...(foodCategoryIds.length || serviceCategoryIds.length
        ? [{
            // SQL NOT IN yields UNKNOWN for NULL. Explicitly retain
            // uncategorized marketplace listings instead of filtering them
            // out alongside food/service category IDs.
            OR: [
              { category_id: null },
              { category_id: { notIn: [...foodCategoryIds, ...serviceCategoryIds] } },
            ],
          }]
        : []),
    ],
  };
}

/** Department filter for a product query; `null` for `all` (no filtering). */
export async function productDepartmentFilter(
  db: CategoryReader,
  department: Department,
): Promise<Prisma.ProductWhereInput | null> {
  if (department === 'all') return null;
  if (department === 'food') return foodDepartmentWhere(await departmentCategoryIds(db, 'food'));
  if (department === 'services') return servicesDepartmentWhere(await departmentCategoryIds(db, 'services'));
  return marketplaceDepartmentWhere(
    await departmentCategoryIds(db, 'food'),
    await departmentCategoryIds(db, 'services'),
  );
}

/** AND-merge a department filter into an existing where object. */
export function applyDepartmentWhere<T extends Record<string, unknown>>(
  where: T,
  filter: Prisma.ProductWhereInput | null,
): T {
  if (!filter) return where;
  const existingAnd: unknown[] = Array.isArray(where.AND) ? where.AND : [];
  return { ...where, AND: [...existingAnd, filter] };
}

// ---- Classification of a single product row (recommendation scoping) ----

export interface ClassifiableProduct {
  product_type?: string | null;
  food_attributes?: unknown;
  category_id?: number | null;
  vendor_type?: string | null;
}

export function classifyProductDepartment(
  product: ClassifiableProduct,
  foodCategoryIds: number[] | Set<number>,
  serviceCategoryIds: number[] | Set<number>,
): Exclude<Department, 'all'> {
  const foodIds = foodCategoryIds instanceof Set ? foodCategoryIds : new Set(foodCategoryIds);
  const serviceIds = serviceCategoryIds instanceof Set ? serviceCategoryIds : new Set(serviceCategoryIds);
  if (product.food_attributes != null) return 'food';
  if (product.vendor_type === 'FOOD') return 'food';
  if (product.category_id != null && foodIds.has(product.category_id)) return 'food';
  if (product.product_type && (SERVICE_PRODUCT_TYPES as readonly string[]).includes(product.product_type)) return 'services';
  if (product.vendor_type === 'SERVICE') return 'services';
  if (product.category_id != null && serviceIds.has(product.category_id)) return 'services';
  return 'marketplace';
}
