import type { Metadata } from 'next';
import HomepageRenderer from '@/components/homepage-renderer/HomepageRenderer';
import JsonLd from '@/components/seo/JsonLd';
import { serverApiUrl } from '@/lib/serverApi';
import { categoryIcon } from '@/lib/categoryIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { DEFAULT_OG_IMAGE, SITE_URL, buildMetadata, organizationSchema, websiteSchema } from '@/lib/seo';
import type { Homepage } from '@/types/store.types';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/', buildMetadata({
  title: 'WINDELS Marketplace Community — Shop. Sell. Succeed.',
  description:
    'Discover trusted vendors, products, other services, live shopping, digital goods, subscriptions and secure marketplace deals from sellers in supported countries worldwide on WINDELS Marketplace Community.',
  path: '/',
  image: DEFAULT_OG_IMAGE,
  type: 'website',
  keywords: [
    'WMPC',
    'WINDELS marketplace',
    'global online marketplace',
    'shop and sell online',
    'secure e-commerce',
    'live shopping',
    'gift cards',
    'international vendors',
    'global marketplace',
  ],
}));

/**
 * Multi-homepage system entry point.
 *
 * The active homepage (selected by admins in the Homepage Manager) is resolved
 * HERE, on the server, and handed to the renderer as `initialHomepage`, which
 * renders its template — MARKETPLACE, ENTERPRISE, COMMERCE, SOURCING, B2B,
 * CHRISTMAS, CLASSIC, MINIMAL, BOLD, EDITORIAL or DEALS.
 *
 * Why the server resolves it (measured on the home route):
 *   The template used to be discovered only after hydration: the browser got a
 *   ~70vh skeleton, then had to download + parse the route's JS, spend one full
 *   round trip on `/storefront/homepage`, fetch the selected template's chunk,
 *   and only then ask for products. The marketplace chrome now ships inside the
 *   HTML, so first paint is the real storefront and the template's own data is
 *   requested immediately instead of after two extra steps.
 *
 * The fetch is cached for 30s (ISR), so the route stays statically served —
 * sub-10ms TTFB — while an admin switching the active homepage still takes
 * effect within half a minute. `HomepageRenderer` keeps its client-side
 * fallback (and revalidates in the background), so an unreachable API during a
 * build or a cold deploy degrades to the MARKETPLACE default instead of failing.
 *
 * GEO note: this page emits Organization + WebSite schema once. The
 * sitewide "Answers about WMPC" FAQPage is rendered as a dropdown just
 * above the global footer on every public page (see SiteChrome +
 * AnswersAccordion), so it is not duplicated here.
 */
export const revalidate = 30;

/**
 * Category tiles for the marketplace chrome (Popular Categories, the mobile
 * scroller and the "Shop by Category" sidebar).
 *
 * These used to exist only AFTER hydration: the server sent no category
 * markup, the browser downloaded the route JS, and then waited on
 * `/storefront/feed` + `/products/categories` before a single tile — glyph or
 * "All Categories" — appeared. Any slow or failed request left the section
 * blank. Resolving them here means the tiles and their glyphs are in the HTML
 * on first paint, with the client still refreshing them afterwards.
 */
async function loadCategories(): Promise<HomeCategory[]> {
  try {
    const response = await fetch(serverApiUrl('/products/categories'), {
      next: { revalidate: 30 },
    });
    if (!response.ok) return [];
    const payload = await response.json();
    const rows = payload?.data;
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((row: any) => row && typeof row.id === 'number' && row.name && !row.parent_id)
      .map((row: any) => ({
        id: row.id,
        name: String(row.name),
        slug: String(row.slug ?? ''),
        icon: categoryIcon(row.slug, row.name, row.icon),
        // Subcategories ride along in the same response, so the Shop by
        // Category sidebar can expand them without another request.
        children: (Array.isArray(row.children) ? row.children : [])
          .filter((child: any) => child && typeof child.id === 'number' && child.name)
          .map((child: any) => ({
            id: child.id,
            name: String(child.name),
            slug: String(child.slug ?? ''),
            icon: categoryIcon(child.slug, child.name, child.icon),
          })),
      }));
  } catch {
    // Same contract as the homepage fetch: no categories rather than a crash.
    return [];
  }
}

async function loadActiveHomepage(): Promise<Homepage | null> {
  try {
    const response = await fetch(serverApiUrl('/storefront/homepage'), {
      next: { revalidate: 30 },
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const active = payload?.data as Homepage | null | undefined;
    // The endpoint answers `null` when no homepage is active; an array would
    // mean a shape change and must not be handed to the renderer as a template.
    return active && typeof active === 'object' && !Array.isArray(active) ? active : null;
  } catch {
    // Build-time or offline-API fallback: the renderer resolves client-side and
    // falls back to MARKETPLACE, exactly as before this change.
    return null;
  }
}

export default async function HomePage() {
  const [homepage, categories] = await Promise.all([loadActiveHomepage(), loadCategories()]);

  return (
    <>
      <JsonLd data={[organizationSchema(), websiteSchema()]} />
      <HomepageRenderer initialHomepage={homepage} initialCategories={categories} />
    </>
  );
}

