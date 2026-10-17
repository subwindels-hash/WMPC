import type { Metadata } from 'next';
import AiRecommendations from '@/components/recommendations/AiRecommendations';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';

export const metadata: Metadata = pageMetadata('/recommendations');

export default function RecommendationsPage() {
  return (
    <PublicFeaturePage path="/recommendations">
      <AiRecommendations />
    </PublicFeaturePage>
  );
}
