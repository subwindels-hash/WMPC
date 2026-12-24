import type { Metadata } from 'next';
import Link from 'next/link';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata, contactPageSchema } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/contact', buildMetadata({
  title: 'Contact WMPC — Support, Vendors & Partnerships',
  description: 'Contact the WMPC team: customer support, vendor support, partnerships and press. We reply within one business day.',
  path: '/contact',
  type: 'website',
  keywords: ['contact WMPC', 'WMPC support', 'customer service', 'WMPC partnerships'],
}));

export default function Page() {
  return (
    <>
      <JsonLd data={[contactPageSchema(), breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Contact', url: '/contact' },
      ])]} />
      <ProfessionalPageShell
        eyebrow="Contact"
        title="Talk to a human"
        intro="Choose the right desk below — customer and vendor support reply within one business day, worldwide."
        path="/contact"
        sections={[
          {
            heading: 'Customer support',
            body: (
              <p>
                Order, delivery, refund or account question? Visit the <Link className="font-semibold text-primary-700 underline" href="/help">Help Centre</Link> or <a className="font-semibold text-primary-700 underline" href="/customer-care">Customer Care</a> — most issues are resolved there fastest.
              </p>
            ),
          },
          {
            heading: 'Vendors & partners',
            body: (
              <p>
                Selling, onboarding and partnership enquiries: start at <a className="font-semibold text-primary-700 underline" href="/sell">Sell on WMPC</a> or <a className="font-semibold text-primary-700 underline" href="/partners">Partners</a>.
              </p>
            ),
          },
          {
            heading: 'Trust, safety & legal',
            body: (
              <p>
                Report a listing, fraud or a policy concern via <a className="font-semibold text-primary-700 underline" href="/trust-reputation">Trust &amp; Safety</a>. Legal requests follow our <a className="font-semibold text-primary-700 underline" href="/terms">Terms</a> and <a className="font-semibold text-primary-700 underline" href="/privacy">Privacy Policy</a>.
              </p>
            ),
          },
        ]}
      />
    </>
  );
}
