import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';
import { meaningfulTokens } from './discoveryIntent.js';

/**
 * WMPC — MARKETPLACE VERIFIED-FACT KNOWLEDGE
 *
 * The assistant's general pipeline answers "find me a laptop" style requests by
 * searching the catalogue, which is the right behaviour for discovery. It is
 * the WRONG behaviour for a direct factual question about one named record:
 * "What is the price of the MacBook Air M2?" must answer with that product's
 * live price — not a list of three products — and "Which vendor sells it?"
 * must name the actual vendor from the product row.
 *
 * This module is the factual layer for those questions. Every answer is built
 * from rows read inside the same request, under the public read-only scope, and
 * every claim is traceable to a column. Nothing here guesses:
 *
 *   • a product question only answers when the message resolves to exactly one
 *     published, active listing (see `resolvePublishedProduct`); when it does
 *     not, this layer declines and the normal pipeline responds;
 *   • a fact that cannot be read from the row (no vendor profile, no category)
 *     returns `UNVERIFIED_INFORMATION` instead of a plausible-sounding filler;
 *   • unpublished / draft / suspended listings and cancelled or past events are
 *     never described as current.
 *
 * Doctrine (docs/AI_KNOWLEDGE_SYSTEM.md): the database is the source of truth.
 * No price, stock figure, vendor name or date in these answers is generated.
 */

/** The mandated response when a fact cannot be verified against records. */
export const UNVERIFIED_INFORMATION =
  "I couldn't verify that information from our current website records. Please contact our support team for confirmation.";

/**
 * Statuses a customer may be told about. DRAFT / PENDING_REVIEW / REJECTED /
 * SUSPENDED / INACTIVE / EXPIRED are not public, and SOLD is not purchasable.
 * OUT_OF_STOCK stays in scope precisely so the honest answer ("out of stock")
 * can be given instead of silence.
 */
const PUBLIC_PRODUCT_STATUSES = ['ACTIVE', 'PUBLISHED', 'OUT_OF_STOCK'] as const;

/**
 * Words that describe the QUESTION rather than the product. Removing them is
 * what turns "What is the price of the MacBook Air M2?" into the tokens
 * ["macbook", "air", "m2"] that must all appear in the product name.
 */
const FACT_STOPWORDS = new Set([
  'what', 'whats', 'which', 'who', 'whom', 'whose', 'is', 'are', 'was', 'were', 'do', 'does', 'did',
  'the', 'a', 'an', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'my', 'our', 'your', 'it', 'its',
  'this', 'that', 'these', 'those', 'and', 'or', 'me', 'please', 'can', 'could', 'would', 'will',
  'price', 'prices', 'priced', 'cost', 'costs', 'how', 'much', 'selling', 'sells', 'sell', 'sold',
  'stock', 'stocks', 'available', 'availability', 'available', 'available', 'out', 'have', 'has',
  'vendor', 'vendors', 'store', 'stores', 'shop', 'seller', 'category', 'categories', 'subcategory',
  'subcategories', 'department', 'departments', 'contains', 'contained', 'listed', 'list', 'under',
  'belong', 'belongs', 'find', 'show', 'tell', 'about', 'there', 'any', 'currently', 'current',
  'right', 'now', 'today', 'still', 'you', 'your', 's', 'i', 'we', 'us',
]);

export interface VerifiedProductFacts {
  id: number;
  name: string;
  price: number;
  currency: string;
  stock: number;
  status: string;
  productType: string;
  vendorId: number | null;
  vendorName: string | null;
  vendorVerified: boolean;
  categoryId: number | null;
  categoryPath: string[];
  url: string;
}

export interface VerifiedFactResult {
  answer: string;
  intent: string;
  source: 'marketplace_fact';
  products?: Array<Record<string, unknown>>;
}

function lowerTokens(text: string): string[] {
  return [...new Set(meaningfulTokens(text).map((token) => token.toLowerCase().trim()))];
}

function factTokens(message: string): string[] {
  return lowerTokens(message).filter((token) => token.length >= 2 && !FACT_STOPWORDS.has(token));
}

