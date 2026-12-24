import type { Metadata } from 'next';
import Link from 'next/link';
import ProfessionalServicesDirectory from '@/components/services/ProfessionalServicesDirectory';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata, serviceSchema } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/professional-services', buildMetadata({
  title: 'Other Services — hire local and international providers on WMPC',
  description:
    'Browse Other Services from providers in supported countries worldwide. Compare pricing and availability, read ratings and reviews, and enquire or book legal, accounting, IT, design, repair, tutoring, photography, home, business and specialised services.',
  path: '/professional-services',
  type: 'website',
  keywords: ['other services', 'global professional services', 'local service providers', 'hire a plumber', 'web developer', 'legal services', 'accounting', 'graphic design', 'tutors', 'photographers', 'services near me', 'international services', 'remote services', 'WMPC services'],
}));

const SERVICES_FAQS = [
  {
    question: 'Where do Other Services listings live on WMPC?',
    answer: 'In the dedicated Other Services department. The general product catalog stays separate, while service search, country discovery, provider profiles and bookings all use the same listing records and existing URLs.',
  },
  {
    question: 'How do I book a service?',
    answer: 'Open a listing, review the provider profile, pricing and availability, then use the enquiry or booking action on the listing. Availability is confirmed by the provider before checkout.',
  },
  {
    question: 'Can international providers list and offer services?',
    answer: 'Yes. Providers from every supported country can list their service market, pricing currency and remote, onsite or hybrid delivery mode. Onsite discovery follows the selected country; international browsing removes that country filter.',
  },
  {
    question: 'How do providers manage their listings?',
    answer: 'Service providers manage listings, pricing, availability and bookings from their vendor dashboard under Other Services.',
  },
];

export default function ProfessionalServicesPage() {
  return (
    <main className="min-h-screen bg-[#f7f7fb]">
      <JsonLd data={[
        serviceSchema({
          name: 'WMPC Other Services',
          description: 'Local and international providers for legal, accounting, IT, design, repairs, education, photography, home, business and specialised services — with enquiry and booking.',
          url: '/professional-services',
          areaServed: ['Worldwide'],
          serviceType: 'Global Professional and Local Services Marketplace',
        }),
        breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Other Services', url: '/professional-services' },
        ]),
      ]} />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          <Link href="/" className="hover:text-slate-900 hover:underline">Home</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-700">Other Services</span>
        </nav>
        <ProfessionalServicesDirectory />
        <div className="mt-8">
          <FaqSection items={SERVICES_FAQS} heading="Other Services — quick answers" />
        </div>
      </div>
    </main>
  );
}
