'use client';
import IdentityVerificationMarketplace from '@/components/identityVerification/IdentityVerificationMarketplace';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Identity Verification Marketplace — Step 177</h1>
      <p className="text-xs text-gray-500">Provider-agnostic KYC/KYB, gov ID/passport/driver-license/address verification, face verification, liveness detection, AML/sanctions screening, business registry verification; multi-provider framework with failover, comparison, cost optimization, health monitoring, AI recommendations. Pure providerScore, bestProvider, failoverChain, costOptimization, verificationStatus, aiProviderRecommendation. AML screening reuses Step 162 helpers.</p>
      <IdentityVerificationMarketplace />
    </div>
  );
}
