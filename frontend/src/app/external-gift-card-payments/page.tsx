import type { Metadata } from 'next';
import ExternalGiftCardPayments from '@/components/externalGiftCardPayments/ExternalGiftCardPayments';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/external-gift-card-payments');

export default function Page() {
  return (
    <PublicFeaturePage path="/external-gift-card-payments">
      <ExternalGiftCardPayments />
    </PublicFeaturePage>
  );
}
