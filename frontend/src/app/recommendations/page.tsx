'use client';
import AiRecommendations from '@/components/recommendations/AiRecommendations';

export default function RecommendationsPage() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">AI Recommendation Engine — Step 131 (Batch 2 deep)</h1>
      <p className="text-xs text-gray-500">Recommended for you, similar, frequently bought together, trending near you, recently viewed, new arrivals, AI shopping assistant. Vendor-side: pricing/inventory/bundling/cross-sell/upsell/SEO/forecast. Reuses ProductView, OrderItem co-occurrence, RecommendationFeedback feedback loop, ProductAnalytics.</p>
      <AiRecommendations />
    </div>
  );
}
