/**
 * Category catalogue: the database side of the 31-department marketplace
 * taxonomy defined in `src/data/productCategoryCatalogue.ts`.
 *
 * Three responsibilities, all keyed on `slug` so the operation is idempotent:
 *
 *   1. `syncCategoryCatalogue()` writes the catalogue into `product_categories`.
 *      It CREATES what is missing and ADOPTS legacy rows (the original demo
 *      seed's `food-drinks` becomes the `grocery-food` department) instead of
 *      inserting look-alikes. It never deletes a row, never re-points a
 *      product, and never re-activates a category an operator deactivated —
 *      so vendor and product relationships survive every re-run.
 *
 *   2. Read-path decoration. Child categories deliberately store no artwork of
 *      their own; `resolveCategoryImage()` walks to the nearest ancestor that
 *      has one, so a tile rendered from a tier-3 category shows its
 *      subcategory's photograph rather than an empty frame or an unrelated
 *      generic image.
 *
 *   3. Super Admin category management (rename, re-parent, reorder, activate,
 *      replace artwork, edit SEO) used by `categoryAdmin.controller.ts`.
 *
 * Categories are platform-global reference data, so every write runs in the
 * catalog platform context (`catalogPlatformContext()`), matching
 * `product.service.createCategory`.
 */
import type { PrismaClient, Prisma } from '@prisma/client';
import { withFreshTenantContext, withTenantId } from '../config/database.js';
import { catalogPlatformContext } from './storefront.service.js';
import { cacheDelete, cacheKeys } from './cache.service.js';
import { slugifyCategoryName, CATEGORY_CATALOGUE, LEGACY_CATEGORY_SLUG_ALIASES } from '../data/productCategoryCatalogue.js';
import type { FlatCatalogueNode } from '../data/productCategoryCatalogue.js';

type CategoryDelegate = PrismaClient['productCategory'];

interface CategoryDatabase {
  productCategory: CategoryDelegate;
}

/** Columns the catalogue owns. Everything a Super Admin can edit in the UI. */
export interface CatalogueCategoryPayload {
  name: string;
  description: string | null;
  image_url: string | null;
  image_alt: string | null;
  banner_url: string | null;
  banner_alt: string | null;
  icon: string | null;
  level: number;
  sort_order: number;
  is_featured: boolean;
  seo_title: string | null;
  seo_description: string | null;
}

export interface CategorySyncReport {
  mode: 'fill' | 'force';
  created: number;
  updated: number;
  adopted: string[];
  unchanged: number;
  total: number;
  departments: number;
  subcategories: number;
  children: number;
}

interface CategoryRow {
  id: number;
  slug: string;
  name: string;
  parent_id: number | null;
  is_active: boolean;
  description: string | null;
  image_url: string | null;
  image_alt: string | null;
  banner_url: string | null;
  banner_alt: string | null;
  icon: string | null;
  level: number;
  sort_order: number;
  is_featured: boolean;
  seo_title: string | null;
  seo_description: string | null;
}

/** Legacy slug → the canonical catalogue slug that replaces it. */
const ADOPTION_MAP: ReadonlyMap<string, string> = new Map(
  Object.entries(LEGACY_CATEGORY_SLUG_ALIASES).map(([legacy, canonical]) => [legacy, canonical]),
);

function reverseAdoptionMap(): Map<string, string[]> {
  const reversed = new Map<string, string[]>();
  for (const [legacy, canonical] of ADOPTION_MAP) {
    const list = reversed.get(canonical) ?? [];
    list.push(legacy);
    reversed.set(canonical, list);
  }
  return reversed;
}

function payloadForNode(node: FlatCatalogueNode): CatalogueCategoryPayload {
  return {
    name: node.name,
    description: node.description,
    image_url: node.image,
    image_alt: node.imageAlt,
    banner_url: node.banner,
    banner_alt: node.bannerAlt,
    icon: node.icon,
    level: node.level,
    sort_order: node.order,
    is_featured: node.featured,
    seo_title: node.seoTitle,
    seo_description: node.seoDescription,
  };
}

/**
 * `fill` is the safe default: an existing row only receives values it does not
 * already have, so a Super Admin's rename, re-ordering or replacement artwork
 * survives a re-seed. Position columns are treated as untouched while they
 * still hold the schema defaults (`level = 1`, `sort_order = 0`).
 */
