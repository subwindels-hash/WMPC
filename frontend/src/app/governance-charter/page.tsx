'use client';
import GovernanceCharter from '@/components/governanceCharter/GovernanceCharter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Platform Governance Charter</h1>
      <p className="text-xs text-gray-500">Step 270 — governance bodies (EAB, AI Governance Council, Security Review Board, Data Governance Council, Compliance Committee, Platform Engineering Council, Product Steering, CAB) with responsibilities spanning feature approval, architecture/security/AI-ethics review, compliance oversight, technology adoption, version management, risk acceptance, deprecation decisions, roadmap. Pure approvalRequired, quorumMet, riskAcceptance, deprecationDecision.</p>
      <GovernanceCharter />
    </div>
  );
}
