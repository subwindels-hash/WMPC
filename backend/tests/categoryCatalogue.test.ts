/**
 * Category catalogue — OFFLINE suite (no database, no Redis, no network).
 *
 * The marketplace ships 31 departments / 152 subcategories / 762 child
 * categories as platform-global reference data, and the seed writes them with
 * `syncCategoryCatalogue()`. These tests lock the two things that are easy to
 * break and expensive to notice in production:
 *
 *   1. the taxonomy itself (slugs unique, levels consistent, every department
 *      and subcategory pointing at a deterministic artwork path, child
 *      categories intentionally carrying none), and
 *   2. the sync contract — idempotent re-runs, legacy-slug ADOPTION instead of
 *      duplicate insertion, operator edits preserved in `fill`, never
 *      re-activating a category a Super Admin retired, and never touching rows
 *      it does not own (so products and vendor relationships survive a re-seed).
 *
 * Sync is exercised through an in-memory fake of the two Prisma calls it makes
 * (`productCategory.findMany` / `.create` / `.update`), which is exactly the
 * seam `SyncCategoryCatalogueOptions.client` exists for.
 */
import { describe, expect, it } from 'vitest';
import {
  CATEGORY_CATALOGUE,
  CATEGORY_CARD_DIMENSIONS,
  CATEGORY_BANNER_DIMENSIONS,
  catalogueArtworkTargets,
  findCatalogueNode,
  isValidCategorySlug,
  resolveCatalogueSlug,
  slugifyCategoryName,
} from '../src/data/productCategoryCatalogue.js';
import {
  buildCategoryTree,
  decorateNestedCategories,
  filterFeaturedCategories,
  pruneCategoryTree,
  resolveCategoryImage,
  syncCategoryCatalogue,
  type CategorySyncReport,
} from '../src/services/categoryCatalogue.service.js';

// ------------------------------------------------------------------ fixtures
interface FakeRow {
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
  tenant_id?: number | null;
}

/**
 * In-memory stand-in for `prisma.productCategory`, supporting only the surface
 * the sync service uses. It records every mutation so the tests can assert what
 * was written rather than trusting the returned report.
 */
function createFakeCategoryStore(seed: Partial<FakeRow>[] = []) {
  const rows = new Map<number, FakeRow>();
  let nextId = 1;
  const calls = { create: 0, update: 0, findMany: 0 };

  for (const partial of seed) {
    const id = partial.id ?? nextId++;
    nextId = Math.max(nextId, id + 1);
    rows.set(id, {
      id,
      slug: partial.slug ?? `category-${id}`,
      name: partial.name ?? `Category ${id}`,
      parent_id: partial.parent_id ?? null,
      is_active: partial.is_active ?? true,
      description: partial.description ?? null,
      image_url: partial.image_url ?? null,
      image_alt: partial.image_alt ?? null,
      banner_url: partial.banner_url ?? null,
      banner_alt: partial.banner_alt ?? null,
      icon: partial.icon ?? null,
      level: partial.level ?? 1,
      sort_order: partial.sort_order ?? 0,
      is_featured: partial.is_featured ?? false,
      seo_title: partial.seo_title ?? null,
      seo_description: partial.seo_description ?? null,
    });
  }

  const client = {
    productCategory: {
      async findMany() {
        calls.findMany += 1;
        return [...rows.values()].map(row => ({ ...row }));
      },
      async create({ data }: { data: Record<string, unknown> }) {
        calls.create += 1;
        const id = nextId++;
        const row: FakeRow = {
          id,
          slug: String(data.slug),
          name: String(data.name ?? ''),
          parent_id: (data.parent_id as number | null) ?? null,
          is_active: (data.is_active as boolean) ?? true,
          description: (data.description as string | null) ?? null,
          image_url: (data.image_url as string | null) ?? null,
          image_alt: (data.image_alt as string | null) ?? null,
          banner_url: (data.banner_url as string | null) ?? null,
          banner_alt: (data.banner_alt as string | null) ?? null,
          icon: (data.icon as string | null) ?? null,
          level: (data.level as number) ?? 1,
          sort_order: (data.sort_order as number) ?? 0,
          is_featured: (data.is_featured as boolean) ?? false,
          seo_title: (data.seo_title as string | null) ?? null,
          seo_description: (data.seo_description as string | null) ?? null,
          tenant_id: (data.tenant_id as number | null) ?? null,
        };
        rows.set(id, row);
        return { ...row };
      },
      async update({ where, data }: { where: { id: number }; data: Record<string, unknown> }) {
        calls.update += 1;
        const existing = rows.get(where.id);
        if (!existing) throw new Error(`fake store: no category #${where.id}`);
        const { parent, ...columns } = data as { parent?: { connect?: { id: number } } } & Record<string, unknown>;
        if (parent?.connect?.id !== undefined) existing.parent_id = parent.connect.id;
        for (const [key, value] of Object.entries(columns)) {
          (existing as unknown as Record<string, unknown>)[key] = value;
        }
        return { ...existing };
      },
    },
  };

  return {
    client: client as never,
    calls,
    rows: () => [...rows.values()],
    bySlug: (slug: string) => [...rows.values()].find(row => row.slug === slug) ?? null,
    count: () => rows.size,
  };
}