function money(value: number, currency: string): string {
  const amount = Number.isFinite(value) ? value : 0;
  const formatted = amount.toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return currency === 'NGN' || !currency ? `₦${formatted}` : `${currency} ${formatted}`;
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** True when the full product name is mentioned verbatim in the message. */
function nameFullyMentioned(name: string, message: string): boolean {
  const needle = normalize(name);
  if (!needle) return false;
  return ` ${normalize(message)} `.includes(` ${needle} `);
}

function categoryPathOf(row: {
  name: string;
  parent?: { name: string; parent?: { name: string } | null } | null;
}): string[] {
  const path = [row.parent?.parent?.name, row.parent?.name, row.name].filter(Boolean) as string[];
  return path;
}

/**
 * Resolve the ONE published listing a message is asking about.
 *
 * Every remaining token must appear in the product name (AND, case-insensitive),
 * which keeps "laptops" from resolving to an arbitrary row. When several rows
 * match, the one whose full name is mentioned verbatim wins (longest first);
 * otherwise the answer is "ambiguous" and the caller declines instead of
 * picking a listing at random.
 */
export async function resolvePublishedProduct(message: string): Promise<VerifiedProductFacts | undefined> {
  const tokens = factTokens(message);
  if (!tokens.length) return undefined;
  // Require a distinctive token: ["a", "of"] style residue must never drive a
  // product lookup, and single-letter noise cannot match a real catalogue row.
  if (!tokens.some((token) => token.length >= 3)) return undefined;

  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    if (!db.product) return [];
    return db.product.findMany({
      where: {
        status: { in: [...PUBLIC_PRODUCT_STATUSES] },
        AND: tokens.map((token) => ({ name: { contains: token, mode: 'insensitive' as const } })),
      },
      select: {
        id: true,
        name: true,
        price: true,
        currency: true,
        stock: true,
        status: true,
        product_type: true,
        vendor_id: true,
        vendor: { select: { vendor_profile: { select: { business_name: true, is_verified: true } } } },
        category: {
          select: {
            id: true,
            name: true,
            parent: { select: { name: true, parent: { select: { name: true } } } },
          },
        },
      },
      take: 8,
    });
  });

  if (!rows.length) return undefined;

  const mentioned = rows.filter((row) => nameFullyMentioned(row.name, message));
  const chosen = mentioned.length
    ? mentioned.slice().sort((a, b) => b.name.length - a.name.length)[0]
    : rows.length === 1
      ? rows[0]
      : undefined;
  if (!chosen) return undefined;

  const profile = chosen.vendor?.vendor_profile ?? null;
  return {
    id: chosen.id,
    name: chosen.name,
    price: Number(chosen.price),
    currency: chosen.currency || 'NGN',
    stock: Number(chosen.stock ?? 0),
    status: String(chosen.status),
    productType: String(chosen.product_type ?? 'PHYSICAL'),
    vendorId: chosen.vendor_id ?? null,
    vendorName: profile?.business_name ?? null,
    vendorVerified: Boolean(profile?.is_verified),
    categoryId: chosen.category?.id ?? null,
    categoryPath: chosen.category ? categoryPathOf(chosen.category) : [],
    url: `/products/${chosen.id}`,
  };
}

function isAvailable(facts: VerifiedProductFacts): boolean {
  return facts.stock > 0 && facts.status !== 'OUT_OF_STOCK';
}

function availabilitySentence(facts: VerifiedProductFacts): string {
  if (facts.productType === 'SERVICE') return 'Availability is confirmed by the provider when you enquire.';
  return isAvailable(facts)
    ? `It is currently in stock (${facts.stock} available).`
    : 'It is currently out of stock.';
}

function productCard(facts: VerifiedProductFacts): Record<string, unknown> {
  return {
    id: facts.id,
    title: facts.name,
    price: facts.price,
    currency: facts.currency,
    url: facts.url,
    stock: facts.stock,
    productType: facts.productType,
    category: facts.categoryPath[facts.categoryPath.length - 1] ?? null,
    vendor: facts.vendorName,
  };
}

export type ProductFactKind = 'price' | 'availability' | 'vendor' | 'category';

