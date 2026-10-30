import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';
import { PUBLIC_ROUTES } from '@/lib/publicRoutes';
import { ALL_HELP_ARTICLES } from '@/lib/helpCenter';

/**
 * Unified XML sitemap for SEO + AEO + GEO.
 *
 * Lists public static routes from the site catalog (single source of
 * truth), plus best-effort dynamic routes (products, categories, vendors,
 * events, blog posts, auctions) fetched from the backend. If the backend
 * is unreachable at build/regeneration time we still emit the static
 * routes — crawlability is never blocked by a transient API failure.
 *
 * Sitemap is regenerated on ISR (revalidate: 3600 = hourly) so new
 * products, blog posts and events appear within an hour without requiring
 * a manual deploy.
 */

import { serverApiBase } from '@/lib/serverApi';

// Absolute origin: a relative URL makes Node's fetch throw and every dynamic
// route (products, events, articles, vendors, auctions) is silently omitted.
const api = serverApiBase();

// ---- Fetch helpers (best-effort; never throw) ---------------------------

const PAGE_SIZE = 100;      // API maximum; larger values are rejected with 400.
const MAX_PAGES = 20;       // bounds build/regeneration time at 2,000 rows per feed.

async function fetchPage(path: string, page: number, extra = ''): Promise<{ rows: Array<Record<string, unknown>>; totalPages: number }> {
  try {
    const res = await fetch(`${api}${path}?limit=${PAGE_SIZE}&page=${page}${extra}`, {
      next: { revalidate: 3600, tags: ['sitemap'] },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { rows: [], totalPages: 0 };
    const json = await res.json();
    return {
      rows: (json?.data ?? []) as Array<Record<string, unknown>>,
      totalPages: Number(json?.meta?.pagination?.totalPages ?? 0),
    };
  } catch {
    return { rows: [], totalPages: 0 };
  }
}

/**
 * Walk a paginated public index.
 *
 * The API caps `limit` at 100 and answers 400 for anything larger, so the old
 * single `limit=5000` request produced no rows at all — the sitemap silently
 * contained zero products and zero articles while still returning HTTP 200.
 */
async function fetchIndex(path: string, extra = ''): Promise<Array<Record<string, unknown>>> {
  const collected: Array<Record<string, unknown>> = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const { rows, totalPages } = await fetchPage(path, page, extra);
    collected.push(...rows);
    if (!rows.length || page >= totalPages) break;
  }
  return collected;
}

const lastmod = (row: Record<string, unknown>, fallback: Date): Date => {
  const raw = (row.updated_at as string) || (row.created_at as string) || (row.updatedAt as string) || (row.createdAt as string);
  if (!raw) return fallback;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? fallback : d;
};

// ---- Main sitemap -------------------------------------------------------

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  // Static routes — derived from the site catalog.
  const staticRoutes: MetadataRoute.Sitemap = [...PUBLIC_ROUTES, ...ALL_HELP_ARTICLES.map((article) => `/help/${article.slug}`)]
    .filter((r) => !r.startsWith('/backup') && !r.startsWith('/cms') && !r.startsWith('/secrets'))
    .map((route) => {
      const isHome = route === '/';
      const isHub = ['/products', '/store', '/services', '/categories', '/blog', '/help', '/sell'].includes(route);
      return {
        url: `${SITE_URL}${route}`,
        lastModified: now,
        changeFrequency: (isHome ? 'hourly' : isHub ? 'daily' : 'weekly') as MetadataRoute.Sitemap[number]['changeFrequency'],
        priority: isHome ? 1 : isHub ? 0.9 : 0.6,
      };
    });

  // Dynamic routes — best-effort. Missing endpoints return [].
  // `/products` and `/blog/posts` paginate; `/products/categories` is the
  // public category index (there is no top-level `/categories` route), and
  // vendors are omitted because the public API exposes a store by id but no
  // enumeration endpoint to crawl.
  const [products, events, posts, auctions, categories] = await Promise.all([
    fetchIndex('/products', '&status=ACTIVE'),
    fetchIndex('/events'),
    fetchIndex('/blog/posts'),
    fetchIndex('/auctions'),
    // depth=3 so every published landing page is listed — departments,
    // subcategories AND tier-3 child categories each resolve at /categories/:slug.
    fetchIndex('/products/categories', '&depth=3'),
  ]);

  const productRoutes: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${SITE_URL}/products/${p.id}${p.slug ? `-${p.slug}` : ''}`,
    lastModified: lastmod(p, now),
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const eventRoutes: MetadataRoute.Sitemap = events.map((e) => ({
    url: `${SITE_URL}/events/${e.id}`,
    lastModified: lastmod(e, now),
    changeFrequency: 'daily',
    priority: 0.7,
  }));

  // Only published articles are listed. The API already excludes drafts,
  // archived and scheduled articles (published_at in the future); the status
  // and is_scheduled guards are kept as a second line of defence so a public
  // feed change can never leak unpublished content into the sitemap.
  const blogRoutes: MetadataRoute.Sitemap = posts
    .filter((p) => (p.status === 'PUBLISHED' || p.status === undefined) && p.is_scheduled !== true)
    .map((p) => ({
      url: `${SITE_URL}/blog/${p.slug}`,
      // Prefer the real publication date so crawlers see when the article was
      // published rather than when the sitemap was generated.
      lastModified: p.publication_date ? new Date(String(p.publication_date)) : lastmod(p, now),
      changeFrequency: 'monthly',
      priority: 0.6,
    }));

  const auctionRoutes: MetadataRoute.Sitemap = auctions.map((a) => ({
    url: `${SITE_URL}/auctions/${a.id}`,
    lastModified: lastmod(a, now),
    changeFrequency: 'hourly',
    priority: 0.6,
  }));

  // `/products/categories` returns the catalogue as a tree (departments with
  // nested subcategories and child categories), so every landing page is
  // collected by walking it — mapping only the top level would list 31 URLs
  // and silently drop the other 900+ published category pages.
  const categoryRows: Record<string, unknown>[] = [];
  const collectCategories = (rows: unknown) => {
    if (!Array.isArray(rows)) return;
    for (const row of rows as Record<string, unknown>[]) {
      categoryRows.push(row);
      collectCategories(row.children);
    }
  };
  collectCategories(categories);

  const categoryRoutes: MetadataRoute.Sitemap = categoryRows
    .filter((c) => typeof c.slug === 'string' && c.slug.length > 0)
    .map((c) => ({
      url: `${SITE_URL}/categories/${c.slug as string}`,
      lastModified: lastmod(c, now),
      // Departments and subcategories are the crawl entry points; tier-3 child
      // categories are numerous and narrow, so they are weighted lower.
      changeFrequency: 'weekly' as const,
      priority: c.level === 1 ? 0.8 : c.level === 2 ? 0.7 : 0.5,
    }));

  // De-duplicate (a URL should only appear once).
  const seen = new Set<string>();
  const all = [
    ...staticRoutes,
    ...productRoutes,
    ...eventRoutes,
    ...blogRoutes,
    ...auctionRoutes,
    ...categoryRoutes,
  ].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });

  return all;
}
