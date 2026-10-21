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

const api = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

// ---- Fetch helpers (best-effort; never throw) ---------------------------

async function fetchIndex(path: string): Promise<Array<Record<string, unknown>>> {
  try {
    const res = await fetch(`${api}${path}?limit=5000&status=ACTIVE&published=true`, {
      next: { revalidate: 3600, tags: ['sitemap'] },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.data ?? []) as Array<Record<string, unknown>>;
  } catch {
    return [];
  }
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
  const [products, events, posts, vendors, auctions, categories] = await Promise.all([
    fetchIndex('/products'),
    fetchIndex('/events'),
    fetchIndex('/blog/posts'),
    fetchIndex('/storefront/vendors'),
    fetchIndex('/auctions'),
    fetchIndex('/categories'),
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

  const blogRoutes: MetadataRoute.Sitemap = posts
    .filter((p) => p.status === 'PUBLISHED' || p.status === undefined)
    .map((p) => ({
      url: `${SITE_URL}/blog/${p.slug}`,
      lastModified: lastmod(p, now),
      changeFrequency: 'monthly',
      priority: 0.6,
    }));

  const vendorRoutes: MetadataRoute.Sitemap = vendors
    .filter((v) => v.status === 'ACTIVE' || v.is_verified || v.verified || v.status === undefined)
    .map((v) => ({
      url: `${SITE_URL}/stores/${v.id}${v.slug ? `-${v.slug}` : ''}`,
      lastModified: lastmod(v, now),
      changeFrequency: 'weekly',
      priority: 0.6,
    }));

  const auctionRoutes: MetadataRoute.Sitemap = auctions.map((a) => ({
    url: `${SITE_URL}/auctions/${a.id}`,
    lastModified: lastmod(a, now),
    changeFrequency: 'hourly',
    priority: 0.6,
  }));

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${SITE_URL}/categories${c.slug ? `/${c.slug}` : ''}`,
    lastModified: lastmod(c, now),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  // De-duplicate (a URL should only appear once).
  const seen = new Set<string>();
  const all = [
    ...staticRoutes,
    ...productRoutes,
    ...eventRoutes,
    ...blogRoutes,
    ...vendorRoutes,
    ...auctionRoutes,
    ...categoryRoutes,
  ].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });

  return all;
}
