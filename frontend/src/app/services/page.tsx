import type { Metadata } from 'next';
import ServicesPageClient from '@/components/services/ServicesPage.client';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata, serviceSchema } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'Services — Find and post professional services on WMPC',
  description:
    'Browse professional service categories, find trusted providers, post your service, book flights, pay bills and access digital services on WMPC.',
  path: '/services',
  type: 'website',
  keywords: ['services Nigeria', 'flights', 'bill payment', 'airtime', 'digital services', 'WMPC services'],
});

const SERVICES_FAQS = [
  { question: 'What services are available on WMPC?', answer: 'Available services include flights and travel booking, bill payments, airtime top-up, voice calling, social-media services and a growing catalogue of digital services added by verified providers.' },
  { question: 'Are service payments secure?', answer: 'Service transactions are processed through licensed payment providers, and every transaction is recorded against your WMPC account when signed in.' },
  { question: 'Can I book flights for international destinations?', answer: 'Flight availability depends on the routes served by connected airline partners. Search flights from the Services hub to see current routes and prices.' },
];

export default function ServicesPage() {
  return (
    <>
      <JsonLd data={[
        serviceSchema({ name: 'WMPC Services', description: 'Flights, bill payments, digital services and everyday essentials on WINDELS Marketplace Community.', url: '/services', areaServed: ['NG'], serviceType: 'Marketplace Services' }),
        breadcrumbSchema([{ name: 'Home', url: '/' }, { name: 'Services', url: '/services' }]),
      ]} />
      <ServicesPageClient />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <FaqSection items={SERVICES_FAQS} heading="Services — quick answers" />
      </div>
    </>
  );
}
