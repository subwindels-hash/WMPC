import type { Metadata } from 'next';
import ExternalGiftCardPayments from '@/components/externalGiftCardPayments/ExternalGiftCardPayments';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/external-gift-card-payments', pageMetadata('/external-gift-card-payments'));

export default function Page() {
  return (
    <PublicFeaturePage path="/external-gift-card-payments">
      <ExternalGiftCardPayments />
    </PublicFeaturePage>
  );
}
