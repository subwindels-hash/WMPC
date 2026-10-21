import type { Metadata } from 'next';
import HomepageRenderer from '@/components/homepage-renderer/HomepageRenderer';
import JsonLd from '@/components/seo/JsonLd';
import { DEFAULT_OG_IMAGE, SITE_URL, buildMetadata, organizationSchema, websiteSchema } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'WINDELS Marketplace Community — Shop. Sell. Succeed.',
  description:
    'Discover trusted vendors, live shopping, digital products, subscriptions and secure marketplace deals from vendors across Nigeria and worldwide on WINDELS Marketplace Community.',
  path: '/',
  image: DEFAULT_OG_IMAGE,
  type: 'website',
  keywords: [
    'WMPC',
    'WINDELS marketplace',
    'Nigeria online marketplace',
    'shop and sell online',
    'secure e-commerce',
    'live shopping',
    'gift cards',
    'vendors Nigeria',
    'global marketplace',
  ],
});

/**
 * Multi-homepage system entry point.
 *
 * The active homepage (selected by admins in the Homepage Manager) resolves
 * client-side and renders its template — MARKETPLACE, ENTERPRISE, CLASSIC,
 * MINIMAL, BOLD, EDITORIAL or DEALS. See HomepageRenderer.
 *
 * GEO note: this page emits Organization + WebSite schema once. The
 * sitewide "Answers about WMPC" FAQPage is rendered as a dropdown just
 * above the global footer on every public page (see SiteChrome +
 * AnswersAccordion), so it is not duplicated here.
 */
export default function HomePage() {
  return (
    <>
      <JsonLd data={[organizationSchema(), websiteSchema()]} />
      <HomepageRenderer />
    </>
  );
}

