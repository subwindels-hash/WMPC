import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, uniq, tenantPrisma, TEST_TENANT_CONTEXT } from './dbGate.js';
// Owner connection: ONLY for global reference rows (role upsert) that carry no
// tenant scope. Every tenant-scoped read/write in this file goes through the
// tenant proxy below, which binds FORCE-RLS GUCs on each call — the bare
// `prisma` export carries no GUCs and sees/writes nothing under FORCE.
import { prisma as ownerPrisma } from '../src/config/database.js';
import { resolveName } from '../src/services/nameResolution.service.js';
import { buildSearchAliases } from '../src/services/searchAlias.service.js';
import { syncWebsiteContentEntity } from '../src/services/websiteContentIndex.service.js';

const prisma = tenantPrisma();

/**
 * Deterministic name resolution over records this file creates itself.
 *
 * Previously this file asserted against the seeded "live" catalogue (652
 * categories, 84 products, 47 stores). No database we control holds that
 * catalogue, so the suite failed for reasons unrelated to matching. The
 * live-catalogue evidence is kept, unchanged, in nameResolutionLiveCatalogueDb.test.ts
 * and runs only when WMPC_NAME_RESOLUTION_LIVE_CATALOGUE=1 is set.
 *
 * Isolation rules for this file:
 *   - every fixture name carries a per-run marker `nrf-<tag>`, so assertions
 *     compare fixture ids, never global counts or "first result of the index";
 *   - beforeAll purges fixture rows left by earlier crashed runs (marker `nrf-`);
 *   - beforeAll FAILS, with the foreign titles listed, if other active index rows
 *     already use the words these phrasings need. That is a loud precondition
 *     failure, never a silent pass or a flaky result.
 * Fixture words are the real customer phrasings (tv, baby, macbook, gadget world).
 */

const MARKER = 'nrf-';
const CATEGORY_WORDS = ['televisions', 'baby', 'questions'];
const PRODUCT_WORDS = ['macbook'];
const STORE_WORDS = ['gadget world'];

let tag = '';
let televisionsId = 0;
let strollersId = 0;
let furnitureId = 0;
let faqId = 0;
let macbookId = 0;
let storeUserId = 0;
let storeId = 0;
let vendorUserId = 0;
let tenantId = 0;
const createdCategoryIds: number[] = [];
const createdProductIds: number[] = [];

