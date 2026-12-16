/**
 * Homepage catalog visibility rules.
 *
 * The software department — software, themes, plugins, modules, hosting and
 * every other non-book digital deliverable — belongs on the dedicated
 * /software store only. Books and ebooks are the deliberate exception and
 * stay visible on the homepage (product rails and category tiles alike).
 */

const DIGITAL_DEPARTMENT_SLUG = 'digital-products';

/** Book-like subtrees of the digital department that may stay on the homepage. */
const HOME_BOOK_PREFIXES = ['digital-products--e-books-pdfs', 'digital-products--digital-guides'];

interface HomeListing {
  product_type?: string | null;
  category?: { slug?: string | null } | null;
}

function inDigitalDepartment(slug: string | null | undefined): boolean {
  return Boolean(slug) && (slug === DIGITAL_DEPARTMENT_SLUG || (slug as string).startsWith(`${DIGITAL_DEPARTMENT_SLUG}--`));
}

function isBookCategory(slug: string): boolean {
  return HOME_BOOK_PREFIXES.some((prefix) => slug === prefix || slug.startsWith(`${prefix}--`));
}

/** True when a product must not appear on the homepage (software etc.). */
export function isHomepageHiddenListing(product: HomeListing): boolean {
  const slug = product.category?.slug ?? null;
  if (!inDigitalDepartment(slug)) return false;
  // Only DIGITAL deliverables are gated: courses and subscriptions that live
  // in the same department tree are not software and stay visible.
  if ((product.product_type ?? 'PHYSICAL') !== 'DIGITAL') return false;
  return !isBookCategory(slug as string);
}

/** Drop homepage-hidden listings from a product array (books/ebooks kept). */
export function withoutHomepageHidden<T extends HomeListing>(items: T[]): T[] {
  return items.filter((item) => !isHomepageHiddenListing(item));
}

/** True for any category of the digital department (root or child) — those
 * tiles and chips belong on /software, not on the homepage. */
export function isHomepageHiddenCategory(category: { slug?: string | null }): boolean {
  return inDigitalDepartment(category.slug);
}
