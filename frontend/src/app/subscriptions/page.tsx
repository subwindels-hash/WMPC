import type { Metadata } from 'next';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import SubscriptionPlans from '@/components/subscriptions/SubscriptionPlans';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/subscriptions', {
  title: 'Subscriptions & membership',
  description:
    'Manage your WMPC membership: view your plan and invoices, pause or resume billing, switch plans with proration, or cancel at any time.',
});

export default function SubscriptionsPage() {
  return (
    <PublicFeaturePage path="/subscriptions">
      <SubscriptionPlans />
    </PublicFeaturePage>
  );
}
