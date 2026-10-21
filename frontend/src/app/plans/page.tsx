import type { Metadata } from 'next';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import PlanShowcase from '@/components/subscriptions/PlanShowcase';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/plans', {
  title: 'Plans & membership pricing',
  description:
    'Compare WMPC membership plans: free, monthly, quarterly and annual options with wallet billing, prorated plan changes, pause and cancel at any time.',
});

export default function PlansPage() {
  return (
    <PublicFeaturePage path="/plans">
      <PlanShowcase />
    </PublicFeaturePage>
  );
}
