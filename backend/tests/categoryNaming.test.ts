import { describe, expect, it } from 'vitest';
import {
  categoryDisplayName,
  categoryKey,
  duplicateCategoryGroups,
  humaniseCategoryName,
  looksGeneratedToken,
  resolveCategoryNames,
} from '../src/services/categoryNaming.service.js';

/**
 * The suspicious categories from the live site —
 * `Solar Agro Equipment mvukofbc`, `mvukqkyr`, `mvuksdyr`, `mvukw6y1`,
 * `mvuky3o7` — came from a bulk upload that copied a raw sheet value into the
 * category NAME and appended a generated suffix. These tests pin the repair
 * rules: the name a customer sees is the human part, the tokens that describe
 * the same category resolve to the same key, and duplicates are findable so
 * they can be merged rather than hidden.
 */
describe('customer-facing category names', () => {
  it('drops the generated upload suffixes when the family exists', () => {
    const family = ['mvukofbc', 'mvukqkyr', 'mvuksdyr', 'mvukw6y1', 'mvuky3o7'].map(suffix => `Solar Agro Equipment ${suffix}`);
    for (const name of family) {
      expect(categoryDisplayName(name, family)).toBe('Solar Agro Equipment');
    }
  });

  it('keeps a lone human name intact rather than guessing it is noise', () => {
    // No sibling evidence and no digits, so nothing is trimmed: a repair must
    // not silently rename a category that only looks odd.
    expect(categoryDisplayName('Solar Agro Equipment mvukofbc')).toBe('Solar Agro Equipment mvukofbc');
    // A token carrying digits is an identifier and is always dropped.
    expect(categoryDisplayName('Solar Agro Equipment mvukw6y1')).toBe('Solar Agro Equipment');
  });

  it('never shows a slug, a handle or a bare id as the name', () => {
    expect(categoryDisplayName('solar-agro-equipment')).toBe('Solar Agro Equipment');
    expect(categoryDisplayName('Category 123456')).toBe('Category');
    expect(categoryDisplayName('  electronics  ')).toBe('Electronics');
  });

  it('keeps a real short last word', () => {
    expect(categoryDisplayName('Kids Pro')).toBe('Kids Pro');
    expect(categoryDisplayName('Smart TV')).toBe('Smart TV');
  });

  it('marks generated tokens so an import can recognise them', () => {
    expect(looksGeneratedToken('mvukofbc')).toBe(true);
    expect(looksGeneratedToken('mvuky3o7')).toBe(true);
    expect(looksGeneratedToken('electronics')).toBe(false);
    expect(looksGeneratedToken('agro')).toBe(false);
  });
});

describe('one category, many raw names', () => {
  it('resolves the duplicate family to a single key', () => {
    const rows = ['mvukofbc', 'mvukqkyr', 'mvuksdyr', 'mvukw6y1', 'mvuky3o7'].map(suffix => `Solar Agro Equipment ${suffix}`);
    const resolutions = resolveCategoryNames(rows);
    expect(new Set(resolutions.map(row => row.key)).size).toBe(1);
    expect(new Set(resolutions.map(row => row.display)).size).toBe(1);
    expect(resolutions[0].display).toBe('Solar Agro Equipment');
  });

  it('keeps genuinely different categories apart', () => {
    const resolutions = resolveCategoryNames(['Electronics', 'Solar Agro Equipment mvukqkyr', 'Fashion']);
    expect(resolutions.map(row => row.key)).toEqual(['electronics', 'solar agro equipment mvukqkyr', 'fashion']);
    expect(new Set(resolutions.map(row => row.key)).size).toBe(3);
  });

  it('distinguishes names that only differ by a real qualifier', () => {
    expect(categoryKey('Home Decor')).not.toBe(categoryKey('Home Garden'));
    expect(categoryKey('Kids Pro')).not.toBe(categoryKey('Kids'));
  });
});

describe('duplicate detection for repair', () => {
  it('groups the live duplicates and keeps the oldest row as canonical', () => {
    const rows = ['mvukofbc', 'mvukqkyr', 'mvuksdyr', 'mvukw6y1', 'mvuky3o7'].map((suffix, index) => ({
      id: index + 1,
      name: `Solar Agro Equipment ${suffix}`,
      slug: `solar-agro-equipment-${suffix}`,
      product_count: index,
    }));
    const groups = duplicateCategoryGroups(rows);
    expect(groups).toHaveLength(1);
    expect(groups[0].displayName).toBe('Solar Agro Equipment');
    // Canonical first: most products, then oldest — never a stranded listing.
    expect(groups[0].rows[0].id).toBe(5);
    expect(groups[0].rows.map(row => row.name).every(name => name.startsWith('Solar Agro Equipment'))).toBe(true);
  });

  it('leaves a healthy tree alone', () => {
    expect(duplicateCategoryGroups([
      { id: 1, name: 'Electronics', slug: 'electronics' },
      { id: 2, name: 'Fashion', slug: 'fashion' },
      { id: 3, name: 'Phones', slug: 'phones', parent_id: 1 },
    ])).toEqual([]);
  });

  it('humanises a pasted value without inventing words', () => {
    expect(humaniseCategoryName('solar_agro equipment')).toBe('Solar Agro Equipment');
  });
});


describe('department-scoped categories', () => {
  it('never merges similarly named categories across departments or curated siblings', () => {
    expect(duplicateCategoryGroups([
      { id: 1, name: 'Baby Clothing', slug: 'fashion--baby-clothing', parent_id: 10 },
      { id: 2, name: 'Baby Clothing', slug: 'baby--baby-clothing', parent_id: 20 },
      { id: 3, name: 'Solar Panels', slug: 'energy--solar-panels', parent_id: 30 },
      { id: 4, name: 'Solar Inverters', slug: 'energy--solar-inverters', parent_id: 30 },
      { id: 5, name: 'Solar Batteries', slug: 'energy--solar-batteries', parent_id: 30 },
    ])).toEqual([]);
  });
});
