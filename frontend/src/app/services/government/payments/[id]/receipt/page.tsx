import type { Metadata } from 'next';
import GovernmentPaymentReceiptClient from '@/components/government/GovernmentPaymentReceipt.client';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbSchema, buildMetadata } from '@/lib/seo';

export const metadata: Metadata = buildMetadata({
  title: 'WMPC payment receipt — WMPC Government Services & Payments',
  description:
    'Your WMPC confirmation receipt for a government payment. This is WMPC confirmation of a provider-verified payment, not an official agency receipt.',
  path: '/services/government/payments',
  type: 'website',
});

export default function GovernmentPaymentReceiptPage() {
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
      <GovernmentPaymentReceiptClient />
    </>
  );
}