function mergePayload(
  existing: CategoryRow,
  next: CatalogueCategoryPayload,
  mode: 'fill' | 'force',
  options: { adopted?: boolean } = {},
): CatalogueCategoryPayload | null {
  if (mode === 'force') {
    const changed = (Object.keys(next) as Array<keyof CatalogueCategoryPayload>)
      .some(key => existing[key as keyof CategoryRow] !== next[key]);
    return changed ? next : null;
  }

  const merged: CatalogueCategoryPayload = { ...next };
  let changed = false;
  const textKeys: Array<keyof CatalogueCategoryPayload> = [
    'description', 'image_url', 'image_alt', 'banner_url', 'banner_alt', 'icon', 'seo_title', 'seo_description',
  ];
  for (const key of textKeys) {
    const current = existing[key as keyof CategoryRow] as string | null;
    if (current !== null && current !== '') {
      (merged[key] as string | null) = current;
    } else if (merged[key] !== current) {
      changed = true;
    }
  }

  const positionUntouched = existing.level === 1 && existing.sort_order === 0 && !existing.is_featured;
  if (positionUntouched) {
    if (merged.level !== existing.level || merged.sort_order !== existing.sort_order || merged.is_featured !== existing.is_featured) changed = true;
  } else {
    merged.level = existing.level;
    merged.sort_order = existing.sort_order;
    merged.is_featured = existing.is_featured;
  }

  // The stored name is the catalogue label unless an operator changed it. An
  // ADOPTED legacy row is a repair, not an edit: `food-drinks` becomes the
  // "Grocery & Food" department, so the catalogue label wins there.
  merged.name = !options.adopted && existing.name && existing.name !== '' ? existing.name : next.name;
  if (merged.name !== existing.name) changed = true;

  return changed ? merged : null;
}

async function runInCatalogContext<T>(
  client: CategoryDatabase | undefined,
  fn: (db: CategoryDatabase) => Promise<T>,
): Promise<T> {
  if (client) return fn(client);
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => fn(tx as unknown as CategoryDatabase));
}

export interface SyncCategoryCatalogueOptions {
  /** `fill` (default) never overwrites operator edits; `force` rewrites catalogue-owned columns. */
  mode?: 'fill' | 'force';
  /** Reuse an existing client (the Prisma seed) instead of opening a platform transaction. */
  client?: CategoryDatabase;
  /** Stamp new rows with this tenant, matching the demo seed's default tenant. */
  tenantId?: number | null;
}

/**
 * Idempotently write the 31-department catalogue into `product_categories`.
 *
 * Rows are matched by slug, then by legacy alias, so re-running on a database
 * that already has categories (including the original five-category demo seed
 * and anything a bulk upload created) produces no duplicates. Products stay
 * exactly where they are: only `parent_id` of the category rows themselves is
 * ever adjusted, and only to build the declared tree.
 */
