import type { Metadata } from 'next';
import GovernmentPaymentHistoryClient from '@/components/government/GovernmentPaymentHistory.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'My government payments — WMPC Government Services & Payments',
  description:
    'Your WMPC government payment history and WMPC confirmation receipts. Official agency receipts are issued by the agencies themselves.',
  path: '/services/government/payments',
  type: 'website',
});

export default function GovernmentPaymentsPage() {
  return (
    <>
      <JsonLd
        data={breadcrumbSchema([
          { name: 'Home', url: '/' },
          { name: 'Other Services', url: '/services' },
          { name: 'Government Services & Payments', url: '/services/government' },
          { name: 'My government payments', url: '/services/government/payments' },
        ])}
      />
      <GovernmentPaymentHistoryClient />
    </>
  );
}
