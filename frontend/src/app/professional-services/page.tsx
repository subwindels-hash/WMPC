import type { Metadata } from 'next';
import Link from 'next/link';
import ProfessionalServicesDirectory from '@/components/services/ProfessionalServicesDirectory';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata, serviceSchema } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'Professional Services — hire verified providers on WMPC',
  description:
    'The dedicated WMPC Professional Services department: browse service categories and subcategories, find verified providers, compare pricing and availability, read ratings and reviews, and enquire or book — legal, accounting, IT, design, repairs, tutoring, photography and more.',
  path: '/professional-services',
  type: 'website',
  keywords: ['professional services Nigeria', 'hire a plumber', 'web developer', 'legal services', 'accounting', 'graphic design', 'tutors', 'photographers', 'WMPC services'],
});

const SERVICES_FAQS = [
  {
    question: 'Where do professional service listings live on WMPC?',
    answer: 'Exclusively in this Professional Services department. The general marketplace homepage, catalog and search show only general products — service listings are filtered at the API level, not hidden visually.',
  },
  {
    question: 'How do I book a service?',
    answer: 'Open a listing, review the provider profile, pricing and availability, then use the enquiry or booking action on the listing. Availability is confirmed by the provider before checkout.',
  },
  {
    question: 'How do providers manage their listings?',
    answer: 'Service providers manage listings, pricing, availability and bookings from their vendor dashboard under the Professional Services department.',
  },
];

export default function ProfessionalServicesPage() {
  return (
    <main className="min-h-screen bg-[#f7f7fb]">
      <JsonLd data={[
        serviceSchema({
          name: 'WMPC Professional Services',
          description: 'Verified providers for legal, accounting, IT, design, repairs, education, photography and more — with enquiry and booking.',
          url: '/professional-services',
          areaServed: ['NG'],
          serviceType: 'Professional Services Marketplace',
        }),
        breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Professional Services', url: '/professional-services' },
        ]),
      ]} />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
          <Link href="/" className="hover:text-slate-900 hover:underline">Home</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-700">Professional services</span>
        </nav>
        <ProfessionalServicesDirectory />
        <div className="mt-8">
          <FaqSection items={SERVICES_FAQS} heading="Professional Services — quick answers" />
        </div>
      </div>
    </main>
  );
}