/** Build the answer for one factual question about one resolved listing. */
export function productFactAnswer(facts: VerifiedProductFacts, kind: ProductFactKind): VerifiedFactResult {
  const vendor = facts.vendorName
    ? `${facts.vendorName}${facts.vendorVerified ? ' (verified vendor)' : ''}`
    : null;
  const price = `${money(facts.price, facts.currency)}`;
  const base = { intent: `product_${kind}`, source: 'marketplace_fact' as const, products: [productCard(facts)] };

  if (kind === 'price') {
    if (!Number.isFinite(facts.price) || facts.price <= 0) {
      return { ...base, answer: `${facts.name} is listed without a published price. ${UNVERIFIED_INFORMATION}` };
    }
    return {
      ...base,
      answer: [
        `${facts.name} costs ${price}${vendor ? ` from ${vendor}` : ''}.`,
        availabilitySentence(facts),
        `Listing: ${facts.url}`,
      ].join(' '),
    };
  }

  if (kind === 'availability') {
    if (facts.productType === 'SERVICE') {
      return { ...base, answer: `${facts.name} is a service listing at ${price}. Availability is confirmed by the provider when you enquire. Listing: ${facts.url}` };
    }
    return {
      ...base,
      answer: [
        isAvailable(facts)
          ? `Yes — ${facts.name} is in stock right now (${facts.stock} available).`
          : `${facts.name} is currently out of stock.`,
        `${vendor ?? 'The vendor'} lists it at ${price}.`,
        `Listing: ${facts.url}`,
      ].join(' '),
    };
  }

  if (kind === 'vendor') {
    if (!vendor || !facts.vendorId) {
      return { ...base, answer: `${facts.name} is published without a vendor profile I can verify. ${UNVERIFIED_INFORMATION}` };
    }
    return {
      ...base,
      answer: [
        `${facts.name} is sold by ${vendor}.`,
        `${price}. ${availabilitySentence(facts)}`,
        `Store: /stores/${facts.vendorId}`,
        `Listing: ${facts.url}`,
      ].join(' '),
    };
  }

  // category
  if (!facts.categoryPath.length) {
    return { ...base, answer: `${facts.name} is not currently assigned to a published category. ${UNVERIFIED_INFORMATION}` };
  }
  return {
    ...base,
    answer: [
      `${facts.name} is listed under ${facts.categoryPath.join(' → ')}.`,
      `Browse that subcategory: /products?categoryId=${facts.categoryId}`,
      `Listing: ${facts.url}`,
    ].join(' '),
  };
}

/** Which fact, if any, the message is asking about. */
export function productFactKind(message: string): ProductFactKind | undefined {
  if (/\bwhich (?:sub)?categor(?:y|ies)\b|\bwhat (?:sub)?categor(?:y|ies)\b|\bwhich department\b|\bcategor(?:y|ies) (?:is|does)\b|\blisted under\b|\bwhat categor(?:y|ies)\b/i.test(message)) return 'category';
  if (/\bwhich (?:vendor|store|seller)\b|\bwho sells\b|\bwho is selling\b|\bsold by\b|\bvendor for\b|\bwhich vendor\b/i.test(message)) return 'vendor';
  if (/\bin stock\b|\bout of stock\b|\bavailab(?:le|ility)\b|\bcan i buy\b|\bis it available\b/i.test(message)) return 'availability';
  if (/\bprice\b|\bcost\b|\bhow much\b|\bhow much is\b|\bpriced\b/i.test(message)) return 'price';
  return undefined;
}

/**
 * Resolve a live product category by name or slug.
 *
 * Shoppers say "Phones" and "Computers"; the records say "Mobile Phones &
 * Accessories" and "Computers & Laptops". An exact-only lookup silently missed
 * those, which is why "difference between Phones and Computers" fell through to
 * "I can't answer that". The fallback requires EVERY word of the asked term to
 * appear in the category name AND exactly one category to match — two hits stay
 * unresolved rather than being picked arbitrarily.
 */