export async function syncCategoryCatalogue(options: SyncCategoryCatalogueOptions = {}): Promise<CategorySyncReport> {
  const mode = options.mode ?? 'fill';
  const tenantId = options.tenantId ?? null;
  const nodes = CATEGORY_CATALOGUE.nodes;
  const adoptionCandidates = reverseAdoptionMap();

  return runInCatalogContext(options.client, async (db) => {
    const existingRows = await db.productCategory.findMany({
      select: {
        id: true, slug: true, name: true, parent_id: true, is_active: true, description: true,
        image_url: true, image_alt: true, banner_url: true, banner_alt: true, icon: true,
        level: true, sort_order: true, is_featured: true, seo_title: true, seo_description: true,
      },
    }) as unknown as CategoryRow[];

    const bySlug = new Map(existingRows.map(row => [row.slug, row]));
    const idBySlug = new Map<string, number>(existingRows.map(row => [row.slug, row.id]));
    const report: CategorySyncReport = {
      mode, created: 0, updated: 0, adopted: [], unchanged: 0,
      total: nodes.length,
      departments: CATEGORY_CATALOGUE.counts.departments,
      subcategories: CATEGORY_CATALOGUE.counts.subcategories,
      children: CATEGORY_CATALOGUE.counts.children,
    };

    // Parents are emitted before children by the catalogue builder, so a
    // parent's id is always known by the time its children are written.
    for (const node of nodes) {
      const payload = payloadForNode(node);
      const parentId = node.parentSlug ? idBySlug.get(node.parentSlug) ?? null : null;

      let row = bySlug.get(node.slug) ?? null;
      let adoptedFrom: string | null = null;

      if (!row) {
        for (const legacySlug of adoptionCandidates.get(node.slug) ?? []) {
          const legacyRow = bySlug.get(legacySlug);
          if (legacyRow) {
            row = legacyRow;
            adoptedFrom = legacySlug;
            break;
          }
        }
      }

      if (!row) {
        const created = await db.productCategory.create({
          data: withTenantId({
            ...payload,
            slug: node.slug,
            parent_id: parentId,
            is_active: true,
            ...(tenantId != null ? { tenant_id: tenantId } : {}),
          }) as Prisma.ProductCategoryCreateInput,
        }) as unknown as CategoryRow;
        bySlug.set(node.slug, created);
        idBySlug.set(node.slug, created.id);
        if (adoptedFrom) idBySlug.delete(adoptedFrom);
        report.created += 1;
        continue;
      }

      const changes = mergePayload(row, payload, mode, { adopted: adoptedFrom !== null });
      // Adopting a legacy slug is a repair, not an edit: it always applies so
      // the catalogue can never hold both `food-drinks` and `grocery-food`.
      const slugChange = adoptedFrom ? node.slug : row.slug;
      const parentNeedsRepair = parentId !== null && row.parent_id !== parentId;

      if (!changes && slugChange === row.slug && (!parentNeedsRepair || mode === 'fill')) {
        idBySlug.set(node.slug, row.id);
        report.unchanged += 1;
        continue;
      }

      const update: Prisma.ProductCategoryUpdateInput = {};
      if (changes) Object.assign(update, changes);
      if (slugChange !== row.slug) update.slug = slugChange;
      if (parentNeedsRepair && (mode === 'force' || row.parent_id === null || adoptedFrom)) {
        update.parent = { connect: { id: parentId as number } };
      }

      const updated = await db.productCategory.update({
        where: { id: row.id },
        data: update,
      }) as unknown as CategoryRow;

      bySlug.delete(row.slug);
      bySlug.set(node.slug, updated);
      if (adoptedFrom) idBySlug.delete(adoptedFrom);
      idBySlug.set(node.slug, updated.id);
      if (adoptedFrom) report.adopted.push(`${adoptedFrom} → ${node.slug} (#${updated.id})`);
      report.updated += 1;
    }

    // Category reads are cached for 5 minutes; a catalogue write must be
    // visible immediately on every storefront surface.
    await cacheDelete(cacheKeys.categories());

    return report;
  });
}

// ------------------------------------------------------------------
// Read-path decoration
// ------------------------------------------------------------------

export interface DecoratedCategory {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  level: number;
  description: string | null;
  icon: string | null;
  image_url: string | null;
  image_alt: string | null;
  /** Own artwork, or the nearest ancestor's when this node has none. */
  image: string | null;
  banner_url: string | null;
  banner: string | null;
  sort_order: number;
  is_featured: boolean;
  is_active: boolean;
  seo_title: string | null;
  seo_description: string | null;
  landing_path: string;
  product_count?: number;
}

interface RawCategoryRow extends DecoratedCategory {
  children?: RawCategoryRow[];
  _count?: { products?: number };
}

/**
 * Nearest artwork for a category: its own image when it has one, otherwise the
 * first ancestor that does. Tier-3 child categories are chips in the mega-menu
 * and inherit their subcategory's photograph whenever a surface renders them
 * as a tile, which is what keeps every displayed category correctly pictured
 * without shipping ~760 more image files.
 */
export function resolveCategoryImage(
  row: { image_url: string | null; parent_id: number | null },
  byId: ReadonlyMap<number, { image_url: string | null; parent_id: number | null }>,
): string | null {
  let current: { image_url: string | null; parent_id: number | null } | undefined = row;
  const seen = new Set<number>();
  while (current) {
    if (current.image_url) return current.image_url;
    const parentId = current.parent_id;
    if (parentId == null || seen.has(parentId)) return null;
    seen.add(parentId);
    current = byId.get(parentId);
  }
  return null;
}