// ================================================================= catalogue
describe('productCategoryCatalogue', () => {
  it('holds exactly the 31 requested departments', () => {
    expect(CATEGORY_CATALOGUE.counts.departments).toBe(31);
    expect(CATEGORY_CATALOGUE.departments).toHaveLength(31);
  });

  it('includes every department named in the brief', () => {
    const expected = [
      'Electronics', 'Fashion & Clothing', 'Shoes & Footwear', 'Bags, Luggage & Accessories',
      'Watches & Jewellery', 'Beauty & Personal Care', 'Home & Living', 'Kitchen & Dining',
      'Appliances', 'Grocery & Food', 'Baby, Kids & Toys', 'Sports & Outdoors', 'Health & Wellness',
      'Automotive & Vehicles', 'Books, Education & Stationery', 'Art, Crafts & Collectibles',
      'Industrial, Commercial & Scientific Equipment', 'Garden, Outdoor & Agriculture', 'Pet Supplies',
      'Music, Movies & Entertainment', 'Digital Products & Software', 'Services & Professional Services',
      'Food, Restaurants & Catering', 'Property & Real Estate', 'Travel & Tourism',
      'Baby, Maternity & Family', 'Security & Safety', 'Gifts, Parties & Occasions',
      'Energy, Solar & Electrical', 'Religious & Spiritual Products', 'Additional Marketplace Departments',
    ];
    const actual = CATEGORY_CATALOGUE.departments.map(department => department.name);
    expect(actual.sort()).toEqual([...expected].sort());
  });

  it('gives every department a subcategory tree and a display order', () => {
    for (const department of CATEGORY_CATALOGUE.departments) {
      expect(department.subcategories.length, `${department.name} has no subcategories`).toBeGreaterThan(0);
      expect(department.order).toBeGreaterThan(0);
      expect(department.description).toBeTruthy();
      expect(department.icon).toBeTruthy();
    }
    expect(new Set(CATEGORY_CATALOGUE.departments.map(department => department.order)).size).toBe(31);
    // the homepage rail is a curated subset, but it must never be empty or everything
    const featuredCount = CATEGORY_CATALOGUE.departments.filter(department => department.featured).length;
    expect(featuredCount).toBeGreaterThanOrEqual(12);
    expect(featuredCount).toBeLessThan(31);
  });

  it('generates unique, URL-safe slugs across all 945 nodes', () => {
    const { nodes } = CATEGORY_CATALOGUE;
    expect(nodes.length).toBe(CATEGORY_CATALOGUE.counts.total);
    const slugs = nodes.map(node => node.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(isValidCategorySlug(slug), `slug "${slug}" is not URL-safe`).toBe(true);
      expect(slug.length).toBeLessThanOrEqual(60);
    }
  });

  it('keeps levels consistent with the parent chain', () => {
    const bySlug = new Map(CATEGORY_CATALOGUE.nodes.map(node => [node.slug, node]));
    for (const node of CATEGORY_CATALOGUE.nodes) {
      const parent = node.parentSlug ? bySlug.get(node.parentSlug) : undefined;
      expect(parent ? parent.level + 1 : 1, `"${node.slug}" level`).toBe(node.level);
      expect(node.level).toBeLessThanOrEqual(3);
    }
    expect(CATEGORY_CATALOGUE.counts.subcategories + CATEGORY_CATALOGUE.counts.children).toBe(
      CATEGORY_CATALOGUE.counts.total - CATEGORY_CATALOGUE.counts.departments,
    );
  });

  it('has no duplicate sibling names inside one parent', () => {
    const groups = new Map<string | null, string[]>();
    for (const node of CATEGORY_CATALOGUE.nodes) {
      const key = node.parentSlug ?? null;
      const list = groups.get(key) ?? [];
      list.push(node.name.toLowerCase());
      groups.set(key, list);
    }
    for (const [parent, names] of groups) {
      expect(new Set(names).size, `duplicate names under ${parent}`).toBe(names.length);
    }
  });

  it('points every department and subcategory at deterministic artwork', () => {
    for (const node of CATEGORY_CATALOGUE.nodes.filter(item => item.level < 3)) {
      expect(node.image, `${node.slug} has no card image`).toMatch(/^\/images\/categories\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/);
      expect(node.imageAlt).toBeTruthy();
      expect(node.landingPath).toBe(`/categories/${node.slug}`);
      expect(node.seoTitle).toBeTruthy();
      expect(node.seoDescription).toBeTruthy();
    }
    // banners are department-level hero artwork only
    const banners = CATEGORY_CATALOGUE.nodes.filter(node => node.banner);
    expect(banners).toHaveLength(CATEGORY_CATALOGUE.counts.departments);
    for (const banner of banners) {
      expect(banner.banner).toMatch(/\/banner\.webp$/);
      expect(banner.bannerAlt).toBeTruthy();
    }
  });

  it('leaves tier-3 children without artwork so they inherit their subcategory', () => {
    const children = CATEGORY_CATALOGUE.nodes.filter(node => node.level === 3);
    expect(children.length).toBe(CATEGORY_CATALOGUE.counts.children);
    for (const child of children) {
      expect(child.image, `${child.slug} should inherit artwork`).toBeNull();
      expect(child.banner).toBeNull();
    }
  });

  it('lists one artwork target per department card + banner and per subcategory card', () => {
    const targets = catalogueArtworkTargets('/repo');
    const expected = CATEGORY_CATALOGUE.counts.departments * 2 + CATEGORY_CATALOGUE.counts.subcategories;
    expect(targets).toHaveLength(expected);
    expect(new Set(targets.map(target => target.filePath)).size).toBe(expected);
    const card = targets.find(target => target.kind === 'card')!;
    const banner = targets.find(target => target.kind === 'banner')!;
    expect([card.width, card.height]).toEqual([CATEGORY_CARD_DIMENSIONS.width, CATEGORY_CARD_DIMENSIONS.height]);
    expect([banner.width, banner.height]).toEqual([CATEGORY_BANNER_DIMENSIONS.width, CATEGORY_BANNER_DIMENSIONS.height]);
  });

  it('slugifies names the way the catalogue and the admin form both do', () => {
    expect(slugifyCategoryName("Men's Shoes & Boots")).toBe('mens-shoes-boots');
    expect(slugifyCategoryName('TV, Audio & Video')).toBe('tv-audio-video');
    expect(slugifyCategoryName('  Solar  Panels  ')).toBe('solar-panels');
    expect(isValidCategorySlug(slugifyCategoryName('Bags, Luggage & Accessories'))).toBe(true);
  });

  it('resolves catalogue nodes by slug and honours the lookup helpers', () => {
    expect(findCatalogueNode('electronics')?.name).toBe('Electronics');
    expect(findCatalogueNode('mobile-phones-tablets')?.level).toBe(2);
    expect(findCatalogueNode('not-a-real-category')).toBeUndefined();
    expect(resolveCatalogueSlug('electronics')).toBe('electronics');
  });

  it('maps legacy demo-seed slugs onto the canonical catalogue', () => {
    expect(resolveCatalogueSlug('food-drinks')).toBe('grocery-food');
    expect(resolveCatalogueSlug('professional-services')).toBe('services-professional');
    // a slug the catalogue owns outright must not be aliased away
    expect(resolveCatalogueSlug('grocery-food')).toBe('grocery-food');
  });
});