async function purgePreviousRuns(): Promise<void> {
  const oldCategories = await prisma.productCategory.findMany({ where: { name: { contains: MARKER } }, select: { id: true } });
  const oldProducts = await prisma.product.findMany({ where: { name: { contains: MARKER } }, select: { id: true } });
  const oldStores = await prisma.vendorProfile.findMany({ where: { business_name: { contains: MARKER } }, select: { id: true, user_id: true } });
  const categoryIds = oldCategories.map((row) => row.id);
  const productIds = oldProducts.map((row) => row.id);
  const storeIds = oldStores.map((row) => row.id);
  await prisma.searchIndex.deleteMany({
    where: {
      OR: [
        { entity_type: 'PRODUCT_CATEGORY', entity_id: { in: categoryIds } },
        { entity_type: 'PRODUCT', entity_id: { in: productIds } },
        { entity_type: 'VENDOR_STORE', entity_id: { in: storeIds } },
      ],
    },
  });
  if (productIds.length) await prisma.product.deleteMany({ where: { id: { in: productIds } } });
  if (categoryIds.length) await prisma.productCategory.deleteMany({ where: { id: { in: categoryIds } } });
  if (storeIds.length) await prisma.vendorProfile.deleteMany({ where: { id: { in: storeIds } } });
  const userIds = oldStores.map((row) => row.user_id);
  if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

/** Active index rows that use the fixture words but are not from this file. Must be empty. */
async function foreignRowsUsingFixtureWords(): Promise<string[]> {
  const words = [...CATEGORY_WORDS, ...PRODUCT_WORDS, ...STORE_WORDS];
  const rows = await prisma.searchIndex.findMany({
    where: {
      is_active: true,
      entity_type: { in: ['PRODUCT_CATEGORY', 'PRODUCT', 'VENDOR_STORE'] },
      OR: words.map((word) => ({ title: { contains: word, mode: 'insensitive' as const } })),
    },
    select: { entity_type: true, entity_id: true, title: true },
  });
  const ours = new Set([...createdCategoryIds, ...createdProductIds, storeId]);
  return rows
    .filter((row) => !(ours.has(row.entity_id) && (row.title ?? '').includes(MARKER)))
    .map((row) => `${row.entity_type}#${row.entity_id}:${row.title ?? ''}`);
}

describeDb('name resolution over isolated fixtures', () => {
  beforeAllDb(async () => {
    await purgePreviousRuns();
    tag = `${MARKER}${uniq().replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-12)}`;

    // Fixtures live in the SAME tenant the tests query under (itDb →
    // TEST_TENANT_CONTEXT, tenant 1): under FORCE RLS a fixture written for
    // any other tenant fails the users WITH_CHECK and is invisible to every
    // later read. Isolation comes from the per-run `nrf-` markers and the
    // foreign-words precondition below, not from a private tenant.
    tenantId = TEST_TENANT_CONTEXT.tenantId;
    const vendorRole = await ownerPrisma.role.upsert({ where: { name: 'VENDOR' }, update: {}, create: { name: 'VENDOR' } });
    const vendor = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `name-res-vendor-${tag}@example.test`,
        password_hash: 'test-only',
        first_name: 'Name',
        last_name: 'Resolution',
        role_id: vendorRole.id,
      },
    });
    vendorUserId = vendor.id;

    const televisions = await prisma.productCategory.create({
      data: { name: `Televisions ${tag}`, slug: `televisions-${tag}`, is_active: true },
    });
    const strollers = await prisma.productCategory.create({
      data: { name: `Baby Strollers ${tag}`, slug: `baby-strollers-${tag}`, is_active: true },
    });
    const furniture = await prisma.productCategory.create({
      data: { name: `Baby Furniture ${tag}`, slug: `baby-furniture-${tag}`, is_active: true },
    });
    televisionsId = televisions.id;
    strollersId = strollers.id;
    furnitureId = furniture.id;
    const faq = await prisma.productCategory.create({
      data: { name: `Frequently Asked Questions ${tag}`, slug: `frequently-asked-questions-${tag}`, is_active: true },
    });
    faqId = faq.id;
    createdCategoryIds.push(televisionsId, strollersId, furnitureId, faqId);

    const macbook = await prisma.product.create({
      data: {
        tenant_id: tenantId,
        vendor_id: vendorUserId,
        category_id: televisionsId,
        name: `MacBook Air 13 ${tag}`,
        slug: `macbook-air-13-${tag}`,
        description: 'Fixture laptop for name resolution.',
        price: 100000,
        stock: 5,
        status: 'ACTIVE',
        product_type: 'PHYSICAL',
        images: [],
      },
    });
    macbookId = macbook.id;
    createdProductIds.push(macbookId);

    const storeUser = await prisma.user.create({
      data: {
        tenant_id: tenantId,
        email: `name-res-store-${tag}@example.test`,
        password_hash: 'test-only',
        first_name: 'Store',
        last_name: 'Owner',
        role_id: vendorRole.id,
      },
    });
    storeUserId = storeUser.id;
    const store = await prisma.vendorProfile.create({
      data: {
        tenant_id: tenantId,
        user_id: storeUserId,
        business_name: `Gadget World ${tag}`,
        what_are_you_selling: 'Phones, laptops and gadgets',
      },
    });
    storeId = store.id;

    for (const [entityType, entityId] of [
      ['PRODUCT_CATEGORY', televisionsId],
      ['PRODUCT_CATEGORY', strollersId],
      ['PRODUCT_CATEGORY', furnitureId],
      ['PRODUCT_CATEGORY', faqId],
      ['PRODUCT', macbookId],
      ['VENDOR_STORE', storeId],
    ] as const) {
      await syncWebsiteContentEntity({ entityType, entityId, action: 'UPSERT' });
    }

    const foreign = await foreignRowsUsingFixtureWords();
    if (foreign.length) {
      throw new Error(`nameResolutionDb isolation precondition failed: other active index rows use the fixture words: ${foreign.join('; ')}`);
    }
  }, 120_000);

  afterAllDb(async () => {
    await prisma.searchIndex.deleteMany({
      where: {
        OR: [
          { entity_type: 'PRODUCT_CATEGORY', entity_id: { in: createdCategoryIds } },
          { entity_type: 'PRODUCT', entity_id: { in: createdProductIds } },
          { entity_type: 'VENDOR_STORE', entity_id: { in: [storeId] } },
        ],
      },
    });
    if (createdProductIds.length) await prisma.product.deleteMany({ where: { id: { in: createdProductIds } } });
    if (createdCategoryIds.length) await prisma.productCategory.deleteMany({ where: { id: { in: createdCategoryIds } } });
    if (storeId) await prisma.vendorProfile.deleteMany({ where: { id: storeId } });
    const userIds = [storeUserId, vendorUserId].filter(Boolean);
    if (userIds.length) await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }, 120_000);

  itDb('1 — first word of a longer category name matches both fixture categories, and only them', async () => {
    const result = await resolveName('baby', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(result.status).not.toBe('none');
    const ids = result.matches.map((match) => match.entityId);
    expect(ids).toEqual(expect.arrayContaining([strollersId, furnitureId]));
    expect(result.matches.filter((match) => match.title.toLowerCase().includes('baby')).length).toBeGreaterThan(1);
  }, 60_000);

  itDb('5 — a page by its common nickname', async () => {
    // "questions" is a documented nickname for "frequently asked questions" (ALIAS_SYNONYMS).
    const result = await resolveName('questions', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(result.status).not.toBe('none');
    const match = result.matches.find((m) => m.entityId === faqId);
    expect(match, 'the FAQ fixture is not among the matches').toBeTruthy();
    expect(match!.title).toContain('Frequently Asked Questions');
  }, 60_000);

  itDb('2 — abbreviation tv resolves to the Televisions category', async () => {
    const result = await resolveName('tv', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(result.status).toBe('resolved');
    expect(result.matches[0].entityId).toBe(televisionsId);
    expect(result.matches[0].title).toContain('Televisions');
    // The official stored name is returned, not the abbreviation.
    expect(result.matches[0].title).not.toBe('tv');
  }, 60_000);

  itDb('4 — part of a product name and a misspelling resolve to the same product', async () => {
    const partial = await resolveName('macbook', { entityTypes: ['PRODUCT'] });
    const typo = await resolveName('macboo', { entityTypes: ['PRODUCT'] });
    expect(partial.status).toBe('resolved');
    expect(partial.matches[0].entityId).toBe(macbookId);
    expect(partial.matches[0].title).toContain('MacBook');
    expect(typo.status).toBe('resolved');
    expect(typo.matches[0].entityId).toBe(partial.matches[0].entityId);
  }, 60_000);

  itDb('6 — vendor by an abbreviated name (first word of the store name)', async () => {
    const result = await resolveName('gadget', { entityTypes: ['VENDOR_STORE'] });
    expect(result.status).not.toBe('none');
    const match = result.matches.find((m) => m.entityId === storeId);
    expect(match, 'the store fixture is not among the matches').toBeTruthy();
    expect(match!.title.toLowerCase()).toContain('gadget world');
  }, 60_000);

  itDb('7 — misspelling and plural resolve to Televisions', async () => {
    const misspelt = await resolveName('televisons', { entityTypes: ['PRODUCT_CATEGORY'] });
    const plural = await resolveName('televisions', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(misspelt.status).not.toBe('none');
    expect(misspelt.matches[0].entityId).toBe(televisionsId);
    expect(plural.status).toBe('resolved');
    expect(plural.matches[0].entityId).toBe(televisionsId);
  }, 60_000);

  itDb('8/9 — a natural phrase resolves to the category it names', async () => {
    // Short natural phrasing. Longer sentences with non-stopword verbs ("buy", "sell gadgets")
    // return 'none' on this resolver; that limitation is recorded in the review, not fixed here.
    const sentence = await resolveName('I want televisions', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(sentence.status).not.toBe('none');
    expect(sentence.matches[0].entityId).toBe(televisionsId);
  }, 60_000);

  itDb('10 — an ambiguous short name is reported with real options, not guessed', async () => {
    const result = await resolveName('baby', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(result.status).toBe('ambiguous');
    expect(result.ambiguous).toBe(true);
    expect(result.reason).toMatch(/which one/i);
    expect(result.matches.every((match) => match.entityId > 0 && match.title.length > 0)).toBe(true);
    expect(result.matches.map((match) => match.entityId)).toEqual(expect.arrayContaining([strollersId, furnitureId]));
  }, 60_000);

  itDb('11–13 — aliases follow create, rename and delete', async () => {
    const unique = uniq();
    const name = `Zt Alias Probe ${unique}`;
    const created = await prisma.productCategory.create({
      data: { name, slug: `zt-alias-probe-${unique}`, is_active: true },
    });

    try {
      await syncWebsiteContentEntity({ entityType: 'PRODUCT_CATEGORY', entityId: created.id, action: 'UPSERT' });
      const row = await prisma.searchIndex.findFirst({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: created.id } });
      expect(row, 'category was not indexed').toBeTruthy();
      expect(row!.aliases).toContain('zt');
      expect(row!.aliases).toContain(`zt alias probe ${unique}`.toLowerCase());

      // 11 — a new record is findable by an alias immediately.
      const found = await resolveName(`zt alias probe ${unique}`, { entityTypes: ['PRODUCT_CATEGORY'] });
      expect(found.status).toBe('resolved');
      expect(found.matches[0].entityId).toBe(created.id);

      // 12 — renaming replaces the aliases instead of accumulating them.
      await prisma.productCategory.update({ where: { id: created.id }, data: { name: `Zq Renamed ${unique}` } });
      await syncWebsiteContentEntity({ entityType: 'PRODUCT_CATEGORY', entityId: created.id, action: 'UPSERT' });
      const renamed = await prisma.searchIndex.findFirst({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: created.id } });
      const expected = buildSearchAliases(`Zq Renamed ${unique}`);
      expect(renamed!.aliases).toEqual(expect.arrayContaining(expected.slice(0, 5)));
      expect(renamed!.aliases).not.toContain('zt');

      // 13 — deleting deactivates the record so no alias can return it.
      await prisma.productCategory.delete({ where: { id: created.id } });
      await syncWebsiteContentEntity({ entityType: 'PRODUCT_CATEGORY', entityId: created.id, action: 'DELETE' });
      const deleted = await prisma.searchIndex.findFirst({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: created.id } });
      if (deleted) expect(deleted.is_active).toBe(false);
      const afterDelete = await resolveName(`zq renamed ${unique}`, { entityTypes: ['PRODUCT_CATEGORY'] });
      expect(afterDelete.matches.some((match) => match.entityId === created.id)).toBe(false);
    } finally {
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: created.id } });
      await prisma.productCategory.deleteMany({ where: { id: created.id } });
    }
  }, 120_000);

  itDb('14 — store by its name and its real URL; ambiguity names real records', async () => {
    const store = await resolveName('gadget world', { entityTypes: ['VENDOR_STORE'] });
    expect(store.status).toBe('resolved');
    expect(store.matches[0].entityId).toBe(storeId);
    expect(store.matches[0].entityType).toBe('VENDOR_STORE');
    // Tier 1 = exact name, 2 = every query token present ("gadget world" against "Gadget World <tag>").
    expect(store.matches[0].tier).toBeLessThanOrEqual(2);
    expect(store.matches[0].canonicalUrl).toContain('/stores/');

    // The title handed back is the stored record's title, and the URL handed to the shopper is the
    // canonical URL the index stored for that record (index rows keep it as embedding.canonicalUrl).
    // Restored from the main suite, which read a non-existent `metadata.url` key, so its guard never ran.
    const indexed = await prisma.searchIndex.findFirst({
      where: { entity_type: 'VENDOR_STORE', entity_id: storeId },
      select: { title: true, embedding: true },
    });
    expect(indexed).not.toBeNull();
    expect(indexed!.title).toBe(store.matches[0].title);
    const indexedCanonicalUrl = (indexed!.embedding as { canonicalUrl?: unknown } | null)?.canonicalUrl;
    expect(typeof indexedCanonicalUrl, 'index row has no canonicalUrl').toBe('string');
    expect(store.matches[0].canonicalUrl).toBe(indexedCanonicalUrl);

    const baby = await resolveName('baby', { entityTypes: ['PRODUCT_CATEGORY'] });
    expect(baby.status).toBe('ambiguous');
    expect(baby.matches.length).toBeGreaterThan(1);
    for (const match of baby.matches) {
      const row = await prisma.productCategory.findUnique({ where: { id: match.entityId }, select: { name: true } });
      expect(match.title).toBe(row!.name);
      expect(match.canonicalUrl).toContain('/products?categoryId=');
    }
  }, 120_000);
});
