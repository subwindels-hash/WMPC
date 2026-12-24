import type { Metadata } from 'next';
import CustomerCareWorkforce from '@/components/customerCare/CustomerCareWorkforce';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/customer-care', pageMetadata('/customer-care'));

export default function Page() {
  return (
    <PublicFeaturePage path="/customer-care">
      <CustomerCareWorkforce />
    </PublicFeaturePage>
  );
}
