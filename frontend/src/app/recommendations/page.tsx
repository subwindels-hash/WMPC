import type { Metadata } from 'next';
import AiRecommendations from '@/components/recommendations/AiRecommendations';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/recommendations', pageMetadata('/recommendations'));

export default function RecommendationsPage() {
  return (
    <PublicFeaturePage path="/recommendations">
      <AiRecommendations />
    </PublicFeaturePage>
  );
}
