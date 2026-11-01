import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, uniq } from './dbGate.js';
import { prisma } from '../src/config/database.js';
import { resolveName } from '../src/services/nameResolution.service.js';
import { buildSearchAliases } from '../src/services/searchAlias.service.js';
import { syncWebsiteContentEntity } from '../src/services/websiteContentIndex.service.js';

/**
 * Acceptance evidence for §16 against the real index (652 categories, 84 products,
 * 47 vendor stores). Every case here is a phrasing a customer actually types, not
 * a phrasing shaped to make the matcher look good: the failing ones were recorded
 * from the public assistant before this work.
 */

describeDb('name resolution over the live index', () => {
  beforeAllDb(async () => {});
  afterAllDb(() => {});

  itDb('1 — first word of a longer category name', async () => {
    const result = await resolveName('baby');
    expect(result.status).not.toBe('none');
    // "baby" genuinely matches many categories, so the honest answer is options.
    expect(result.matches.length).toBeGreaterThan(1);
    expect(result.matches.every((match) => match.title.toLowerCase().includes('baby'))).toBe(true);
  }, 60_000);

  itDb('2 — abbreviation', async () => {
    const result = await resolveName('tv');
    expect(result.status).toBe('resolved');
    expect(result.matches[0].title).toContain('Televisions');
    // The official database name is returned, not the abbreviation.
    expect(result.matches[0].title).not.toBe('tv');
  }, 60_000);

  itDb('4 — part of a product name', async () => {
    const partial = await resolveName('macbook');
    const typo = await resolveName('macboo');
    expect(partial.status).toBe('resolved');
    expect(partial.matches[0].title).toContain('MacBook');
    expect(typo.status).toBe('resolved');
    expect(typo.matches[0].entityId).toBe(partial.matches[0].entityId);
  }, 60_000);

  itDb('5 — a page by its common nickname', async () => {
    const result = await resolveName('questions');
    expect(result.status).not.toBe('none');
    expect(result.matches.some((match) => /question|faq/i.test(match.title))).toBe(true);
  }, 60_000);

  itDb('6 — vendor by an abbreviated name', async () => {
    // Use an indexed vendor store: those are the names customers see.
    const vendors = await prisma.searchIndex.findMany({
      where: { entity_type: 'VENDOR_STORE', is_active: true },
      select: { title: true },
      take: 40,
    });
    const name = vendors.map((vendor) => vendor.title ?? '').find((title) => title.trim().split(/\s+/).length > 1);
    expect(name, 'no multi-word vendor to test with').toBeTruthy();
    const firstWord = String(name).trim().split(/\s+/)[0];
    const result = await resolveName(firstWord, { entityTypes: ['VENDOR_STORE'] });
    expect(result.status).not.toBe('none');
    expect(result.matches[0].title.toLowerCase()).toContain(firstWord.toLowerCase());
  }, 60_000);

  itDb('7/8/9 — misspelling, plural and a natural sentence', async () => {
    const misspelt = await resolveName('televisons');
    const plural = await resolveName('televisions');
    const sentence = await resolveName('I want to become a vendor');
    expect(misspelt.status).not.toBe('none');
    expect(misspelt.matches[0].title).toContain('Televisions');
    expect(plural.status).toBe('resolved');
    expect(sentence.status).not.toBe('none');
    expect(sentence.matches[0].title.toLowerCase()).toMatch(/vendor|sell/);
  }, 60_000);

  itDb('10 — an ambiguous short name is reported, not guessed', async () => {
    const result = await resolveName('baby');
    expect(result.status).toBe('ambiguous');
    expect(result.ambiguous).toBe(true);
    expect(result.reason).toMatch(/which one/i);
    // Options must be real records with ids, so the caller can offer them.
    expect(result.matches.every((match) => match.entityId > 0 && match.title.length > 0)).toBe(true);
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
});