async function resolveCategoryByName(name: string): Promise<{ id: number; name: string; slug: string; parent?: { name: string } | null } | undefined> {
  const clean = name.replace(/\s+(?:category|department)\s*$/i, '').replace(/[?.!]+$/, '').trim();
  if (clean.length < 2) return undefined;
  const tokens = lowerTokens(clean).filter((token) => token.length >= 3 && !FACT_STOPWORDS.has(token));

  // The whole active category table is small reference data (hundreds of rows),
  // so it is read and matched here instead of relying on SQL `contains`: a
  // substring match made "Phones" resolve to BOTH "Mobile Phones &
  // Accessories" and "Audio & Headphones", which is exactly the ambiguity that
  // must never be guessed at. Matching is on word boundaries.
  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    if (!db.productCategory) return [];
    return db.productCategory.findMany({
      where: { is_active: true },
      select: { id: true, name: true, slug: true, parent: { select: { name: true } } },
      take: 2000,
    });
  });
  if (!rows.length) return undefined;

  const exact = rows.filter((row) => row.name.toLowerCase() === clean.toLowerCase() || row.slug.toLowerCase() === clean.toLowerCase());
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return undefined;

  if (!tokens.length) return undefined;
  const wordMatch = rows.filter((row) => {
    const words = new Set(normalize(row.name).split(' '));
    return tokens.every((token) => words.has(token));
  });
  return wordMatch.length === 1 ? wordMatch[0] : undefined;
}

interface CategorySnapshot {
  id: number;
  name: string;
  liveListings: number;
  subcategories: string[];
  examples: string[];
}

async function categorySnapshot(category: { id: number; name: string; slug: string; parent?: { name: string } | null }): Promise<CategorySnapshot> {
  return withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const children = await db.productCategory.findMany({
      where: { parent_id: category.id, is_active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 40,
    });
    const ids = [category.id, ...children.map((child) => child.id)];
    const [liveListings, examples] = await Promise.all([
      db.product.count({ where: { category_id: { in: ids }, status: { in: [...PUBLIC_PRODUCT_STATUSES] } } }),
      db.product.findMany({
        where: { category_id: { in: ids }, status: { in: [...PUBLIC_PRODUCT_STATUSES] } },
        select: { name: true },
        orderBy: { created_at: 'desc' },
        take: 3,
      }),
    ]);
    return {
      id: category.id,
      name: category.name,
      liveListings,
      subcategories: children.map((child) => child.name),
      examples: examples.map((row) => row.name),
    };
  });
}

/**
 * "What is the difference between Phones and Computers?"
 *
 * Only intercepted when BOTH sides resolve to live categories, so a product
 * comparison ("difference between X and Y" where X/Y are listings) is never
 * hijacked. The answer states only what the records contain: structure, live
 * listing counts and real example listings — never invented category copy.
 */
export async function compareCategoriesByName(message: string): Promise<VerifiedFactResult | undefined> {
  if (!/\b(difference|differences|compare|comparison|vs\.?|versus)\b/i.test(message)) return undefined;
  const parts = message
    .replace(/^.*?\b(?:between|compare)\b/i, '')
    .split(/\s+(?:and|vs\.?|versus|with)\s+/i)
    .map((part) => part.replace(/\bcategor(?:y|ies)\b|\bdepartments?\b/gi, '').replace(/[?.!]+$/, '').trim())
    .filter(Boolean);
  if (parts.length !== 2) return undefined;
  const [left, right] = await Promise.all([resolveCategoryByName(parts[0]), resolveCategoryByName(parts[1])]);
  if (!left || !right) return undefined;
  const [a, b] = await Promise.all([categorySnapshot(left), categorySnapshot(right)]);

  const label = (resolved: { name: string; parent?: { name: string } | null }) =>
    resolved.parent?.name ? `${resolved.name} (under ${resolved.parent.name})` : resolved.name;
  const describe = (snapshot: CategorySnapshot) => {
    const count = snapshot.subcategories.length;
    const structure = count
      ? `It has ${count} subcategor${count === 1 ? 'y' : 'ies'} (${snapshot.subcategories.slice(0, 4).join(', ')}${count > 4 ? ', …' : ''}).`
      : 'It has no subcategories yet.';
    const listings = snapshot.liveListings
      ? `It currently has ${snapshot.liveListings} live listing${snapshot.liveListings === 1 ? '' : 's'}${snapshot.examples.length ? `, for example ${snapshot.examples.join(', ')}` : ''}.`
      : 'It currently has no live listings.';
    return `${snapshot.name}: ${structure} ${listings}`;
  };

  return {
    intent: 'category_comparison',
    source: 'marketplace_fact',
    answer: [
      `From the live catalogue, ${label(left)} and ${label(right)} are separate parts of the catalogue:`,
      `• ${describe(a)}`,
      `• ${describe(b)}`,
      `Browse ${a.name}: /products?categoryId=${a.id} · ${b.name}: /products?categoryId=${b.id}`,
    ].join('\n'),
  };
}

