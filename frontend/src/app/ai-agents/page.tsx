'use client';
import AiAgentOsConsole from '@/components/aiAgents/AiAgentOsConsole';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">AI Agent Operating System — Step 181 (incl. v4.8 200 AI Customer Care Agents & Visual Product Discovery)</h1>
      <p className="text-xs text-gray-500">Dynamic agent registry/discovery/lifecycle/scheduling/orchestration, agent-to-agent comms, multi-agent collaboration, short/long-term memory, shared context, permissions, health monitoring, cost tracking, versioning, prompt versioning, tool registry, human-in-the-loop approval, safety guardrails, explainability/audit logs. Specialized agent categories (marketplace ops, customer support, sales, marketing, SEO, product photography, inventory, fraud, accounting, HR, procurement, legal, compliance, cybersecurity, infrastructure, BI, content moderation, vendor success, logistics, finance) — AI-SOC Step 127 is a specialization on this OS, not a separate framework. v4.8: 200 fixed-identity Customer Care agents across 9 departments, always labeled AI, intent-routed with shared context handoff, plus image → similarity-search visual product discovery on existing embeddings (Step 171) + product media (Step 129). Pure routeToAgent, agentHealthScore, memoryRecall, validateAgentPermission, taskCost, supervisorReview, cosineSimilarity, visualProductDiscovery, buildCustomerCareRoster.</p>
      <AiAgentOsConsole />
    </div>
  );
}
