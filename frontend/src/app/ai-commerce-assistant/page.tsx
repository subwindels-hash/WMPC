import type { Metadata } from 'next';
import CommerceAssistantChat from '@/components/aiCommerceAssistant/CommerceAssistantChat';

import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import { pageMetadata } from '@/lib/siteCatalog';
import { withPageSeo } from '@/lib/pageSeo';

export const generateMetadata = withPageSeo('/ai-commerce-assistant', pageMetadata('/ai-commerce-assistant'));

export default function AiCommerceAssistantPage() {
  return (
    <PublicFeaturePage path="/ai-commerce-assistant" heroSurface="silver">
      <CommerceAssistantChat />
    </PublicFeaturePage>
  );
}