/** "What is new on the marketplace?" — genuinely recent, published records only. */
export async function recentlyPublished(): Promise<VerifiedFactResult | undefined> {
  const data = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const [products, posts] = await Promise.all([
      db.product.findMany({
        where: { status: { in: [...PUBLIC_PRODUCT_STATUSES] } },
        select: { id: true, name: true, price: true, currency: true, created_at: true },
        orderBy: { created_at: 'desc' },
        take: 3,
      }),
      db.blogPost.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, title: true, slug: true, published_at: true, created_at: true },
        orderBy: [{ published_at: 'desc' }, { created_at: 'desc' }],
        take: 3,
      }),
    ]);
    return { products, posts };
  });

  if (!data.products.length && !data.posts.length) {
    return { intent: 'marketplace_new', source: 'marketplace_fact', answer: 'Nothing has been published on WMPC yet, so there is no new activity to report.' };
  }

  const lines: string[] = [];
  if (data.products.length) {
    lines.push(`Newest live listings:\n${data.products.map((row) => `• ${row.name} — ${money(Number(row.price), row.currency)} — /products/${row.id}`).join('\n')}`);
  }
  if (data.posts.length) {
    lines.push(`Latest published posts:\n${data.posts.map((row) => `• ${row.title} — /blog/${row.slug}`).join('\n')}`);
  }
  return { intent: 'marketplace_new', source: 'marketplace_fact', answer: lines.join('\n') };
}

/** "Are there any events coming up?" — published, not cancelled, not past. */
export async function upcomingEvents(now: Date = new Date()): Promise<VerifiedFactResult | undefined> {
  const rows = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    if (!db.event) return [];
    return db.event.findMany({
      where: {
        status: { in: ['PUBLISHED', 'LIVE'] },
        cancelled_at: null,
        end_time: { gte: now },
      },
      select: { id: true, title: true, start_time: true, end_time: true, location_name: true },
      orderBy: { start_time: 'asc' },
      take: 5,
    });
  });
  if (!rows.length) {
    return { intent: 'marketplace_events', source: 'marketplace_fact', answer: 'There are no published events scheduled at the moment.' };
  }
  return {
    intent: 'marketplace_events',
    source: 'marketplace_fact',
    answer: `Upcoming WMPC events:\n${rows.map((row) => {
      const when = row.start_time.toISOString().slice(0, 10);
      const where = row.location_name ? ` · ${row.location_name}` : '';
      return `• ${row.title} — ${when}${where} — /events/${row.id}`;
    }).join('\n')}`,
  };
}

/**
 * Entry point used by the assistant. Returns a verified answer for narrow,
 * explicitly factual questions, or `undefined` to let the normal discovery
 * pipeline answer. Declining is the safe default: an unverified name never
 * becomes a factual claim.
 */
export async function answerVerifiedFact(message: string): Promise<VerifiedFactResult | undefined> {
  const text = String(message ?? '').trim();
  if (!text) return undefined;

  if (/\bwhat(?:'s| is)?\s+new\b|\bnew (?:arrivals|products|listings)\b|\bwhat is new\b|\bwhat's new\b/i.test(text)) {
    return recentlyPublished();
  }

  if (/\bevents?\b/i.test(text) && /\b(coming up|upcoming|happening|any events|this (?:week|weekend|month)|schedule)\b/i.test(text)) {
    return upcomingEvents();
  }

  const comparison = await compareCategoriesByName(text);
  if (comparison) return comparison;

  const kind = productFactKind(text);
  if (!kind) return undefined;
  const facts = await resolvePublishedProduct(text);
  // No resolution => decline. Infrastructure questions that merely contain a
  // fact word ("Is NIN verification available?", "What features are
  // available?") are website/catalogue questions, not listings, and the
  // discovery pipeline answers them correctly. Intercepting them here turned
  // four published website answers into "no listing matches".
  if (!facts) return undefined;
  return productFactAnswer(facts, kind);
}
