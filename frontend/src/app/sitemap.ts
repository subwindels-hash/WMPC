import type { MetadataRoute } from 'next';
import { PUBLIC_ROUTES } from '@/lib/publicRoutes';

// Session 5 — SEO (Step 46). Dynamic XML sitemap listing static routes plus
// active products and published events. Best-effort: if the backend is
// unreachable at build/request time, we still emit the static routes.

const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.windelslife.com';
const api = process.env.NEXT_PUBLIC_API_URL || 'https://www.windelslife.com/api/v1';

async function fetchIds(path: string): Promise<Array<{ id: number; updated_at?: string }>> {
  try {
    // AbortSignal.timeout keeps an unreachable backend from hanging the
    // build or the ISR regeneration — the sitemap is documented best-effort:
    // if the API cannot answer within 10s, emit the static routes alone.
    const res = await fetch(`${api}${path}?limit=500`, {
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.data ?? []) as Array<{ id: number; updated_at?: string }>;
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = PUBLIC_ROUTES.map(route => ({
    url: `${site}${route}`,
    lastModified: now,
    changeFrequency: route === '/' || route === '/store' || route === '/products' ? 'hourly' : 'weekly',
    priority: route === '/' || route === '/store' ? 1 : route === '/products' ? 0.9 : 0.6,
  }));

  const [products, events] = await Promise.all([
    fetchIds('/products'),
    fetchIds('/events'),
  ]);

  const productRoutes: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${site}/products/${p.id}`,
    lastModified: p.updated_at ? new Date(p.updated_at) : now,
    changeFrequency: 'daily',
    priority: 0.8,
  }));

  const eventRoutes: MetadataRoute.Sitemap = events.map((e) => ({
    url: `${site}/events/${e.id}`,
    lastModified: e.updated_at ? new Date(e.updated_at) : now,
    changeFrequency: 'daily',
    priority: 0.7,
  }));

  return [...staticRoutes, ...productRoutes, ...eventRoutes];
}
