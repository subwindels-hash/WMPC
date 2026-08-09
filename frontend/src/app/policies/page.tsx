'use client';
import PolicyManagementCenter from '@/components/policyManagement/PolicyManagementCenter';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Policy Management Platform — Step 186 (Enterprise Audit & Compliance Center, v4.7 merge)</h1>
      <p className="text-xs text-gray-500">Centralizes security/marketplace/AI-governance/privacy/compliance/data-retention/vendor/customer/financial/moderation policies; versioning, approval workflows, effective dates, policy enforcement APIs, compliance monitoring, audit logs + compliance dashboards, evidence repository (Step 151 DAM), approval chains, compliance/audit reporting, AI compliance assistant (Step 137 Copilot summaries). Policy master data lives in governance_policies (Step 180); this step is the compliance/versioning/enforcement/evidence layer. Pure policyEffective, enforcementCheck, approvalChain, evidenceChain, complianceSummary, aiComplianceAssistant.</p>
      <PolicyManagementCenter />
    </div>
  );
}
