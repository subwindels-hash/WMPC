import type { Metadata } from 'next';
import HomepageRenderer from '@/components/homepage-renderer/HomepageRenderer';
import { DEFAULT_OG_IMAGE, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Windels Marketplace Community — Shop. Sell. Succeed.',
  description: 'Discover trusted vendors, live shopping, digital products, subscriptions and secure marketplace deals from vendors worldwide.',
  alternates: { canonical: '/' },
  openGraph: {
    title: 'Windels Marketplace Community',
    description: 'Everything you need. From people and businesses you can trust. Shop, sell, watch live and succeed on WMPC.',
    type: 'website',
    locale: 'en_NG',
    siteName: 'Windels Marketplace Community',
    url: SITE_URL,
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: 'WINDELS Marketplace Community' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Windels Marketplace Community — Shop. Sell. Succeed.',
    description: 'Everything you need. From people and businesses you can trust. Shop, sell, watch live and succeed on WMPC.',
    images: [DEFAULT_OG_IMAGE],
  },
};

/**
 * Multi-homepage system entry point.
 *
 * The active homepage (selected by admins in the Homepage Manager) resolves
 * client-side and renders its template — MARKETPLACE, ENTERPRISE, CLASSIC,
 * MINIMAL, BOLD, EDITORIAL or DEALS. See HomepageRenderer.
 */
export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'Windels Marketplace Community',
            alternateName: 'WMPC',
            url: SITE_URL,
            slogan: 'Shop. Sell. Succeed.',
            description: 'Everything you need. From people and businesses you can trust.',
            sameAs: [],
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            name: 'Windels Marketplace Community',
            url: SITE_URL,
            potentialAction: {
              '@type': 'SearchAction',
              target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/search?q={search_term_string}` },
              'query-input': 'required name=search_term_string',
            },
          }),
        }}
      />
      <HomepageRenderer />
    </>
  );
}
