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
  { question: 'What services are available on WMPC?', answer: 'Availability depends on the service and provider. Digital services will be offered only after provider and workflow verification.' },
  { question: 'Are service payments secure?', answer: 'Available payment methods and records depend on the service. Review the payment and fulfilment details before ordering.' },
  { question: 'Can I book flights for international destinations?', answer: 'Flight booking is unavailable until an approved supplier and end-to-end booking workflow have been verified.' },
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
