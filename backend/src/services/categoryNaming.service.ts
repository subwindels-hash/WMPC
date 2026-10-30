/**
 * Product-category naming.
 *
 * A CSV bulk upload turned whatever text sat in its `category` column into a
 * brand-new category whose NAME was that raw value and whose slug was the
 * slugified copy. A supplier sheet that repeats "Solar Agro Equipment" with a
 * generated per-row suffix therefore produced a family of categories that all
 * read like database keys:
 *
 *   Solar Agro Equipment mvukofbc
 *   Solar Agro Equipment mvukqkyr
 *   Solar Agro Equipment mvuksdyr
 *   Solar Agro Equipment mvukw6y1
 *   Solar Agro Equipment mvuky3o7
 *
 * The products are legitimate; the category rows and their names are not. This
 * module owns the one definition of:
 *
 *   • what a category is CALLED (a human label — never a slug, never an id),
 *   • which names describe the SAME category (so an import reuses a category
 *     instead of creating a sibling), and
 *   • which existing rows are duplicates of each other (so a repair can merge
 *     them instead of hiding them).
 *
 * Nothing here deletes or renames a product. A repair merges by moving products
 * and child categories onto one canonical row.
 */

/** Last words that are meaningful even though they look short or odd. */
const KEEP_LAST_WORDS = new Set([
  'pro', 'max', 'plus', 'mini', 'lite', 'ultra', 'prime', 'gold', 'silver',
  'kids', 'men', 'women', 'sale', 'new', 'tv', 'sms', 'vtu', 'sim', 'air',
  'super', 'smart', 'home', 'care', 'tech', 'shop', 'store', 'food', 'foods',
  'agro', 'farm', 'farms', 'seed', 'seeds', 'feed', 'feeds', 'poultry',
  'books', 'media', 'sports', 'outdoors', 'toys', 'games', 'music', 'photo',
  'beauty', 'health', 'babies', 'adults', 'junior', 'senior', 'office',
  'school', 'schools', 'travel', 'hotels', 'decor', 'kitchen', 'garden',
]);

function vowelRatio(token: string): number {
  const letters = token.replace(/[^a-z]/g, '');
  if (!letters) return 1;
  return letters.replace(/[^aeiouy]/g, '').length / letters.length;
}

