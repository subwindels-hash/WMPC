'use client';
import TrustReputationCenter from '@/components/trustReputation/TrustReputationCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Trust & Reputation Platform — Step 178</h1>
      <p className="text-xs text-gray-500">Customer trust score (purchase/payment reliability, dispute history, community reputation); vendor seller-trust score (delivery performance, product quality, satisfaction, cancellation/return rate, response time, verification level); AI continuously updates scores with explainability/auditability. Pure trustLevel, weightedTrustScore, factorImpact, disputePenalty, deliveryFactor, explainScore. Reuses Step 168 community reputation discipline.</p>
      <TrustReputationCenter />
    </div>
  );
}
