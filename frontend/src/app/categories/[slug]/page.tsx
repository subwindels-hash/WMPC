import type { Metadata } from 'next';
import CategoryLandingPageClient, { type CategoryLandingData } from '@/components/marketplace/pages/CategoryLandingPage.client';
import JsonLd from '@/components/seo/JsonLd';
import { SITE_URL, breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { serverApiBase } from '@/lib/serverApi';

/**
 * Category landing page (server component): emits per-category metadata,
 * breadcrumb + CollectionPage JSON-LD for SEO/AEO/GEO, then hands rendering to
 * the client component which owns the hero, subcategory tiles, child chips and
 * related-categories rail.
 *
 * The server fetch is best-effort exactly like the product detail page: a cold
 * build or an unreachable backend must never turn a category into a 404 — the
 * client refetches and retries.
 */
const apiBase = serverApiBase();

interface Crumb { id: number; name: string; slug: string; landing_path: string }

async function fetchLanding(slug: string): Promise<CategoryLandingData | null> {
  try {
    const res = await fetch(`${apiBase}/products/categories/${encodeURIComponent(slug)}`, {
      next: { revalidate: 600, tags: [`category:${slug}`] },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return (json?.data ?? null) as CategoryLandingData | null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const landing = await fetchLanding(slug);
  const category = landing?.category;
  if (!category) {
    return buildMetadata({
      title: 'Category — WMPC',
      description: 'Browse WMPC marketplace categories.',
      path: `/categories/${slug}`,
      type: 'website',
    });
  }
  return buildMetadata({
    title: category.seo_title || `${category.name} — Shop on WMPC`,
    description: category.seo_description || category.description || `${category.name} from verified vendors on WMPC.`,
    path: `/categories/${slug}`,
    type: 'website',
    keywords: [category.name, ...(landing?.department ? [landing.department.name] : []), 'WMPC'],
    image: category.image ?? undefined,
  });
}

export default async function CategoryLandingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const landing = await fetchLanding(slug);
  const crumbs: Crumb[] = landing?.breadcrumbs ?? [];

  return (
    <>
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Categories', url: '/categories' },
          ...crumbs.map(crumb => ({ name: crumb.name, url: crumb.landing_path })),
        ])}
      />
      {landing?.category && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: landing.category.name,
            description: landing.category.description ?? undefined,
            url: `${SITE_URL}/categories/${landing.category.slug}`,
            image: landing.category.image ? `${SITE_URL}${landing.category.image}` : undefined,
            breadcrumb: { '@type': 'BreadcrumbList', itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: `${SITE_URL}${crumb.landing_path}` })) },
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: (landing.children ?? []).slice(0, 30).map((child, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: child.name,
                url: `${SITE_URL}${child.landing_path ?? `/products?categoryId=${child.id}`}`,
              })),
            },
          }}
        />
      )}
      <CategoryLandingPageClient slug={slug} serverData={landing} />
    </>
  );
}