/** `solar-agro-equipment` / `SOLAR_AGRO` / `solar  agro` → `Solar Agro`. */
export function humaniseCategoryName(value: string): string {
  const raw = String(value ?? '').trim().replace(/^["'`]+|["'`]+$/g, '');
  if (!raw) return '';
  const spaced = raw.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const words = spaced.split(' ');
  const shouty = words.every(word => word === word.toUpperCase());
  const whispery = words.every(word => word === word.toLowerCase());
  if (!shouty && !whispery) return spaced;
  return words
    .map(word => (word.length > 2 ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase()))
    .join(' ');
}

/**
 * Could this last word be a generated identifier rather than a word? Shape test
 * only — length, characters, and "does not look pronounceable". Deciding to
 * actually drop it needs evidence (a digit, a leaked id, or a duplicate).
 */
export function looksGeneratedToken(token: string): boolean {
  const value = token.trim();
  if (!/^[a-z0-9]{6,12}$/i.test(value)) return false;
  if (KEEP_LAST_WORDS.has(value.toLowerCase())) return false;
  if (/\d/.test(value)) return true;
  if (vowelRatio(value) <= 0.3) return true;
  return /[bcdfghjklmnpqrstvwxz]{5,}/i.test(value);
}

function wordsOf(name: string): string[] {
  return humaniseCategoryName(name).split(' ').filter(Boolean);
}

/** A leaked row id or a digit-bearing generated token is never a label. */
function isIdentifierToken(token: string): boolean {
  return /^\d{3,}$/.test(token) || (/^[a-z0-9]{6,12}$/i.test(token) && /\d/.test(token) && !KEEP_LAST_WORDS.has(token.toLowerCase()));
}

const normaliseForCompare = (value: string): string =>
  value.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();

export interface CategoryNameResolution {
  /** What the customer sees. */
  display: string;
  /** Comparison key — equal for names that describe one category. */
  key: string;
  /** Trailing token removed as noise, when one was removed. */
  dropped?: string;
  /** How the decision was reached, for logs and repair reports. */
  basis: 'clean' | 'identifier' | 'duplicate';
}

/**
 * Resolve a set of category names together.
 *
 * Evidence-based by design: a trailing token is only removed when it is an
 * identifier (digits / leaked row id) or when another category in the same set
 * proves it is noise (its prefix is already a category, or two rows share that
 * prefix). A unique, human-looking name such as "Brand strengths" is never
 * trimmed.
 */
export function resolveCategoryNames(names: string[]): CategoryNameResolution[] {
  const prepared = names.map(name => {
    const words = wordsOf(name);
    const last = words[words.length - 1] ?? '';
    const identifier = words.length > 1 && isIdentifierToken(last);
    const candidate = words.length > 1 && !identifier && looksGeneratedToken(last);
    return { name, words, last, identifier, candidate };
  });

  const existing = new Set(prepared.map(entry => normaliseForCompare(entry.words.join(' '))));
  const baseCounts = new Map<string, number>();
  for (const entry of prepared) {
    if (!entry.candidate) continue;
    const base = normaliseForCompare(entry.words.slice(0, -1).join(' '));
    baseCounts.set(base, (baseCounts.get(base) ?? 0) + 1);
  }

  return prepared.map(entry => {
    const display = entry.words.join(' ');
    if (entry.identifier) {
      const clean = entry.words.slice(0, -1).join(' ');
      return { display: clean, key: normaliseForCompare(clean), dropped: entry.last, basis: 'identifier' as const };
    }
    if (entry.candidate) {
      const base = entry.words.slice(0, -1);
      const baseKey = normaliseForCompare(base.join(' '));
      // Evidence: the prefix is already a category of its own, or a sibling
      // category uses the same prefix with a different suffix.
      if (existing.has(baseKey) || (baseCounts.get(baseKey) ?? 0) > 1) {
        return { display: base.join(' '), key: baseKey, dropped: entry.last, basis: 'duplicate' as const };
      }
    }
    return { display, key: normaliseForCompare(display), basis: 'clean' as const };
  });
}

/** The label a customer should see, given what else exists in the catalogue. */
export function categoryDisplayName(value: string, siblings: string[] = []): string {
  const names = [value, ...siblings.filter(name => name !== value)];
  const index = resolveCategoryNames(names).findIndex(entry => entry.name === value);
  const resolution = resolveCategoryNames(names)[index < 0 ? 0 : index];
  return resolution?.display || humaniseCategoryName(value);
}

/** Two names describe one category when their keys match. */
export function categoryKey(value: string, siblings: string[] = []): string {
  const names = [value, ...siblings.filter(name => name !== value)];
  const index = resolveCategoryNames(names).findIndex(entry => entry.name === value);
  const resolution = resolveCategoryNames(names)[index < 0 ? 0 : index];
  return resolution?.key || normaliseForCompare(humaniseCategoryName(value));
}

export interface CategoryLike {
  id: number;
  name: string;
  slug?: string;
  is_active?: boolean;
  parent_id?: number | null;
  product_count?: number;
  created_at?: Date | string | null;
}

export interface DuplicateCategoryGroup<T extends CategoryLike = CategoryLike> {
  key: string;
  displayName: string;
  /** Rows describing the same category, canonical first. */
  rows: T[];
}

/**
 * Group categories that describe one thing under different spellings/suffixes.
 * The canonical row is the one with the most products, then the oldest, so a
 * merge never strands a listing on a retired row.
 */
export function duplicateCategoryGroups<T extends CategoryLike>(rows: T[]): Array<DuplicateCategoryGroup<T>> {
  // Identically named subcategories under different departments are deliberate.
  // Resolve only among siblings; curated slugs keep their exact names.
  const siblings = new Map<number | null, T[]>();
  for (const row of rows) {
    const parent = row.parent_id ?? null;
    siblings.set(parent, [...(siblings.get(parent) ?? []), row]);
  }
  const buckets = new Map<string, { display: string; rows: T[] }>();
  for (const [parent, group] of siblings) {
    const resolutions = resolveCategoryNames(group.map(row => row.name));
    group.forEach((row, index) => {
      const resolution = row.slug?.includes('--')
        ? { key: normaliseForCompare(row.name), display: row.name }
        : resolutions[index];
      if (!resolution?.key) return;
      const scopedKey = `${parent ?? 'root'}:${resolution.key}`;
      const bucket = buckets.get(scopedKey) ?? { display: resolution.display, rows: [] };
      bucket.rows.push(row);
      buckets.set(scopedKey, bucket);
    });
  }

  const groups: Array<DuplicateCategoryGroup<T>> = [];
  for (const [key, bucket] of buckets) {
    if (bucket.rows.length < 2) continue;
    const sorted = [...bucket.rows].sort((a, b) => {
      const products = (b.product_count ?? 0) - (a.product_count ?? 0);
      if (products) return products;
      return String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''));
    });
    groups.push({ key: key.slice(key.indexOf(':') + 1), displayName: bucket.display, rows: sorted });
  }
  return groups;
}
