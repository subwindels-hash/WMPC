import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import { aboutPageSchema, breadcrumbSchema, buildMetadata, organizationSchema } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/about', buildMetadata({
  title: 'About WMPC — Global Professional Marketplace',
  description:
    'Learn about WMPC: a global e-commerce marketplace connecting verified vendors, creators, service providers and buyers across supported countries, with secure checkout and destination-dependent delivery.',
  path: '/about',
  type: 'website',
  keywords: ['about WMPC', 'WINDELS marketplace', 'global e-commerce', 'global marketplace'],
}));

export default function Page() {
  return (
    <>
      <JsonLd data={[organizationSchema(), aboutPageSchema(), breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'About WMPC', url: '/about' },
      ])]} />
      <ProfessionalPageShell
        eyebrow="About WMPC"
        title="A global marketplace built on trust"
        intro="Windels Marketplace Community (WMPC) connects verified vendors, creators and service providers with buyers in supported countries worldwide — one professional marketplace for products, other services, digital goods, events and live shopping."
        path="/about"
        sections={[
          {
            heading: 'What you can do on WMPC',
            body: (
              <>
                <p>
                  Browse products from independent vendors, explore available services and travel, buy gift cards, discover creators and join live shopping and events. Review the payment options available at checkout.
                </p>
                <p>
                  Sellers get a complete commerce operating system: storefronts in multiple homepage themes, analytics, escrow-backed payouts and global reach.
                </p>
              </>
            ),
          },
          {
            heading: 'Trust by design',
            body: (
              <p>
                Review vendor ratings, product details and protection terms before ordering. Eligible orders may use escrow-backed payments; delivery, returns and protection coverage depend on the product, vendor and destination.
              </p>
            ),
          },
          {
            heading: 'Global, with local roots',
            body: (
              <p>
                Built for the world, WMPC connects local commerce with international discovery across supported markets. Product availability, supported payment methods, displayed currencies and delivery coverage vary by vendor and region.
              </p>
            ),
          },
        ]}
      />
    </>
  );
}
