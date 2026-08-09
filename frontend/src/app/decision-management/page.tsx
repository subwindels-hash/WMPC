'use client';
import DecisionManagement from '@/components/decisionManagement/DecisionManagement';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Business Rules & Decision Management</h1>
      <p className="text-xs text-gray-500">Step 266 (extends Step 159) — visual rule editor, decision tables/trees, versioning/approval/testing/simulation/audit trail, runtime updates, AI-assisted authoring, templates/marketplace, analytics. Domains: pricing, promotions, marketplace policy, tax, commission, shipping, fraud, escrow, payment routing, wallet limits, KYC, AI governance. Pure evaluateDecisionTable, evaluateDecisionTree, ruleVersionBump, decisionCoverage.</p>
      <DecisionManagement />
    </div>
  );
}