// ============================================================== read helpers
describe('category read-path decoration', () => {
  it('falls back to the nearest ancestor artwork', () => {
    const rows = new Map([
      [1, { image_url: '/images/categories/electronics/department.webp', parent_id: null }],
      [2, { image_url: '/images/categories/electronics/mobile-phones-tablets.webp', parent_id: 1 }],
      [3, { image_url: null, parent_id: 2 }],
      [4, { image_url: null, parent_id: 3 }],
    ]);
    expect(resolveCategoryImage({ image_url: null, parent_id: 2 }, rows)).toBe('/images/categories/electronics/mobile-phones-tablets.webp');
    expect(resolveCategoryImage({ image_url: null, parent_id: 3 }, rows)).toBe('/images/categories/electronics/mobile-phones-tablets.webp');
    expect(resolveCategoryImage({ image_url: null, parent_id: 4 }, rows)).toBe('/images/categories/electronics/mobile-phones-tablets.webp');
    expect(resolveCategoryImage({ image_url: null, parent_id: null }, rows)).toBeNull();
  });

  it('survives a corrupt parent cycle instead of looping forever', () => {
    const rows = new Map([
      [1, { image_url: null, parent_id: 2 }],
      [2, { image_url: null, parent_id: 1 }],
    ]);
    expect(resolveCategoryImage({ image_url: null, parent_id: 1 }, rows)).toBeNull();
  });

  it('nests a flat result set in any order and decorates every node', () => {
    const rows = [
      { id: 3, slug: 'android-phones', parent_id: 2, level: 3, image_url: null, sort_order: 10, is_featured: false },
      { id: 2, slug: 'mobile-phones-tablets', parent_id: 1, level: 2, image_url: '/images/categories/electronics/mobile-phones-tablets.webp', sort_order: 20, is_featured: false },
      { id: 1, slug: 'electronics', parent_id: null, level: 1, image_url: '/images/categories/electronics/department.webp', sort_order: 10, is_featured: true },
    ] as never[];
    const tree = buildCategoryTree(rows);
    expect(tree).toHaveLength(1);
    expect(tree[0].slug).toBe('electronics');
    expect(tree[0].landing_path).toBe('/categories/electronics');
    expect(tree[0].children[0].slug).toBe('mobile-phones-tablets');
    expect(tree[0].children[0].children[0].image).toBe('/images/categories/electronics/mobile-phones-tablets.webp');
    expect(tree[0].banner).toBe('/images/categories/electronics/department.webp');
  });

  it('propagates artwork down a nested include tree and prunes to depth', () => {
    const nested = [{
      id: 1, name: 'Electronics', slug: 'electronics', parent_id: null, level: 1, description: null, icon: null,
      image_url: '/images/categories/electronics/department.webp', image_alt: 'Electronics',
      banner_url: '/images/categories/electronics/banner.webp', banner_alt: 'Electronics',
      sort_order: 10, is_featured: true, is_active: true, seo_title: null, seo_description: null,
      children: [{
        id: 2, name: 'Mobile Phones & Tablets', slug: 'mobile-phones-tablets', parent_id: 1, level: 2, description: null, icon: null,
        image_url: '/images/categories/electronics/mobile-phones-tablets.webp', image_alt: 'Phones',
        banner_url: null, banner_alt: null, sort_order: 10, is_featured: false, is_active: true, seo_title: null, seo_description: null,
        children: [{
          id: 3, name: 'Android Phones', slug: 'android-phones', parent_id: 2, level: 3, description: null, icon: null,
          image_url: null, image_alt: null, banner_url: null, banner_alt: null, sort_order: 10,
          is_featured: false, is_active: true, seo_title: null, seo_description: null,
        }],
      }],
    }];

    const decorated = decorateNestedCategories(nested);
    expect(decorated[0].children[0].children[0].image).toBe('/images/categories/electronics/mobile-phones-tablets.webp');
    expect(decorated[0].children[0].children[0].banner).toBe('/images/categories/electronics/banner.webp');
    expect(decorated[0].children[0].children[0].landing_path).toBe('/categories/android-phones');

    expect(pruneCategoryTree(decorated, 1)[0].children).toHaveLength(0);
    expect(pruneCategoryTree(decorated, 2)[0].children[0].children).toHaveLength(0);
    expect(pruneCategoryTree(decorated, 3)[0].children[0].children).toHaveLength(1);
    expect(filterFeaturedCategories(decorated)).toHaveLength(1);
    expect(filterFeaturedCategories(decorated[0].children)).toHaveLength(0);
  });

  it('honours operator display names when decorating', () => {
    const nested = [{
      id: 9, name: 'Legacy label', slug: 'pet-supplies', parent_id: null, level: 1, description: null, icon: null,
      image_url: null, image_alt: null, banner_url: null, banner_alt: null, sort_order: 10,
      is_featured: false, is_active: true, seo_title: null, seo_description: null, children: [],
    }];
    expect(decorateNestedCategories(nested, new Map([[9, 'Pet Supplies']]))[0].name).toBe('Pet Supplies');
  });
});

