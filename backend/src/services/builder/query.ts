import type { Prisma } from '@prisma/client';
import type { BuilderQuery, VisibilityCondition } from './schema.js';

// ============================================================
// Query planning + conditional visibility — PURE.
//
// A widget stores a QUERY, never data. At render time the resolver turns that
// query into a Prisma `where`/`orderBy`/`take` and the marketplace returns
// live rows (spec §24). Keeping the planner pure means the exact filter a
// merchant configured is unit-testable, and — critically — that the vendor
// scope is applied here rather than being left to each call site.
// ============================================================

export const MAX_QUERY_LIMIT = 48;

export interface QueryScope {
  /**
   * Storefront the document belongs to — a **VendorProfile id**.
   * NULL = marketplace-wide document.
   */
  vendorId?: number | null;
  /**
   * The **User id** that owns that storefront. Product.vendor_id references
   * `users`, not `vendor_profiles`, so scoping a product query by the profile
   * id silently matches nothing (or, worse, an unrelated user whose id happens
   * to collide). The two id spaces are kept explicitly separate here — found
   * by tests/visualBuilderDb.test.ts against real data.
   */
  vendorUserId?: number | null;
  /** Product currently being rendered (product templates / related products). */
  productId?: number | null;
  categoryId?: number | null;
}

export interface ProductQueryPlan {
  where: Prisma.ProductWhereInput;
  orderBy: Prisma.ProductOrderByWithRelationInput[];
  take: number;
  skip: number;
}

/**
 * Only PUBLISHED products are ever queryable from a storefront page — a draft
 * or archived product must not leak through a builder widget.
 */
export function planProductQuery(query: BuilderQuery, scope: QueryScope = {}): ProductQueryPlan {
  const where: Prisma.ProductWhereInput = { status: 'PUBLISHED' };

  // A document owned by a store can only ever query that store's products.
  // This is the isolation rule (§32) — it is applied to the query itself, not
  // checked afterwards, so no widget configuration can escape it.
  //
  // NOTE the id space: products are owned by a USER, so the scope's
  // vendorUserId is what belongs in this filter. A widget-supplied vendorId is
  // only honoured for a marketplace-wide document (no owning store).
  if (scope.vendorUserId) where.vendor_id = scope.vendorUserId;
  else if (!scope.vendorId && query.vendorId) where.vendor_id = query.vendorId;

  if (query.source === 'services') where.product_type = 'SERVICE';
  if (query.categoryId) where.category_id = query.categoryId;
  else if (query.categorySlug) where.category = { slug: query.categorySlug };
  if (query.collectionId) where.collections = { some: { collection_id: query.collectionId } };
  if (query.tags?.length) where.tags = { hasSome: query.tags };
  if (query.search) where.name = { contains: query.search, mode: 'insensitive' };
  if (query.inStockOnly) where.stock = { gt: 0 };
  if (query.minRating !== undefined) where.average_rating = { gte: query.minRating };
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.price = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }
  if (query.featuredOnly) where.featured_placement = { isNot: null };
  if (query.productIds?.length) {
    const allowedIds = scope.productId ? query.productIds.filter((id) => id !== scope.productId) : query.productIds;
    where.id = { in: allowedIds };
  } else if (scope.productId) {
    where.id = { not: scope.productId }; // related/recommended never repeat the current product
  }

  return {
    where,
    orderBy: productOrderBy(query.sort),
    take: Math.min(query.limit ?? 12, MAX_QUERY_LIMIT),
    skip: Math.min(Math.max(0, query.offset ?? 0), 1000),
  };
}

export function productOrderBy(sort: BuilderQuery['sort']): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest': return [{ created_at: 'asc' }];
    case 'price_asc': return [{ price: 'asc' }];
    case 'price_desc': return [{ price: 'desc' }];
    case 'rating': return [{ average_rating: 'desc' }, { rating_count: 'desc' }];
    case 'sales':
    case 'popularity': return [{ sales_count: 'desc' }];
    case 'name': return [{ name: 'asc' }];
    case 'newest':
    default: return [{ created_at: 'desc' }];
  }
}

/**
 * Customer-safe product projection. The builder can never select columns —
 * this fixed shape is what a storefront widget receives, so internal fields
 * (cost, tenant, moderation state…) cannot be surfaced by a crafted query.
 */
