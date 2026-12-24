import type { Metadata } from 'next';
import ProfessionalPageShell from '@/components/layout/ProfessionalPageShell';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/terms', buildMetadata({
  title: 'Terms of Service — WMPC',
  description: 'The terms governing buying, selling and using the WMPC global marketplace.',
  path: '/terms',
}));

export default function Page() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Terms of Service', url: '/terms' }])} />
      <ProfessionalPageShell eyebrow="Legal" title="Terms of Service" intro="These terms govern your use of the Windels Marketplace Community. By using WMPC you agree to them. This summary page links to the authoritative, versioned legal documents in your account."
        path="/terms"
        sections={[
          { heading: 'Marketplace role', body: <p>WMPC operates the marketplace; products and services are sold by independent verified vendors who are responsible for their listings, fulfilment and statutory obligations.</p> },
          { heading: 'Accounts', body: <p>You must provide accurate information and keep credentials secure. Payment, order and payout tools are available only to signed-in account holders and may require identity verification.</p> },
          { heading: 'Orders, payments & escrow', body: <p>Payments are processed by licensed gateways. On eligible orders, funds are held in escrow until delivery is confirmed, protecting both buyers and vendors.</p> },
          { heading: 'Acceptable use', body: <p>Fraud, counterfeit goods, deceptive listings and abuse are prohibited and may lead to removal, fund holds and reporting to authorities. Full, versioned terms are available at sign-in under Dashboard → Legal.</p> },
        ]}
      />
    </>
  );
}