// ==================================================================== sync
describe('syncCategoryCatalogue', () => {
  it('creates the whole catalogue into an empty table', async () => {
    const store = createFakeCategoryStore();
    const report = await syncCategoryCatalogue({ client: store.client });

    expect(report.created).toBe(CATEGORY_CATALOGUE.counts.total);
    expect(report.updated).toBe(0);
    expect(store.count()).toBe(CATEGORY_CATALOGUE.counts.total);
    expect(report.departments).toBe(31);
    expect(report.total).toBe(CATEGORY_CATALOGUE.counts.total);

    const electronics = store.bySlug('electronics')!;
    expect(electronics.level).toBe(1);
    expect(electronics.is_active).toBe(true);
    expect(electronics.image_url).toBe('/images/categories/electronics/department.webp');
    expect(electronics.banner_url).toBe('/images/categories/electronics/banner.webp');
    expect(electronics.parent_id).toBeNull();

    const child = store.bySlug('smartphones')!;
    expect(child.level).toBe(3);
    expect(child.parent_id).toBe(store.bySlug('mobile-phones-tablets')!.id);
    expect(child.image_url).toBeNull();
    expect(store.bySlug('mobile-phones-tablets')!.parent_id).toBe(electronics.id);
  });

  it('is idempotent — a second run changes nothing', async () => {
    const store = createFakeCategoryStore();
    await syncCategoryCatalogue({ client: store.client });
    const firstCount = store.count();

    const second = await syncCategoryCatalogue({ client: store.client });
    expect(second.created).toBe(0);
    expect(second.updated).toBe(0);
    expect(second.unchanged).toBe(CATEGORY_CATALOGUE.counts.total);
    expect(store.count()).toBe(firstCount);
    expect(store.calls.create).toBe(firstCount);

    const third = await syncCategoryCatalogue({ client: store.client });
    expect(third.created).toBe(0);
    expect(store.count()).toBe(firstCount);
  });

  it('adopts a legacy demo-seed row instead of inserting a duplicate', async () => {
    const store = createFakeCategoryStore([
      { id: 5, slug: 'food-drinks', name: 'Food & Drinks', level: 1, sort_order: 0, description: 'Legacy demo category' },
      { id: 6, slug: 'professional-services', name: 'Professional Services', level: 1 },
    ]);
    const report = await syncCategoryCatalogue({ client: store.client });

    expect(report.adopted.length).toBeGreaterThanOrEqual(2);
    expect(store.bySlug('food-drinks')).toBeNull();
    expect(store.bySlug('professional-services')).toBeNull();

    const grocery = store.bySlug('grocery-food')!;
    expect(grocery.id).toBe(5); // same row, renamed — its products stay attached
    expect(grocery.name).toBe('Grocery & Food');
    expect(grocery.description).toBe('Legacy demo category'); // operator copy preserved in fill mode
    expect(grocery.image_url).toBe('/images/categories/grocery-food/department.webp');
    expect(store.bySlug('services-professional')!.id).toBe(6);
    expect(store.count()).toBe(CATEGORY_CATALOGUE.counts.total);
  });

  it('preserves operator edits in fill mode', async () => {
    const store = createFakeCategoryStore([
      {
        id: 2, slug: 'electronics', name: 'Phones & Gadgets', description: 'Hand-picked by our team',
        icon: '🛠️', image_url: '/uploads/custom-electronics.webp', level: 1, sort_order: 0,
      },
    ]);
    await syncCategoryCatalogue({ client: store.client, mode: 'fill' });

    const electronics = store.bySlug('electronics')!;
    expect(electronics.name).toBe('Phones & Gadgets');
    expect(electronics.description).toBe('Hand-picked by our team');
    expect(electronics.icon).toBe('🛠️');
    expect(electronics.image_url).toBe('/uploads/custom-electronics.webp');
    // columns the operator left empty are filled from the catalogue
    const catalogue = findCatalogueNode('electronics')!;
    expect(electronics.banner_url).toBe(catalogue.banner);
    expect(electronics.image_alt).toBe(catalogue.imageAlt);
  });

  it('restores catalogue-owned copy in force mode but keeps names and activation', async () => {
    const store = createFakeCategoryStore([
      {
        id: 3, slug: 'electronics', name: 'Phones & Gadgets', description: 'Stale copy',
        image_url: '/uploads/custom-electronics.webp', is_active: false, level: 1, sort_order: 5, is_featured: false,
      },
    ]);
    const report = await syncCategoryCatalogue({ client: store.client, mode: 'force' });
    expect(report.mode).toBe('force');

    const catalogue = findCatalogueNode('electronics')!;
    const electronics = store.bySlug('electronics')!;
    expect(electronics.description).toBe(catalogue.description);
    expect(electronics.image_url).toBe(catalogue.image);
    expect(electronics.name).toBe(catalogue.name); // force re-asserts the catalogue label
    expect(electronics.is_featured).toBe(true);
    // …but a retired category is never brought back to life by a re-seed
    expect(electronics.is_active).toBe(false);
  });

  it('never re-activates a retired category and never deletes rows', async () => {
    const store = createFakeCategoryStore([
      { id: 4, slug: 'electronics', name: 'Electronics', is_active: false, level: 1 },
      { id: 7, slug: 'operator-custom', name: 'Flash Deals', is_active: true, level: 1, sort_order: 99 },
    ]);
    await syncCategoryCatalogue({ client: store.client });
    await syncCategoryCatalogue({ client: store.client, mode: 'force' });

    expect(store.bySlug('electronics')!.is_active).toBe(false);
    expect(store.bySlug('operator-custom')).not.toBeNull(); // untouched rows survive
    expect(store.count()).toBe(CATEGORY_CATALOGUE.counts.total + 1);
  });

  it('stamps the requested tenant on rows it creates', async () => {
    const store = createFakeCategoryStore();
    await syncCategoryCatalogue({ client: store.client, tenantId: 1 });
    expect(store.bySlug('electronics')!.tenant_id).toBe(1);
  });

  it('adopts a never-placed child in fill mode but respects an operator placement', async () => {
    const store = createFakeCategoryStore([
      { id: 8, slug: 'electronics', name: 'Electronics', level: 1 },
      { id: 9, slug: 'mobile-phones-tablets', name: 'Mobile Phones & Tablets', parent_id: null, level: 2 },
    ]);

    await syncCategoryCatalogue({ client: store.client, mode: 'fill' });
    // parent_id NULL means nobody placed it, so filling the tree is a repair, not an edit
    expect(store.bySlug('mobile-phones-tablets')!.parent_id).toBe(store.bySlug('electronics')!.id);
  });

  it('leaves an operator-chosen parent alone in fill mode and repairs it in force mode', async () => {
    const store = createFakeCategoryStore([
      { id: 8, slug: 'electronics', name: 'Electronics', level: 1 },
      { id: 9, slug: 'home-living', name: 'Home & Living', level: 1 },
      { id: 10, slug: 'mobile-phones-tablets', name: 'Phones', parent_id: 9, level: 2 },
    ]);

    const fill: CategorySyncReport = await syncCategoryCatalogue({ client: store.client, mode: 'fill' });
    expect(fill.adopted).toHaveLength(0);
    expect(store.bySlug('mobile-phones-tablets')!.parent_id).toBe(9);

    await syncCategoryCatalogue({ client: store.client, mode: 'force' });
    expect(store.bySlug('mobile-phones-tablets')!.parent_id).toBe(store.bySlug('electronics')!.id);
  });
});