function toDecorated(row: RawCategoryRow, byId: ReadonlyMap<number, RawCategoryRow>): DecoratedCategory {
  const image = resolveCategoryImage(row, byId);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    parent_id: row.parent_id,
    level: row.level,
    description: row.description,
    icon: row.icon,
    image_url: row.image_url,
    image_alt: row.image_alt,
    image,
    banner_url: row.banner_url,
    banner: row.banner_url ?? image,
    sort_order: row.sort_order,
    is_featured: row.is_featured,
    is_active: row.is_active,
    seo_title: row.seo_title,
    seo_description: row.seo_description,
    landing_path: `/categories/${row.slug}`,
    ...(row._count?.products !== undefined ? { product_count: row._count.products } : {}),
  };
}

export const CATEGORY_TREE_ORDER: Prisma.ProductCategoryOrderByWithRelationInput[] = [
  { sort_order: 'asc' },
  { name: 'asc' },
];

/**
 * Nest a flat category result set into the tree the storefront renders,
 * decorating every node with its resolved artwork. Accepts rows in any order.
 */
export function buildCategoryTree<T extends RawCategoryRow>(rows: T[]): Array<DecoratedCategory & { children: DecoratedCategory[] }> {
  const byId = new Map<number, T>(rows.map(row => [row.id, row]));
  const decorated = new Map<number, DecoratedCategory & { children: DecoratedCategory[] }>();
  for (const row of rows) {
    decorated.set(row.id, { ...toDecorated(row, byId as ReadonlyMap<number, RawCategoryRow>), children: [] });
  }
  const roots: Array<DecoratedCategory & { children: DecoratedCategory[] }> = [];
  for (const row of rows) {
    const node = decorated.get(row.id)!;
    const parent = row.parent_id != null ? decorated.get(row.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const sortNodes = (list: Array<DecoratedCategory & { children: DecoratedCategory[] }>) => {
    list.sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
    for (const node of list) sortNodes(node.children);
  };
  sortNodes(roots);
  return roots;
}

// ------------------------------------------------------------------
// Nested (Prisma `include: { children }`) read path
// ------------------------------------------------------------------

export interface NestedCategoryRow {
  id: number;
  name: string;
  slug: string;
  parent_id: number | null;
  level: number;
  description: string | null;
  icon: string | null;
  image_url: string | null;
  image_alt: string | null;
  banner_url: string | null;
  banner_alt: string | null;
  sort_order: number;
  is_featured: boolean;
  is_active: boolean;
  seo_title: string | null;
  seo_description: string | null;
  children?: NestedCategoryRow[];
}

export interface DecoratedCategoryNode extends DecoratedCategory {
  children: DecoratedCategoryNode[];
}

/** Depth-first flatten of a nested `include: { children }` result set. */
export function flattenNestedCategories<T extends NestedCategoryRow>(rows: T[]): T[] {
  const flat: T[] = [];
  const walk = (list: T[]) => {
    for (const row of list) {
      flat.push(row);
      if (row.children?.length) walk(row.children as T[]);
    }
  };
  walk(rows);
  return flat;
}

/**
 * Decorate a nested category tree for the storefront: every node carries its
 * resolved artwork (its own, else the nearest ancestor's), its landing path and
 * its SEO copy. `names` optionally overrides labels — the catalog read path
 * passes the humanised display names from `categoryNaming.service` so a
 * supplier's generated suffix never reaches a shopper.
 */
export function decorateNestedCategories<T extends NestedCategoryRow>(
  rows: T[],
  names?: ReadonlyMap<number, string>,
  inheritedImage: string | null = null,
  inheritedBanner: string | null = null,
): DecoratedCategoryNode[] {
  return rows.map((row) => {
    const image = row.image_url ?? inheritedImage;
    const banner = row.banner_url ?? inheritedBanner ?? image;
    const decorated = toDecorated(
      { ...row, image_url: row.image_url, banner_url: row.banner_url } as unknown as RawCategoryRow,
      new Map<number, RawCategoryRow>(),
    );
    return {
      ...decorated,
      name: names?.get(row.id) ?? row.name,
      image,
      banner,
      children: decorateNestedCategories(row.children ?? [], names, image, banner),
    };
  });
}

/** Trim a decorated tree to `depth` tiers (1 = departments only). */
export function pruneCategoryTree(nodes: DecoratedCategoryNode[], depth: number): DecoratedCategoryNode[] {
  if (depth <= 0) return [];
  return nodes.map(node => ({
    ...node,
    children: depth === 1 ? [] : pruneCategoryTree(node.children, depth - 1),
  }));
}

/** Keep only the departments an operator marked as featured (homepage rail). */
export function filterFeaturedCategories(nodes: DecoratedCategoryNode[]): DecoratedCategoryNode[] {
  return nodes.filter(node => node.is_featured);
}

// ------------------------------------------------------------------
// Super Admin category management
// ------------------------------------------------------------------

export interface AdminCategoryInput {
  name?: string;
  slug?: string;
  description?: string | null;
  image_url?: string | null;
  image_alt?: string | null;
  banner_url?: string | null;
  banner_alt?: string | null;
  icon?: string | null;
  parent_id?: number | null;
  sort_order?: number;
  is_featured?: boolean;
  is_active?: boolean;
  seo_title?: string | null;
  seo_description?: string | null;
}

async function ensureUniqueCategorySlug(db: CategoryDatabase, slug: string, excludeId?: number): Promise<string> {
  const base = slugifyCategoryName(slug) || 'category';
  let candidate = base;
  for (let suffix = 2; suffix < 500; suffix += 1) {
    const existing = await db.productCategory.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!existing || existing.id === excludeId) return candidate;
    candidate = `${base}-${suffix}`;
  }
  /* c8 ignore next */
  throw new Error(`Unable to derive a unique category slug from "${slug}"`);
}

function assertNoCycle(db: CategoryDatabase, categoryId: number, nextParentId: number | null): Promise<void> {
  if (nextParentId == null) return Promise.resolve();
  if (nextParentId === categoryId) {
    return Promise.reject(Object.assign(new Error('A category cannot be its own parent'), { status: 400, code: 'INVALID_PARENT' }));
  }
  return (async () => {
    let cursor: number | null = nextParentId;
    const seen = new Set<number>([categoryId]);
    while (cursor != null) {
      if (seen.has(cursor)) {
        throw Object.assign(new Error('Moving this category would create a cycle'), { status: 400, code: 'INVALID_PARENT' });
      }
      seen.add(cursor);
      const parent = await db.productCategory.findUnique({ where: { id: cursor }, select: { parent_id: true } });
      cursor = parent?.parent_id ?? null;
    }
  })();
}

export interface AdminCategoryListOptions {
  /** Match on name or slug (case-insensitive). */
  search?: string;
  /** Restrict to one tree tier: 1 = departments, 2 = subcategories, 3 = children. */
  level?: number;
  /** Only the children of this category. */
  parentId?: number;
  /** Default true — category management must be able to see retired rows. */
  includeInactive?: boolean;
}

/**
 * Flat management view of the whole catalogue, retired rows included, with the
 * product and child counts an operator needs before deactivating or merging a
 * category. The storefront never reads this; it reads `listCategories()`.
 */
export async function listAllCategoriesForAdmin(options: AdminCategoryListOptions = {}): Promise<unknown[]> {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const db = tx as unknown as CategoryDatabase;
    const where: Prisma.ProductCategoryWhereInput = {};
    if (options.includeInactive === false) where.is_active = true;
    if (options.level) where.level = options.level;
    if (options.parentId != null) where.parent_id = options.parentId;
    if (options.search?.trim()) {
      const term = options.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { slug: { contains: term, mode: 'insensitive' } },
      ];
    }
    const rows = await db.productCategory.findMany({
      where,
      orderBy: [{ level: 'asc' }, { sort_order: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true, children: true } } },
    });
    return rows as unknown as unknown[];
  });
}