export const PRODUCT_CARD_SELECT = {
  id: true, name: true, slug: true, price: true, currency: true, images: true,
  stock: true, average_rating: true, rating_count: true, sales_count: true,
  category: { select: { id: true, name: true, slug: true } },
  vendor: { select: { id: true, first_name: true, last_name: true } },
} as const;

export const SERVICE_CARD_SELECT = {
  ...PRODUCT_CARD_SELECT,
  description: true,
  product_type: true,
  service_extension: {
    select: {
      headline: true,
      pricing_unit: true,
      delivery_mode: true,
      duration_minutes: true,
      city_name: true,
      state_name: true,
      skills: true,
      contact_action: true,
    },
  },
} as const;

// ---- Conditional visibility (§25) ----------------------------------------

export interface VisibilityContext {
  authenticated: boolean;
  role?: string | null;
  device?: 'desktop' | 'tablet' | 'mobile';
  country?: string | null;
  vendorId?: number | null;
  categoryId?: number | null;
  productId?: number | null;
  customerSegment?: string | null;
  campaign?: string | null;
  saleActive?: boolean;
  firstTimeVisitor?: boolean;
}

function matches(operator: VisibilityCondition['operator'], actual: unknown, expected: unknown): boolean {
  const list = Array.isArray(expected) ? expected.map(String) : [String(expected)];
  const value = String(actual ?? '');
  switch (operator) {
    case 'is_not': return value !== String(expected);
    case 'in': return list.includes(value);
    case 'not_in': return !list.includes(value);
    case 'is':
    default: return value === String(expected);
  }
}

/**
 * Evaluate one condition. Conditions are evaluated on the SERVER (§25) so a
 * "logged-in only" section is genuinely absent from the HTML rather than
 * hidden with CSS.
 */
export function evaluateCondition(condition: VisibilityCondition, context: VisibilityContext): boolean {
  const operator = condition.operator ?? 'is';
  switch (condition.type) {
    case 'authenticated': return context.authenticated === true;
    case 'guest': return context.authenticated !== true;
    case 'first_time_visitor': return context.firstTimeVisitor === true;
    case 'sale_active': return context.saleActive === true;
    case 'role': return matches(operator, context.role, condition.value);
    case 'device': return matches(operator, context.device ?? 'desktop', condition.value);
    case 'country': return matches(operator, context.country, condition.value);
    case 'vendor': return matches(operator, context.vendorId, condition.value);
    case 'category': return matches(operator, context.categoryId, condition.value);
    case 'product': return matches(operator, context.productId, condition.value);
    case 'customer_segment': return matches(operator, context.customerSegment, condition.value);
    case 'campaign': return matches(operator, context.campaign, condition.value);
    default: return true;
  }
}

/** All conditions must pass (AND). An empty list is always visible. */
export function isVisible(conditions: VisibilityCondition[] | undefined, context: VisibilityContext): boolean {
  if (!conditions || conditions.length === 0) return true;
  return conditions.every((condition) => evaluateCondition(condition, context));
}

// ---- Dynamic bindings (§8) ------------------------------------------------

/**
 * Fields a widget binding may read, per source. Anything outside this list is
 * refused — this is what stops a merchant binding `customer.email` or
 * `order.total` into a public storefront node.
 */
export const BINDABLE_FIELDS: Record<string, string[]> = {
  product: ['id', 'name', 'title', 'slug', 'description', 'price', 'currency', 'stock', 'sku', 'average_rating', 'rating_count', 'images', 'category.name', 'category.slug', 'vendor.name'],
  category: ['id', 'name', 'slug', 'description', 'product_count'],
  collection: ['id', 'name', 'slug', 'description'],
  store: ['id', 'name', 'business_name', 'description', 'logo_url', 'rating', 'product_count', 'is_verified'],
  review: ['id', 'rating', 'title', 'body', 'author_initials', 'created_at'],
  loop: ['*'],
  page: ['title', 'slug'],
};

export function isBindableField(source: string, field: string): boolean {
  const allowed = BINDABLE_FIELDS[source];
  if (!allowed) return false;
  return allowed.includes('*') || allowed.includes(field);
}

/** Read a bound value out of a resolved record using the allow-list above. */
export function resolveBinding(source: string, field: string, record: Record<string, unknown> | null | undefined, fallback?: string): unknown {
  if (!isBindableField(source, field)) return fallback ?? '';
  if (!record) return fallback ?? '';
  const value = field.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[part];
    return undefined;
  }, record);
  return value === undefined || value === null || value === '' ? (fallback ?? '') : value;
}
