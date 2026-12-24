import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import SoftwareCatalog from '@/components/marketplace/SoftwareCatalog';
import JsonLd from '@/components/seo/JsonLd';
import FaqSection from '@/components/seo/FaqSection';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/software', buildMetadata({
  title: 'Software store — buy licensed software',
  description:
    'Browse and buy software on WMPC: business, accounting, CRM, antivirus, design, productivity and developer tools from verified vendors, with license keys delivered to your account.',
  path: '/software',
  type: 'website',
  keywords: ['buy software online', 'software licenses', 'business software', 'antivirus software', 'design software', 'developer tools', 'WMPC software store'],
}));

const SOFTWARE_FAQS = [
  {
    question: 'What software can I buy on WMPC?',
    answer:
      'The software store lists licensed digital software from verified WMPC vendors — business and accounting suites, CRM and ERP tools, antivirus and security software, design and productivity apps, developer tools and hosting. Every listing shows the vendor, price and license terms before you pay.',
  },
  {
    question: 'How do I receive my software after paying?',
    answer:
      'Software is delivered digitally. Once payment is confirmed your license is assigned to your account, appears in My Licenses, and any eligible downloads become available from your library — nothing is shipped.',
  },
  {
    question: 'Can I verify a software license key?',
    answer:
      'Yes. Anyone can check whether a WMPC-managed license is currently valid on the license verification page. Verification never reveals the key holder or purchase history.',
  },
  {
    question: 'Can I return software I bought?',
    answer:
      'Return and refund eligibility depends on the vendor listing and the license terms shown before checkout. Start any request from your orders page and the vendor reviews it under WMPC buyer protection.',
  },
];

export default function SoftwarePage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema([
        { name: 'Home', url: '/' },
        { name: 'Software store', url: '/software' },
      ])} />
      <PublicFeaturePage
        path="/software"
        title="Software store"
        description="Buy licensed software from verified vendors — business, accounting, CRM, security, design and developer tools with license keys delivered to your account."
        actions={
          <Link href="/software-licensing" className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50">
            Manage licenses
          </Link>
        }
      >
        <Suspense fallback={<p role="status">Loading software catalog…</p>}>
          <SoftwareCatalog />
        </Suspense>
        <div className="mt-8">
          <FaqSection items={SOFTWARE_FAQS} heading="Buying software on WMPC — quick answers" />
        </div>
      </PublicFeaturePage>
    </>
  );
}