/** Create a department, subcategory or child category from the admin UI. */
export async function createCatalogueCategory(input: AdminCategoryInput & { name: string }): Promise<unknown> {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const db = tx as unknown as CategoryDatabase;
    const slug = await ensureUniqueCategorySlug(db, input.slug || input.name);
    await assertNoCycle(db, 0, input.parent_id ?? null);
    const parent = input.parent_id != null
      ? await db.productCategory.findUnique({ where: { id: input.parent_id }, select: { id: true, level: true } })
      : null;
    if (input.parent_id != null && !parent) {
      throw Object.assign(new Error('Parent category not found'), { status: 404, code: 'CATEGORY_NOT_FOUND' });
    }
    const created = await db.productCategory.create({
      data: withTenantId({
        name: input.name.trim(),
        slug,
        parent_id: input.parent_id ?? null,
        level: parent ? parent.level + 1 : 1,
        description: input.description ?? null,
        image_url: input.image_url ?? null,
        image_alt: input.image_alt ?? null,
        banner_url: input.banner_url ?? null,
        banner_alt: input.banner_alt ?? null,
        icon: input.icon ?? null,
        sort_order: input.sort_order ?? 0,
        is_featured: input.is_featured ?? false,
        is_active: input.is_active ?? true,
        seo_title: input.seo_title ?? null,
        seo_description: input.seo_description ?? null,
      }) as Prisma.ProductCategoryCreateInput,
    });
    await cacheDelete(cacheKeys.categories());
    return created;
  });
}

