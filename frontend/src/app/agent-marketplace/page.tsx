'use client';
import AiAgentMarketplace from '@/components/aiAgentMarketplace/AiAgentMarketplace';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Marketplace for Apps, Extensions & AI Agents</h1>
      <p className="text-xs text-gray-500">Step 247 (v4.7 AI Agent Marketplace) — extension/plugin/theme/workflow/dashboard/report/AI-agent/prompt/automation/connector marketplaces; digital signatures, security validation, version mgmt, licensing, billing, reviews, auto-updates, third-party agent publishing, per-agent permissions, revenue sharing. Installable AI agents draw capabilities from Step 181 registry. Pure listingApproval, revenueShare, capabilityFromAgent, licenseCompliant.</p>
      <AiAgentMarketplace />
    </div>
  );
}
