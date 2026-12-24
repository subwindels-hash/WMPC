import type { Metadata } from 'next';
import ServicesPageClient from '@/components/services/ServicesPage.client';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata, serviceSchema } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/services', buildMetadata({
  title: 'Other Services — find local and international providers on WMPC',
  description:
    'Discover digital, professional, business, home, technical, consulting, educational, local, personal and specialised services from independent vendors in supported countries worldwide, plus travel and market-specific utilities.',
  path: '/services',
  type: 'website',
  keywords: ['other services', 'global services marketplace', 'local service providers', 'professional services', 'digital services', 'home services', 'business services', 'flights', 'WMPC services'],
}));

const SERVICES_FAQS = [
  { question: 'What services are available on WMPC?', answer: 'Other Services covers digital, professional, business, home, technical, consulting, educational, local, personal and specialised services. Availability depends on the provider, delivery mode and your selected market.' },
  { question: 'Can I browse services from another country?', answer: 'Yes. Local discovery uses your detected or selected country for onsite services, while remote and hybrid services remain available. Choose International — all countries in the service directory to browse without a country filter.' },
  { question: 'Are service payments secure?', answer: 'Available payment methods and records depend on the service. Review the payment and fulfilment details before ordering.' },
  { question: 'Can I book flights for international destinations?', answer: 'Flight booking is unavailable until an approved supplier and end-to-end booking workflow have been verified.' },
];

export default function ServicesPage() {
  return (
    <>
      <JsonLd data={[
        serviceSchema({ name: 'WMPC Other Services', description: 'Local, remote and hybrid services from independent vendors in supported countries worldwide, including professional, digital, business, home, technical, educational and specialised services.', url: '/services', areaServed: ['Worldwide'], serviceType: 'Global Multi-vendor Services Marketplace' }),
        breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Other Services', url: '/services' }]),
      ]} />
      <ServicesPageClient />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <FaqSection items={SERVICES_FAQS} heading="Other Services — quick answers" />
      </div>
    </>
  );
}
