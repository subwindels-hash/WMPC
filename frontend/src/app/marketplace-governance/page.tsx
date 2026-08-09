'use client';
import MarketplaceGovernance from '@/components/marketplaceGovernance/MarketplaceGovernance';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Platform Marketplace Governance</h1>
      <p className="text-xs text-gray-500">Step 250 — extension approval workflow, security review, code signing, malware scanning, license compliance, marketplace moderation, policy enforcement, revenue settlement, dispute resolution, marketplace analytics. Pure reviewVerdict, policyEnforcement, settlementRun, moderationDecision.</p>
      <MarketplaceGovernance />
    </div>
  );
}