/** Rename, re-parent, re-order, (de)activate or replace artwork/SEO copy. */
export async function updateCatalogueCategory(categoryId: number, input: AdminCategoryInput): Promise<unknown> {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const db = tx as unknown as CategoryDatabase;
    const existing = await db.productCategory.findUnique({ where: { id: categoryId } });
    if (!existing) {
      throw Object.assign(new Error('Category not found'), { status: 404, code: 'CATEGORY_NOT_FOUND' });
    }

    const data: Prisma.ProductCategoryUpdateInput = {};
    if (input.name !== undefined && input.name.trim()) data.name = input.name.trim();
    if (input.slug !== undefined && input.slug.trim()) {
      data.slug = await ensureUniqueCategorySlug(db, input.slug, categoryId);
    }
    if (input.parent_id !== undefined && input.parent_id !== existing.parent_id) {
      await assertNoCycle(db, categoryId, input.parent_id);
      if (input.parent_id === null) data.parent = { disconnect: true };
      else {
        const parent = await db.productCategory.findUnique({ where: { id: input.parent_id }, select: { id: true, level: true } });
        if (!parent) throw Object.assign(new Error('Parent category not found'), { status: 404, code: 'CATEGORY_NOT_FOUND' });
        data.parent = { connect: { id: parent.id } };
        data.level = parent.level + 1;
      }
    }
    for (const key of ['description', 'image_url', 'image_alt', 'banner_url', 'banner_alt', 'icon', 'seo_title', 'seo_description'] as const) {
      if (input[key] !== undefined) (data[key] as string | null) = input[key] as string | null;
    }
    if (input.sort_order !== undefined) data.sort_order = input.sort_order;
    if (input.is_featured !== undefined) data.is_featured = input.is_featured;
    if (input.is_active !== undefined) data.is_active = input.is_active;

    const updated = await db.productCategory.update({ where: { id: categoryId }, data });
    await cacheDelete(cacheKeys.categories());
    return updated;
  });
}

/**
 * Retire a category without losing data: the row is deactivated, its children
 * are re-parented to its own parent, and its products keep their category_id
 * (they simply stop appearing in storefront trees until an operator re-points
 * or re-activates them). Nothing is ever hard-deleted.
 */
export async function deactivateCatalogueCategory(categoryId: number, options: { reparentChildren?: boolean } = {}): Promise<unknown> {
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const db = tx as unknown as CategoryDatabase;
    const existing = await db.productCategory.findUnique({ where: { id: categoryId }, select: { id: true, parent_id: true } });
    if (!existing) throw Object.assign(new Error('Category not found'), { status: 404, code: 'CATEGORY_NOT_FOUND' });

    if (options.reparentChildren !== false && existing.parent_id != null) {
      await db.productCategory.updateMany({
        where: { parent_id: categoryId },
        data: { parent_id: existing.parent_id },
      });
    } else if (options.reparentChildren !== false) {
      await db.productCategory.updateMany({ where: { parent_id: categoryId }, data: { parent_id: null, level: 1 } });
    }

    const updated = await db.productCategory.update({ where: { id: categoryId }, data: { is_active: false } });
    await cacheDelete(cacheKeys.categories());
    return updated;
  });
}

/** Persist a new display order in one round trip. */
export async function reorderCatalogueCategories(orderedIds: number[]): Promise<{ updated: number }> {
  if (!orderedIds.length) return { updated: 0 };
  return withFreshTenantContext(catalogPlatformContext(), async (tx) => {
    const db = tx as unknown as CategoryDatabase;
    let updated = 0;
    for (const [index, id] of orderedIds.entries()) {
      const result = await db.productCategory.updateMany({ where: { id }, data: { sort_order: (index + 1) * 10 } });
      updated += result.count;
    }
    await cacheDelete(cacheKeys.categories());
    return { updated };
  });
}
